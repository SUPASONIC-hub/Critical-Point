import assert from "node:assert/strict";
import test from "node:test";
import { createRunSummary, getLockCap, LOCK_CAP, normalizeRunState, RULES_MARK, RULES_MARK_KEY, RUN_INITIAL_STATE } from "../../src/gauntlet/gauntletEngine.js";
import {
  BEFORE_TWENTY_TWO_RULE, EXPOSE_CARRY_SIXTEEN, EXPOSE_CARRY_TWENTY_TWO, getExposeCarry, getStrikeHotCap, getStrikeHotGauge, isMarkTwentyTwoOn, RULES_TWENTY_TWO_MARK, runPlaysTwentyTwo, STRIKE_HOT_GAUGE, STRIKE_HOT_GAUGE_TWENTY_TWO, TWENTY_TWO_RULE, wantsMarkTwentyTwo, withMarkTwentyOne, withMarkTwentyTwo,
} from "../../src/gauntlet/nextTableRules.js";
import { getRowRules } from "../../src/rankingRecheck.js";
import { ALL_RULES, getTableRules } from "../../src/gauntlet/tableUnlocks.js";

const TWENTY_TWO = withMarkTwentyTwo(ALL_RULES, true);
const BEFORE = withMarkTwentyTwo(ALL_RULES, false);

test("RULES_MARK 22: on by default, off in a script with RULES_MARK22=0, riding on 21, and a row of 21 or before played without it", () => {
  assert.equal(RULES_TWENTY_TWO_MARK, 22);
  assert.ok(RULES_MARK >= 22);
  assert.equal(wantsMarkTwentyTwo({}), true);
  assert.equal(wantsMarkTwentyTwo({ process: { env: { RULES_MARK22: "0" } } }), false);
  assert.equal(isMarkTwentyTwoOn(ALL_RULES), true);
  assert.equal(isMarkTwentyTwoOn(TWENTY_TWO), true);
  assert.equal(isMarkTwentyTwoOn(BEFORE), false);
  assert.equal(BEFORE.has(BEFORE_TWENTY_TWO_RULE), true);
  assert.equal(isMarkTwentyTwoOn(withMarkTwentyOne(ALL_RULES, false)), false, "a set without 21's rules has none of 22's");
  assert.equal(withMarkTwentyTwo(withMarkTwentyOne(ALL_RULES, false), true).has(TWENTY_TWO_RULE), false);
  assert.equal(withMarkTwentyTwo(TWENTY_TWO, true), TWENTY_TWO);
  for (const mark of [5, 20, 21]) assert.equal(isMarkTwentyTwoOn(getRowRules("case20", {}, mark)), false, `mark ${mark}`);
  assert.equal(isMarkTwentyTwoOn(getRowRules("case20", {}, 22)), true);
});

test("12-c: STRIKE's hot cap opens at heat 56 under 22 and at 60 before; the cap itself is as it was", () => {
  assert.deepEqual([STRIKE_HOT_GAUGE, STRIKE_HOT_GAUGE_TWENTY_TWO], [60, 56]);
  assert.equal(getStrikeHotGauge(TWENTY_TWO), 56);
  assert.equal(getStrikeHotGauge(BEFORE), 60);
  assert.equal(getStrikeHotCap(TWENTY_TWO), getStrikeHotCap(BEFORE));
  assert.equal(getLockCap("strike", 56, true, TWENTY_TWO), getStrikeHotCap(TWENTY_TWO));
  assert.equal(getLockCap("strike", 55.9, true, TWENTY_TWO), LOCK_CAP);
  assert.equal(getLockCap("strike", 56, true, BEFORE), LOCK_CAP);
  assert.equal(getLockCap("strike", 60, true, BEFORE), getStrikeHotCap(BEFORE));
  assert.equal(getLockCap("steady", 58, true, TWENTY_TWO), LOCK_CAP, "only STRIKE");
});

test("12-c: a new season is stamped 22; one begun under 21 keeps 60 to its end and its rows say 21", () => {
  const fresh = normalizeRunState(RUN_INITIAL_STATE);
  const twentyOne = normalizeRunState({ ...RUN_INITIAL_STATE, rulesMark: 21 });
  assert.ok(fresh.rulesMark >= 22);
  assert.equal(runPlaysTwentyTwo(fresh), true);
  assert.equal(runPlaysTwentyTwo(twentyOne), false);
  assert.equal(runPlaysTwentyTwo({}), true, "a run that says nothing is this page's");
  assert.equal(getStrikeHotGauge(getTableRules("case20", fresh)), 56);
  assert.equal(getStrikeHotGauge(getTableRules("case20", twentyOne)), 60);
  assert.ok(createRunSummary(fresh)[RULES_MARK_KEY] >= 22);
  assert.equal(createRunSummary(twentyOne)[RULES_MARK_KEY], 21, "rechecked by 21 (before22), as it played");
});

test("12-c 3안: a charged EXPOSE cash carries ×1.33 under 22 and ×1.35 before", () => {
  assert.deepEqual([EXPOSE_CARRY_SIXTEEN, EXPOSE_CARRY_TWENTY_TWO], [1.35, 1.33]);
  assert.equal(getExposeCarry(TWENTY_TWO), 1.33);
  assert.equal(getExposeCarry(BEFORE), 1.35);
});
