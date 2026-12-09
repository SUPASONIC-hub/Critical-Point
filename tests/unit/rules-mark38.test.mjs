// 21-a (RULES_MARK 38): from 8막 a BUST's BLACKOUT pulls the wall 6 again; 2~7막 keep 37's 4 (the user's Q21-a2 (1) of 2026-12-09).
import assert from "node:assert/strict";
import test from "node:test";
import { BASE_SCHEMA, blackoutWallFor, buildNextSchema, createRunSummary, describeMutations, isShallowBlackoutCase, normalizeRunState, resolveWindow, RULES_MARK, RULES_MARK_KEY, RUN_INITIAL_STATE } from "../../src/gauntlet/gauntletEngine.js";
import {
  BEFORE_THIRTY_EIGHT_RULE, BLACKOUT_DEEP_FROM_ACT, BLACKOUT_WALL_THIRTY_SEVEN, isMarkThirtyEightOn, RULES_THIRTY_EIGHT_MARK, runPlaysThirtyEight, THIRTY_EIGHT_RULE, wantsMarkThirtyEight, withMarkThirtyEight, withMarkThirtySeven,
} from "../../src/gauntlet/nextTableRules.js";
import { BLACKOUT_WALL_SHIFT } from "../../src/gauntlet/tableRules.js";
import { actOfCase } from "../../src/gauntlet/relicWork.js";
import { getRowRules } from "../../src/rankingRecheck.js";
import { ALL_RULES, getTableRules, getUnlockIntro } from "../../src/gauntlet/tableUnlocks.js";
import unlocksCopy from "../../src/copy/unlocks.js";
import enUnlocks from "../../src/locales/en/screens/unlocks.js";
import jaUnlocks from "../../src/locales/ja/screens/unlocks.js";

const THIRTY_EIGHT = withMarkThirtyEight(ALL_RULES, true);
const BEFORE = withMarkThirtyEight(ALL_RULES, false);
const fresh = normalizeRunState(RUN_INITIAL_STATE);
const thirtySeven = normalizeRunState({ ...RUN_INITIAL_STATE, rulesMark: 37 });
const thirtySix = normalizeRunState({ ...RUN_INITIAL_STATE, rulesMark: 36 });
const inCase = (run, caseId) => ({ ...run, open: { caseId } });
const bustAfter = (run, caseId) => {
  const rules = getTableRules(caseId, run);
  const at = inCase(run, caseId);
  return buildNextSchema({ outcome: "bust", cause: "push", gauge: 70, pushes: 3, caseClosed: false, rules, shallowBlackout: isShallowBlackoutCase(at, rules), blackoutWall: blackoutWallFor(at, rules) });
};

test("RULES_MARK 38: on by default, off in a script with RULES_MARK38=0, riding on 37's set, and a row of 37 or before played without it", () => {
  assert.equal(RULES_THIRTY_EIGHT_MARK, 38);
  assert.ok(RULES_MARK >= 38);
  assert.equal(wantsMarkThirtyEight({}), true);
  assert.equal(wantsMarkThirtyEight({ process: { env: { RULES_MARK38: "0" } } }), false);
  assert.equal(isMarkThirtyEightOn(THIRTY_EIGHT), true);
  assert.equal(isMarkThirtyEightOn(BEFORE), false);
  assert.equal(BEFORE.has(BEFORE_THIRTY_EIGHT_RULE), true);
  assert.equal(isMarkThirtyEightOn(withMarkThirtySeven(ALL_RULES, false)), false, "a set without 37's rules has none of 38's");
  assert.equal(withMarkThirtyEight(withMarkThirtySeven(ALL_RULES, false), true).has(THIRTY_EIGHT_RULE), false);
  for (const mark of [5, 27, 36, 37]) assert.equal(isMarkThirtyEightOn(getRowRules("case44", {}, mark)), false, `mark ${mark}`);
  assert.equal(isMarkThirtyEightOn(getRowRules("case44", {}, 38)), true);
});

test("21-a: 8막 BLACKOUT pulls the wall 6 again, the cards face down; 2~7막 keep 4; a season begun at 37 keeps 4 in 8막, at 36 6 from 2막", () => {
  assert.equal(BLACKOUT_DEEP_FROM_ACT, 8);
  assert.equal(actOfCase("case42"), 7);
  assert.equal(actOfCase("case43"), 8);
  assert.equal(actOfCase("final"), 8);
  // final is a peak case, its wall closer still (`applyPeak`).
  for (const caseId of ["case43", "case44"]) {
    const board = bustAfter(fresh, caseId);
    assert.equal(board.wallMin, BASE_SCHEMA.wallMin - BLACKOUT_WALL_SHIFT, caseId);
    assert.equal(board.wallMax, BASE_SCHEMA.wallMax - BLACKOUT_WALL_SHIFT, caseId);
    assert.equal(board.faceDown, true, caseId);
    assert.equal("blackoutWall" in board, false, `${caseId}: the wall before 37 is not written`);
    assert.equal(bustAfter(thirtySeven, caseId).wallMin, BASE_SCHEMA.wallMin - BLACKOUT_WALL_THIRTY_SEVEN, `${caseId} at 37`);
    assert.equal(bustAfter(thirtySix, caseId).wallMin, BASE_SCHEMA.wallMin - BLACKOUT_WALL_SHIFT, `${caseId} at 36`);
  }
  for (const caseId of ["case08", "case20", "case42"]) {
    const board = bustAfter(fresh, caseId);
    assert.equal(board.wallMin, BASE_SCHEMA.wallMin - BLACKOUT_WALL_THIRTY_SEVEN, caseId);
    assert.equal(board.blackoutWall, BLACKOUT_WALL_THIRTY_SEVEN, caseId);
  }
  // 1막 and the first hour as before.
  assert.equal(bustAfter(fresh, "case04").wallMin, BASE_SCHEMA.wallMin - BLACKOUT_WALL_SHIFT);
  assert.equal(bustAfter(fresh, "case02").wallMin, BASE_SCHEMA.wallMin - 3);
});

test("21-a: the table deals it -- resolveWindow's BUST in 8막 moves the wall 6, and the line says 6", () => {
  const staked = { id: "c", chips: 10, burn: {} };
  const bust = (run) => resolveWindow({ run, window: { status: "bust", cause: "push", gauge: 70 }, card: staked, rules: getTableRules("case44", run) }).nextRun.schema;
  const now = bust(normalizeRunState({ ...RUN_INITIAL_STATE, open: { caseId: "case44" } }));
  const old = bust(normalizeRunState({ ...RUN_INITIAL_STATE, rulesMark: 37, open: { caseId: "case44" } }));
  assert.equal(old.wallMin - now.wallMin, BLACKOUT_WALL_SHIFT - BLACKOUT_WALL_THIRTY_SEVEN);
  const [line] = describeMutations(bustAfter(fresh, "case44")).filter((entry) => entry.id === "blackout");
  assert.match(line.text, /벽이 6 가까워진다/);
});

test("21-a: 사건 04's briefing says 2~7막's 4, in three languages", () => {
  assert.ok(getUnlockIntro("case04", fresh).includes(unlocksCopy.steps.case04.introThirtyEight[0]));
  assert.match(unlocksCopy.steps.case04.introThirtyEight[0], /2막 사건 08부터 7막까지는 4/);
  assert.match(enUnlocks.steps.case04.introThirtyEight[0], /4 from Act 2, Case 08, through Act 7/);
  assert.match(jaUnlocks.steps.case04.introThirtyEight[0], /事件08から第7幕までは4/);
});

test("21-a: a new season is stamped 38 or later; one begun under 37 keeps its 8막 BLACKOUT and its rows say 37", () => {
  assert.ok(fresh.rulesMark >= 38);
  assert.equal(runPlaysThirtyEight(fresh), true);
  assert.equal(runPlaysThirtyEight(thirtySeven), false);
  assert.equal(runPlaysThirtyEight({}), true);
  assert.ok(createRunSummary(fresh)[RULES_MARK_KEY] >= 38);
  assert.equal(createRunSummary(thirtySeven)[RULES_MARK_KEY], 37);
});
