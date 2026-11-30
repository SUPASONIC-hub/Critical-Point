import assert from "node:assert/strict";
import { test } from "node:test";

import { holdBackground } from "../../src/gauntlet/modalBackground.js";

/**
 * `holdBackground` on a small stand-in tree: the page behind a modal goes
 * inert, live regions stay awake, holds stack, and focus that lands outside
 * the top dialog is sent home (PC audit 11-30, finding 5).
 */
class Node {
  constructor(name, attrs = {}, children = []) {
    this.name = name;
    this.attrs = attrs;
    this.inert = false;
    this.parentElement = null;
    this.children = [];
    for (const child of children) this.append(child);
  }

  append(child) {
    child.parentElement = this;
    this.children.push(child);
    return child;
  }

  matches(selector) {
    if (selector.includes("aria-live")) return Boolean(this.attrs.live);
    if (selector.includes("aria-modal")) return Boolean(this.attrs.modal);
    return false;
  }

  querySelector(selector) {
    for (const child of this.children) {
      if (child.matches(selector)) return child;
      const deep = child.querySelector(selector);
      if (deep) return deep;
    }
    return null;
  }

  closest(selector) {
    for (let node = this; node; node = node.parentElement) if (node.matches(selector)) return node;
    return null;
  }

  contains(other) {
    for (let node = other; node; node = node.parentElement) if (node === this) return true;
    return false;
  }
}

function page() {
  const voice = new Node("voice", { live: true });
  const header = new Node("header", {}, [new Node("save"), voice]);
  const table = new Node("table");
  const draft = new Node("draft", { modal: true }, [new Node("skip")]);
  const stage = new Node("stage", {}, [table, draft]);
  const shell = new Node("shell", {}, [header, stage]);
  const music = new Node("music");
  const account = new Node("account");
  const root = new Node("root", {}, [shell]);
  const confirmHost = new Node("confirm-host");
  const body = new Node("body", {}, [music, root, account, confirmHost]);
  const listeners = [];
  const doc = {
    body,
    addEventListener: (type, listener) => listeners.push(listener),
    removeEventListener: (type, listener) => listeners.splice(listeners.indexOf(listener), 1),
  };
  const focus = (target) => {
    for (const listener of [...listeners]) listener({ target });
  };
  return { body, doc, focus, listeners, root, voice, header, table, draft, stage, shell, music, account, confirmHost };
}

test("a modal makes the page behind it inert, leaves live regions awake, and gives it all back", () => {
  const dom = page();
  const release = holdBackground(dom.draft, () => {}, dom.doc);
  for (const node of [dom.music, dom.account, dom.table, dom.confirmHost, dom.header.children[0]]) assert.equal(node.inert, true, `${node.name} is inert`);
  for (const node of [dom.draft, dom.stage, dom.shell, dom.voice, dom.header]) assert.equal(node.inert, false, `${node.name} stays awake`);
  release();
  for (const node of [dom.music, dom.account, dom.table, dom.confirmHost, dom.header.children[0]]) assert.equal(node.inert, false);
  assert.equal(dom.listeners.length, 0);
});

test("focus that lands outside the top dialog goes home, and a second modal's own focus is left alone", () => {
  const dom = page();
  let homes = 0;
  const release = holdBackground(dom.draft, () => (homes += 1), dom.doc);
  dom.focus(dom.draft.children[0]);
  assert.equal(homes, 0, "focus inside the dialog stays");
  const late = dom.body.append(new Node("toast-button"));
  dom.focus(late);
  assert.equal(homes, 1, "a node mounted after the hold is not a way out");
  dom.focus(null);
  assert.equal(homes, 1);

  // A confirm opened over the draft: its host was made inert by the draft's
  // hold and is lifted while it is up; the draft does not pull focus back.
  const confirm = dom.confirmHost.append(new Node("confirm", { modal: true }));
  const releaseConfirm = holdBackground(confirm, () => {}, dom.doc);
  assert.equal(dom.confirmHost.inert, false);
  assert.equal(dom.stage.inert, true, "the page under the confirm, draft and all, is still (the root holds a live region, so it is walked into)");
  dom.focus(confirm);
  assert.equal(homes, 1);
  releaseConfirm();
  assert.equal(dom.confirmHost.inert, true, "the draft's hold is back");
  assert.equal(dom.stage.inert, false);
  assert.equal(dom.music.inert, true);
  release();
  assert.equal(dom.confirmHost.inert, false);
  assert.equal(dom.music.inert, false);
});

test("a lower hold let go first leaves nothing stuck inert when the upper one goes", () => {
  const dom = page();
  const releaseDraft = holdBackground(dom.draft, () => {}, dom.doc);
  const confirm = dom.confirmHost.append(new Node("confirm", { modal: true }));
  const releaseConfirm = holdBackground(confirm, () => {}, dom.doc);
  releaseDraft();
  releaseConfirm();
  for (const node of [dom.confirmHost, dom.music, dom.account, dom.stage, dom.table]) assert.equal(node.inert, false, `${node.name} is awake`);
});

test("an element already inert is left as it was, and no dialog is no hold", () => {
  const dom = page();
  dom.music.inert = true;
  const release = holdBackground(dom.draft, undefined, dom.doc);
  release();
  assert.equal(dom.music.inert, true, "it was inert before the hold");
  assert.doesNotThrow(holdBackground(null, undefined, dom.doc));
  assert.doesNotThrow(holdBackground(dom.draft, undefined, {}));
});

test("the default home focuses the dialog itself", () => {
  const dom = page();
  let focused = 0;
  dom.draft.focus = () => (focused += 1);
  const release = holdBackground(dom.draft, undefined, dom.doc);
  dom.focus(dom.music);
  assert.equal(focused, 1);
  // Focus inside some other modal is left there.
  const other = dom.body.append(new Node("other", { modal: true }));
  dom.focus(other);
  assert.equal(focused, 1);
  release();
});
