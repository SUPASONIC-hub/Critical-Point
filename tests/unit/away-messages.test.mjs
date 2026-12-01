import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { CASE_SEQUENCE } from "../../src/gameCases.js";
import { SIDE_CASES } from "../../src/nodes/sidePacks.js";
import { getSpeakerPortrait } from "../../src/speakerPortraits.js";
import awayMessagesCopy from "../../src/awayMessages.js";
import enAway from "../../src/locales/en/late/awayMessages.js";
import jaAway from "../../src/locales/ja/late/awayMessages.js";
import { speakers as enSpeakers } from "../../src/locales/en/index.js";
import { speakers as jaSpeakers } from "../../src/locales/ja/index.js";

/**
 * 자리 비운 사이 온 톡 (src/awayMessages.js): the messages a returning
 * player finds unread on the home screen, two per case. Held to the edge
 * notices' rules (tests/unit/accessibility.test.mjs): every case has its own,
 * each sender is someone that case brings in, short enough for one line, and
 * no number in the Korean.
 */
const IDS = [...CASE_SEQUENCE, ...SIDE_CASES.map((side) => side.id)];
const { messages } = awayMessagesCopy;
const scenesOf = (id) => readFileSync(new globalThis.URL(`../../src/nodes/${id === "final" ? "finalCase" : id}.js`, import.meta.url), "utf8");

test("away messages: one pair per case of the season and per side case, in order", () => {
  assert.equal(IDS.length, 66);
  assert.deepEqual(Object.keys(messages), IDS);
  for (const id of IDS) {
    const pair = messages[id];
    assert.equal(pair.length, 2, `${id} has two messages`);
    for (const message of pair) {
      assert.equal(message.length, 2, `${id}: [name, line]`);
      assert.ok(message.every((part) => typeof part === "string" && part.trim()), `${id}: ${message[0]} is written`);
    }
    // Two different people, so the home screen reads as two chats.
    assert.notEqual(pair[0][0], pair[1][0], `${id}: two senders`);
  }
});

test("away messages: short for one line, and no number in the Korean", () => {
  for (const id of IDS) {
    for (const [name, line] of messages[id]) {
      assert.ok(line.length <= 24, `${id}: ${name} "${line}" is short`);
      assert.doesNotMatch(line, /\d/, `${id}: "${line}" carries no number`);
    }
  }
});

test("away messages: every sender speaks in that case's own scenes and has a portrait", () => {
  for (const id of IDS) {
    const scenes = scenesOf(id);
    for (const [name] of messages[id]) {
      assert.ok(scenes.includes(`speaker: "${name}"`), `${name} speaks in ${id}`);
      assert.ok(getSpeakerPortrait(name), `${name} (${id}) has a portrait, never a silhouette`);
    }
  }
});

test("away messages in English and Japanese: same cases, the dictionary's names, short lines", () => {
  for (const [lang, table, names, limit] of [["en", enAway, enSpeakers, 48], ["ja", jaAway, jaSpeakers, 26]]) {
    assert.deepEqual(Object.keys(table.messages), IDS, `${lang}: same cases`);
    for (const id of IDS) {
      const pair = table.messages[id];
      assert.equal(pair.length, 2, `${lang} ${id}: two messages`);
      pair.forEach(([name, line], at) => {
        assert.equal(name, names[messages[id][at][0]], `${lang} ${id}: ${messages[id][at][0]} as the dictionary prints them`);
        assert.ok(line && line.length <= limit, `${lang} ${id}: "${line}" is short`);
        assert.doesNotMatch(line, /[가-힣]/, `${lang} ${id}: "${line}" has no Hangul`);
      });
    }
  }
});
