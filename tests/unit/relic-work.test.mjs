import assert from "node:assert/strict";
import { test } from "node:test";

import { ACT_START_CASES } from "../../src/gauntlet/actCardGate.js";
import { findAudit, readAudit } from "../../src/gauntlet/auditRisk.js";
import { normalizeRunState } from "../../src/gauntlet/gauntletEngine.js";
import { normalizeRelicWork } from "../../src/gauntlet/relics.js";
import { actOfCase, addRelicWork, readRelicWork, WORK_ACT_STARTS } from "../../src/gauntlet/relicWork.js";

test("12-d: the act starts are the act card's", () => {
  assert.deepEqual(WORK_ACT_STARTS, ACT_START_CASES);
  assert.equal(actOfCase("prologue03"), 0);
  assert.equal(actOfCase("case01"), 1);
  assert.equal(actOfCase("case07"), 1);
  assert.equal(actOfCase("case08"), 2);
  assert.equal(actOfCase("case49"), 8);
  assert.equal(actOfCase("final"), 8);
  assert.equal(actOfCase("nowhere"), null);
  assert.equal(actOfCase(undefined), null);
});

test("12-d: a window adds one to each tool that worked, and a new act starts the count over", () => {
  const one = addRelicWork(null, ["insurance", "metronome", "insurance"], "case02");
  assert.deepEqual(one, { act: 1, counts: { insurance: 1, metronome: 1 } }, "a tool named twice on one window worked once");
  const two = addRelicWork(one, ["insurance"], "case03");
  assert.deepEqual(two.counts, { insurance: 2, metronome: 1 });
  assert.deepEqual(addRelicWork(two, [], "case08"), { act: 2, counts: {} }, "case08 opens act 2");
  assert.deepEqual(addRelicWork(two, ["insurance"], "case03", { practice: true }), two, "a replay counts nothing");
  assert.deepEqual(addRelicWork(two, ["insurance"], null), two, "nor a window off the sequence");
  assert.equal(addRelicWork(null, ["insurance"], null), null);
  assert.deepEqual(addRelicWork(null, ["notATool"], "case02"), { act: 1, counts: {} });
  assert.deepEqual(addRelicWork(null, undefined, "case02"), { act: 1, counts: {} });
});

test("12-d: the draft reads each held tool, and the act before when a new act opens", () => {
  const run = { relicWork: { act: 1, counts: { insurance: 3 } }, open: { caseId: "case05" } };
  assert.deepEqual(readRelicWork(run, ["insurance", "metronome"]), { when: "this", counts: { insurance: 3, metronome: 0 } });
  assert.equal(readRelicWork({ ...run, open: { caseId: "case08" } }, ["insurance"]).when, "last");
  assert.deepEqual(readRelicWork(null, ["insurance"]), { when: "this", counts: { insurance: 0 } });
  assert.deepEqual(readRelicWork({ open: { caseId: "case08" } }), { when: "this", counts: {} });
  assert.equal(readRelicWork({ relicWork: run.relicWork }, ["insurance"]).when, "this", "a run with no case open reads its count as this act's");
});

test("12-d: the save keeps the count, and a run with none is as it was", () => {
  assert.equal("relicWork" in normalizeRunState({}), false);
  assert.deepEqual(normalizeRunState({ relicWork: { act: 3, counts: { insurance: 2, bogus: 4, metronome: 0, heatSink: 1.5 } } }).relicWork, { act: 3, counts: { insurance: 2 } });
  assert.equal(normalizeRelicWork({ act: 9, counts: {} }), null);
  assert.equal(normalizeRelicWork({ act: "1", counts: {} }), null);
  assert.equal(normalizeRelicWork(null), null);
  assert.deepEqual(normalizeRelicWork({ act: 0 }), { act: 0, counts: {} });
  assert.equal(normalizeRelicWork({ act: 2, counts: { insurance: 5000 } }).counts.insurance, 999);
});

test("12-e: the smoothness preview -- the cash button's line and the gauge's band -- only from one short of the limit", () => {
  const run = normalizeRunState({});
  const low = readAudit(run, [41, 42, 43], { gauge: 42, pushes: 2 });
  assert.equal(low.count, 3);
  assert.equal(low.atRisk, false);
  assert.equal(low.spoken, null);
  assert.equal(low.band, null);
  const high = readAudit(run, [41, 42, 43, 41], { gauge: 42, pushes: 2 });
  assert.equal(high.atRisk, true);
  assert.match(high.spoken, /같은 자리 확정 5\//);
  assert.deepEqual(high.band, [41, 44]);
  // The count's own reading (before RULES_MARK 9) says it on every cash, as it did.
  assert.match(readAudit(run, 0, { gauge: 50, pushes: 1 }).spoken, /감사/);
});

test("12-e: the table's voice says the smoothness only from one short of the limit", () => {
  const before = { windowIndex: 4, runPot: 10, vault: 0, audit: { count: 2, limit: 5 } };
  assert.equal(findAudit(before, { windowIndex: 5, runPot: 20, vault: 0, audit: { count: 3, limit: 5, quiet: true } }), null);
  assert.match(findAudit(before, { windowIndex: 5, runPot: 20, vault: 0, audit: { count: 4, limit: 5 } }).text, /4\/5/);
});

test("12-d 1안: the swap step's line says the count in each language, this act and the last", async () => {
  const { default: ko } = await import("../../src/copy/relics.js");
  const { default: en } = await import("../../src/locales/en/screens/relics.js");
  const { default: ja } = await import("../../src/locales/ja/screens/relics.js");
  for (const copy of [ko, en, ja]) {
    assert.deepEqual(Object.keys(copy.draft.work).sort(), ["last", "this"]);
    for (const line of Object.values(copy.draft.work)) assert.match(line, /\{count\}/);
    assert.equal(copy.draft.workStrip, undefined, "the strip (2안) went with Q-R (1)");
  }
});
