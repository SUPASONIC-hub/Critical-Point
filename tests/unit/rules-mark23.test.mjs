import assert from "node:assert/strict";
import test from "node:test";
import { BASE_SCHEMA, buildNextSchema, isShallowBlackoutCase, createRunSummary, describeMutations, normalizeRunState, normalizeSchema, RULES_MARK, RULES_MARK_KEY, RUN_INITIAL_STATE } from "../../src/gauntlet/gauntletEngine.js";
import {
  BEFORE_TWENTY_THREE_RULE, isMarkTwentyThreeOn, RULES_TWENTY_THREE_MARK, runPlaysTwentyThree, SHALLOW_BLACKOUT_CASES, SHALLOW_BLACKOUT_WALL, TWENTY_THREE_RULE, wantsMarkTwentyThree, withMarkTwentyThree, withMarkTwentyTwo,
} from "../../src/gauntlet/nextTableRules.js";
import { BLACKOUT_WALL_SHIFT } from "../../src/gauntlet/tableRules.js";
import { getRowRules } from "../../src/rankingRecheck.js";
import { ALL_RULES, getTableRules, getUnlockIntro } from "../../src/gauntlet/tableUnlocks.js";
import unlocksCopy from "../../src/copy/unlocks.js";

const TWENTY_THREE = withMarkTwentyThree(ALL_RULES, true);
const BEFORE = withMarkTwentyThree(ALL_RULES, false);
const fresh = normalizeRunState(RUN_INITIAL_STATE);
const twentyTwo = normalizeRunState({ ...RUN_INITIAL_STATE, rulesMark: 22 });
const inCase = (run, caseId) => ({ ...run, open: { caseId } });
const bustAfter = (run, caseId) => buildNextSchema({ outcome: "bust", cause: "push", gauge: 70, pushes: 3, caseClosed: false, rules: getTableRules(caseId, run), shallowBlackout: isShallowBlackoutCase(inCase(run, caseId), getTableRules(caseId, run)) });

test("RULES_MARK 23: on by default, off in a script with RULES_MARK23=0, riding on 22, and a row of 22 or before played without it", () => {
  assert.equal(RULES_TWENTY_THREE_MARK, 23);
  assert.ok(RULES_MARK >= 23);
  assert.equal(wantsMarkTwentyThree({}), true);
  assert.equal(wantsMarkTwentyThree({ process: { env: { RULES_MARK23: "0" } } }), false);
  assert.equal(isMarkTwentyThreeOn(TWENTY_THREE), true);
  assert.equal(isMarkTwentyThreeOn(BEFORE), false);
  assert.equal(BEFORE.has(BEFORE_TWENTY_THREE_RULE), true);
  assert.equal(isMarkTwentyThreeOn(withMarkTwentyTwo(ALL_RULES, false)), false, "a set without 22's rules has none of 23's");
  assert.equal(withMarkTwentyThree(withMarkTwentyTwo(ALL_RULES, false), true).has(TWENTY_THREE_RULE), false);
  for (const mark of [5, 21, 22]) assert.equal(isMarkTwentyThreeOn(getRowRules("case20", {}, mark)), false, `mark ${mark}`);
  assert.equal(isMarkTwentyThreeOn(getRowRules("case20", {}, 23)), true);
});

test("12-a: 프롤로그 02 to 사건 03 deal a shallow BLACKOUT in a season begun at 23; 사건 04 on, a season begun at 22 and NEW GAME+ as before", () => {
  assert.deepEqual(SHALLOW_BLACKOUT_CASES, ["prologue02", "prologue03", "prologue04", "prologue05", "case01", "case02", "case03"]);
  const shallowIn = (run, caseId) => isShallowBlackoutCase(inCase(run, caseId), getTableRules(caseId, run));
  for (const caseId of SHALLOW_BLACKOUT_CASES) {
    assert.equal(shallowIn(fresh, caseId), true, caseId);
    assert.equal(shallowIn(twentyTwo, caseId), false, `${caseId} at 22`);
    assert.equal(shallowIn({ ...fresh, veteran: true }, caseId), false, `${caseId} NEW GAME+`);
    assert.equal(shallowIn({ ...fresh, practice: { relics: [] } }, caseId), false, `${caseId} practice`);
  }
  for (const caseId of ["prologue01", "case04", "case05", "case30"]) assert.equal(shallowIn(fresh, caseId), false, caseId);
  // A season begun at 22 still deals the deep one in 사건 02.
  assert.equal(bustAfter(twentyTwo, "case02").faceDown, true);
});

test("12-a: a shallow BLACKOUT moves the wall SHALLOW_BLACKOUT_WALL and leaves the cards face up, and says so", () => {
  assert.deepEqual([SHALLOW_BLACKOUT_WALL, BLACKOUT_WALL_SHIFT], [3, 6]);
  const shallow = bustAfter(fresh, "case02");
  const deep = bustAfter(fresh, "case04");
  assert.equal(shallow.faceDown, false);
  assert.equal(shallow.shallowBlackout, true);
  assert.equal(shallow.wallMin, BASE_SCHEMA.wallMin - 3);
  assert.equal(shallow.wallMax, BASE_SCHEMA.wallMax - 3);
  assert.ok(shallow.mutations.includes("blackout"));
  assert.equal(deep.faceDown, true);
  assert.equal("shallowBlackout" in deep, false);
  assert.equal(deep.wallMin, BASE_SCHEMA.wallMin - 6);
  assert.equal(normalizeSchema(shallow).shallowBlackout, true, "the board keeps it through a save");
  const [said] = describeMutations(shallow).filter((entry) => entry.id === "blackout");
  assert.match(said.text, /벽이 3 가까워진다/);
  assert.match(said.text, /사건 04/);
  const [deepSaid] = describeMutations(deep).filter((entry) => entry.id === "blackout");
  assert.match(deepSaid.text, /가려지고, 벽이 6/);
  // The briefing of 프롤로그 02 and 사건 04 says where the cards go, in ko (the other languages' lines are the same keys).
  assert.deepEqual(getUnlockIntro("prologue02", fresh), unlocksCopy.steps.prologue02.introTwentyThree);
  assert.match(unlocksCopy.steps.prologue02.introTwentyThree[1], /벽이 3 가까워집니다/);
  assert.match(unlocksCopy.steps.case04.introTwentyThree[0], /벽이 6/);
});

test("12-a: a new season is stamped 23; one begun under 22 keeps its rules and its rows say 22", () => {
  assert.ok(fresh.rulesMark >= 23);
  assert.equal(runPlaysTwentyThree(fresh), true);
  assert.equal(runPlaysTwentyThree(twentyTwo), false);
  assert.equal(runPlaysTwentyThree({}), true);
  assert.ok(createRunSummary(fresh)[RULES_MARK_KEY] >= 23);
  assert.equal(createRunSummary(twentyTwo)[RULES_MARK_KEY], 22);
});
