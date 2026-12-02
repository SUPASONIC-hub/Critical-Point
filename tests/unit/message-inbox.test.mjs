import assert from "node:assert/strict";
import { test } from "node:test";

import { createStorage } from "./helpers/browser.mjs";

globalThis.localStorage = createStorage();

const { MESSAGE_INBOX_KEY } = await import("../../src/appConfig.js");
const inbox = await import("../../src/messageInbox.js");
const { RESET_STORAGE_KEYS } = await import("../../src/state/runStorageReset.js");
const { EDGE_SENDERS } = await import("../../src/copy/edgeNotices.js");
const { getSpeakerPortrait } = await import("../../src/speakerPortraits.js");

// 받은 메시지 (PC 브라우저 테스트 4, 2026-11-30): the table's notices, kept on the device.
const message = (n, kind = "messenger") => ({ caseId: "case01", kind, speaker: "한서윤", lineIndex: n % 2, from: "한서윤", line: `줄 ${n}`, receivedAt: 1_000 + n });

test("a message goes on top, unread, and the list keeps the newest hundred", () => {
  let list = inbox.addMessage([], message(1));
  list = inbox.addMessage(list, message(2, "mail"));
  assert.deepEqual(list.map((entry) => [entry.line, entry.kind, entry.read]), [["줄 2", "mail", false], ["줄 1", "messenger", false]]);
  assert.equal(inbox.unreadCount(list), 2);
  for (let n = 3; n <= inbox.MESSAGE_INBOX_LIMIT + 10; n += 1) list = inbox.addMessage(list, message(n));
  assert.equal(list.length, inbox.MESSAGE_INBOX_LIMIT);
  assert.equal(list[0].line, `줄 ${inbox.MESSAGE_INBOX_LIMIT + 10}`);
  // Something that is not a message is not added.
  assert.equal(inbox.addMessage(list, { kind: "call", from: "x", line: "y" }), list);
});

test("opening the list reads them all, and a list read already is the same list", () => {
  const list = inbox.addMessage(inbox.addMessage([], message(1)), message(2));
  const read = inbox.markAllRead(list);
  assert.equal(inbox.unreadCount(read), 0);
  assert.equal(inbox.markAllRead(read), read);
  assert.equal(new Set(read.map((entry) => entry.id)).size, 2);
});

test("the list is stored beside the save, read back whole, and a reset clears it", () => {
  const list = inbox.addMessage([], { ...message(1), receivedAt: undefined });
  assert.equal(typeof list[0].receivedAt, "number");
  assert.equal(inbox.saveInbox(list), true);
  assert.deepEqual(inbox.loadInbox(), list);
  globalThis.localStorage.setItem(MESSAGE_INBOX_KEY, "{not json");
  assert.deepEqual(inbox.loadInbox(), []);
  assert.deepEqual(inbox.parseInbox('{"a":1}'), []);
  assert.deepEqual(inbox.parseInbox('[{"id":"1","kind":"messenger","from":"a","line":"b"}]'), [], "a bare array is not the record");
  assert.equal(inbox.parseInbox('{"v":1,"list":[{"id":"1","kind":"messenger","from":"a","line":"b"},null,{"kind":"x"}]}').length, 1);
  assert.deepEqual(inbox.parseInbox(null), []);
  assert.ok(RESET_STORAGE_KEYS.includes(MESSAGE_INBOX_KEY));
});

test("every case's messenger has a painted face, found by the Korean name", () => {
  for (const [caseId, [name, office]] of Object.entries(EDGE_SENDERS)) {
    assert.ok(getSpeakerPortrait(name), `${caseId}: ${name} has a portrait`);
    assert.ok(office, `${caseId}: the mail's office is named`);
  }
});

test("the stored record always fits the online save's 16,000 characters, dropping the oldest", async () => {
  const { DEVICE_RECORD_KEYS } = await import("../../src/state/cloudDeviceRecords.js");
  assert.equal(DEVICE_RECORD_KEYS.messageInbox, MESSAGE_INBOX_KEY);
  let list = [];
  const long = "가".repeat(60);
  for (let n = 1; n <= 200; n += 1) list = inbox.addMessage(list, { ...message(n), from: long, line: long });
  assert.equal(list.length, inbox.MESSAGE_INBOX_LIMIT);
  const text = inbox.serializeInbox(list);
  assert.ok(text.length <= inbox.MESSAGE_INBOX_MAX_CHARS);
  const kept = inbox.parseInbox(text);
  assert.ok(kept.length > 0 && kept.length < list.length);
  assert.equal(kept[0].id, list[0].id, "the newest stay");
});

test("two lists merge once by id, read when either read it, newest first within the cap", () => {
  const a = inbox.addMessage(inbox.addMessage([], message(1)), message(2));
  const b = inbox.markAllRead(inbox.addMessage([a[1]], message(3)));
  const merged = inbox.mergeInbox({ v: 1, list: a }, { v: 1, list: b });
  assert.deepEqual(merged.map((entry) => [entry.line, entry.read]), [["줄 3", true], ["줄 2", false], ["줄 1", true]]);
  assert.deepEqual(inbox.mergeInbox(null, { list: "x" }), []);
});

test("a return's message keeps the id it brings, so two devices' lists merge it once", () => {
  const phone = inbox.addMessage([], { ...message(1), id: "return-case01-0", receivedAt: 5_000 });
  const pc = inbox.addMessage([], { ...message(1), id: "return-case01-0", receivedAt: 9_000 });
  assert.equal(phone[0].id, "return-case01-0");
  assert.equal(inbox.mergeInbox({ v: 1, list: phone }, { v: 1, list: pc }).length, 1);
  // Without one, or with an empty one, the id is made from when it came.
  assert.equal(inbox.addMessage([], { ...message(1), id: "" })[0].id, "1001-case01-messenger-1");
});
