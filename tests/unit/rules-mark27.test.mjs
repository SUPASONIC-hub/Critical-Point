import assert from "node:assert/strict";
import test from "node:test";
import { createRunSummary, createWindow, normalizeRunState, RULES_MARK, RULES_MARK_KEY, RUN_INITIAL_STATE } from "../../src/gauntlet/gauntletEngine.js";
import {
  countPaidScouts, isMarkTwentySevenOn, RULES_TWENTY_SEVEN_MARK, runPlaysTwentySeven, SCOUT_CASE_CAP, scoutPriceUnder, scoutsLeftUnder, wantsMarkTwentySeven,
} from "../../src/gauntlet/nextTableRules.js";
import { readTableMeters } from "../../src/gauntlet/tableMeters.js";
import { getTableRules } from "../../src/gauntlet/tableUnlocks.js";
import { getRowRules } from "../../src/rankingRecheck.js";
import { recheckCaseSettlement } from "../../src/settlementRecheck.js";

// 14-a (RULES_MARK 27): a case sells three paid first looks at 믿음 1, none past them; the record's free look is one more.
const scouted = (scoutTrust) => ({ threshold: { scouted: true, scoutTrust } });

test("RULES_MARK 27: on by default, off in a script with RULES_MARK27=0, a new season stamped with it, a row of 26 rechecked as before27", () => {
  assert.equal(RULES_TWENTY_SEVEN_MARK, 27);
  assert.ok(RULES_MARK >= 27);
  assert.equal(SCOUT_CASE_CAP, 3);
  assert.equal(wantsMarkTwentySeven({}), true);
  assert.equal(wantsMarkTwentySeven({ process: { env: { RULES_MARK27: "0" } } }), false);
  const fresh = normalizeRunState(RUN_INITIAL_STATE);
  assert.ok(fresh.rulesMark >= 27);
  assert.ok(createRunSummary(fresh)[RULES_MARK_KEY] >= 27);
  assert.equal(runPlaysTwentySeven(fresh), true);
  assert.equal(runPlaysTwentySeven({ rulesMark: 26 }), false);
  assert.equal(runPlaysTwentySeven({}), true, "a run that says nothing is this page's");
  assert.equal(isMarkTwentySevenOn(getTableRules("case10", fresh)), true);
  assert.equal(isMarkTwentySevenOn(getTableRules("case10", { rulesMark: 26 })), false, "a season begun at 26 keeps the ladder");
  assert.equal(isMarkTwentySevenOn(getRowRules("case10", {}, 27)), true);
  assert.equal(isMarkTwentySevenOn(getRowRules("case10", {}, 26)), false);
});

test("14-a: 믿음 1 for each of the first three paid looks, none past them; the free look stays free; before 27 the ladder", () => {
  const on = getRowRules("case10", {}, 27);
  const before = getRowRules("case10", {}, 26);
  assert.deepEqual([0, 1, 2, 3, 4].map((count) => scoutPriceUnder(on, count)), [1, 1, 1, Infinity, Infinity]);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((count) => scoutPriceUnder(before, count)), [1, 1, 1, 2, 2, 3], "G13's ladder");
  assert.equal(scoutPriceUnder(on, 3, true, 3), 0, "the record's free look is outside the three");
  assert.equal(scoutPriceUnder(on, 3, false, 2), 1, "three looks with the free one among them leave a paid one");
  assert.deepEqual([0, 2, 3, 5].map((paid) => scoutsLeftUnder(on, paid)), [3, 1, 0, 0]);
  assert.equal(scoutsLeftUnder(before, 2), null);
  assert.equal(countPaidScouts([scouted(1), scouted(0), scouted(1), {}]), 2);
});

test("14-a: the table sells no fourth paid look and says how many are left", () => {
  const run = normalizeRunState(RUN_INITIAL_STATE);
  const win = createWindow({ seed: "m27" });
  const read = (scoutPaid, scoutFree = false) => readTableMeters({ win, schema: win.schema, run, resources: { trust: 80 }, caseId: "case10", scoutCount: scoutPaid, scoutPaid, scoutFree });
  assert.equal(read(2).canPayScout, true);
  assert.equal(read(2).scoutLeft, 1);
  assert.equal(read(3).canPayScout, false);
  assert.equal(read(3).scoutLeft, 0);
  assert.equal(read(3, true).canPayScout, true, "the free look after a record");
  const old = readTableMeters({ win, schema: win.schema, run: { ...run, rulesMark: 26 }, resources: { trust: 80 }, caseId: "case10", scoutCount: 5, scoutPaid: 5 });
  assert.equal(old.canPayScout, true);
  assert.equal(old.scoutLeft, null);
});

test("14-a: the recheck breaks a case row with a fourth paid look at 27, not at 26 or with the free one", () => {
  const row = (mark, looks) => ({ case_id: "case10", decision_log: looks.map(scouted), dynamics: { [RULES_MARK_KEY]: mark } });
  const scoutBreaks = (result) => result.breaks.filter((found) => found.field === "scout");
  assert.deepEqual(scoutBreaks(recheckCaseSettlement(row(27, [1, 1, 0, 1]))), []);
  assert.deepEqual(scoutBreaks(recheckCaseSettlement(row(27, [1, 1, 1, 1]))), [{ entry: 3, field: "scout", expected: 3, found: 4 }]);
  assert.deepEqual(scoutBreaks(recheckCaseSettlement(row(26, [1, 1, 1, 2]))), []);
});
