import assert from "node:assert/strict";
import { test } from "node:test";

import { CASE_SEQUENCE } from "../../src/gameCases.js";
import { actOf } from "../../scripts/sim/round-eleven.mjs";
import { addAfterBust, FIRST_HOUR_CASES, longestBustRun } from "../../scripts/sim/round-twelve.mjs";
import { SIGN_POLICIES, signWayOf } from "../../scripts/sim/season-bot.mjs";

test("12-f: the first hour runs from 프롤로그 01 to 사건 05", () => {
  assert.equal(CASE_SEQUENCE[0], "prologue01");
  assert.equal(CASE_SEQUENCE[FIRST_HOUR_CASES - 1], "case05");
});

test("12-f: a board is after a BUST only when the board before it in the same case went BUST", () => {
  const at = (caseId) => CASE_SEQUENCE.indexOf(caseId) + 1;
  const sequence = [
    { caseNumber: at("prologue02"), bust: true },
    { caseNumber: at("prologue02"), bust: true },
    { caseNumber: at("prologue02"), bust: false },
    { caseNumber: at("prologue03"), bust: false },
    { caseNumber: at("case43"), bust: true },
    { caseNumber: at("case44"), bust: false },
  ];
  const rows = addAfterBust(sequence, actOf);
  assert.deepEqual(rows.get(0), { after: { boards: 2, busts: 1 }, fresh: { boards: 2, busts: 1 } });
  // A case's first board is fresh even when the case before ended on a BUST.
  assert.deepEqual(rows.get(8), { after: { boards: 0, busts: 0 }, fresh: { boards: 2, busts: 1 } });
  // It adds into what it is handed.
  addAfterBust(sequence.slice(0, 2), actOf, rows);
  assert.deepEqual(rows.get(0).after, { boards: 3, busts: 2 });
});

test("12-f: the longest BUST run counts the first hour only, across cases", () => {
  const sequence = [
    { caseNumber: 1, bust: true },
    { caseNumber: 2, bust: true },
    { caseNumber: 2, bust: false },
    { caseNumber: FIRST_HOUR_CASES, bust: true },
    { caseNumber: FIRST_HOUR_CASES + 1, bust: true },
    { caseNumber: FIRST_HOUR_CASES + 1, bust: true },
  ];
  assert.equal(longestBustRun(sequence), 2);
  assert.equal(longestBustRun(sequence, FIRST_HOUR_CASES + 1), 3);
  assert.equal(longestBustRun([]), 0);
});

test("12-f: the signing policies sign as named; listens-name signs by name only for a hand that listens", () => {
  assert.deepEqual([...SIGN_POLICIES], ["name", "terms", "listens-name", "name3", "split", "name1", "low-wall"]);
  assert.equal(signWayOf("name", { listens: false }), "name");
  assert.equal(signWayOf("terms", { listens: true }), "terms");
  assert.equal(signWayOf("listens-name", { listens: true }), "name");
  assert.equal(signWayOf("listens-name", { listens: false }), "terms");
  // 18-b: the hands that mix (the first n of 사건 44·46·48·49 by name; the last case's wall is always 3 closer).
  const at = (caseId) => ({ open: { caseId, windowIndex: 0 } });
  assert.deepEqual(["case44", "case46", "case48", "case49"].map((id) => signWayOf("name3", null, at(id))), ["name", "name", "name", "terms"]);
  assert.deepEqual(["case44", "case46", "case48", "case49"].map((id) => signWayOf("split", null, at(id))), ["name", "name", "terms", "terms"]);
  assert.deepEqual(["case44", "case46", "case48", "case49"].map((id) => signWayOf("name1", null, at(id))), ["name", "terms", "terms", "terms"]);
  assert.equal(signWayOf("low-wall", null, at("case49")), "terms");
});

test("Y3 짝 측정: a season's seed depends on its index alone, and differs season to season", async () => {
  const { pairSeed } = await import("../../scripts/sim/round-twelve.mjs");
  assert.equal(pairSeed(20261015, 3), pairSeed(20261015, 3));
  assert.notEqual(pairSeed(20261015, 3), pairSeed(20261015, 4));
  assert.ok(pairSeed(20261015, 0) >= 0 && pairSeed(20261015, 0) < 2 ** 32);
});

test("Y3 짝 측정: only the lines that differ, and KEY=VALUE lists", async () => {
  const { differingLines, parseEnvList } = await import("../../scripts/sim/round-twelve.mjs");
  assert.deepEqual(differingLines("a\nb\nc", "a\nB\nc\nd"), [
    { line: 2, a: "b", b: "B" },
    { line: 4, a: "", b: "d" },
  ]);
  assert.deepEqual(differingLines("same\r\n", "same\n"), []);
  assert.deepEqual(parseEnvList("RULES_MARK24=0, SIGN_POLICY=name"), { RULES_MARK24: "0", SIGN_POLICY: "name" });
  assert.deepEqual(parseEnvList(""), {});
  assert.throws(() => parseEnvList("RULES_MARK24"), /KEY=VALUE/);
});
