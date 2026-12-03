import assert from "node:assert/strict";
import test from "node:test";
import { applyRelics, BASE_SCHEMA, createRunSummary, normalizeRunState, RULES_MARK, RULES_MARK_KEY, RUN_INITIAL_STATE } from "../../src/gauntlet/gauntletEngine.js";
import {
  BEFORE_EIGHTEEN_RULE, EIGHTEEN_RULE, FRONT_PAGE_STEP_EIGHTEEN, getFrontPageStep, isMarkEighteenOn, isMarkSeventeenOn, RULES_EIGHTEEN_MARK, runPlaysEighteen,
  wantsMarkEighteen, withMarkEighteen, withMarkSeventeen,
} from "../../src/gauntlet/nextTableRules.js";
import { FRONT_PAGE_STEP, OVERCLOCK_STEP } from "../../src/gauntlet/tableRules.js";
import { getRowRules } from "../../src/rankingRecheck.js";
import { ALL_RULES, getTableRules } from "../../src/gauntlet/tableUnlocks.js";
import { relicOf, RELICS } from "../../src/gauntlet/relics.js";

const EIGHTEEN = withMarkEighteen(ALL_RULES, true);
const BEFORE = withMarkEighteen(ALL_RULES, false);

test("RULES_MARK 18: on by default, off in a script with RULES_MARK18=0, riding on 17, and a row of 17 or before played without it", () => {
  assert.equal(RULES_EIGHTEEN_MARK, 18);
  assert.ok(RULES_MARK >= 18, "RULES_MARK 19 keeps 18's rules");
  assert.equal(wantsMarkEighteen({}), true);
  assert.equal(wantsMarkEighteen({ process: { env: { RULES_MARK18: "0" } } }), false);
  assert.equal(isMarkEighteenOn(ALL_RULES), true);
  assert.equal(isMarkEighteenOn(EIGHTEEN), true);
  assert.equal(isMarkEighteenOn(BEFORE), false);
  assert.equal(BEFORE.has(BEFORE_EIGHTEEN_RULE), true);
  assert.equal(isMarkEighteenOn(withMarkSeventeen(ALL_RULES, false)), false, "a set without 17's rules has none of 18's");
  assert.equal(withMarkEighteen(withMarkSeventeen(ALL_RULES, false), true).has(EIGHTEEN_RULE), false);
  assert.equal(withMarkEighteen(EIGHTEEN, true), EIGHTEEN);
  // The recheck: a row of 17 (or before) was played without 18, a row of 18 with it.
  for (const mark of [5, 16, 17]) assert.equal(isMarkEighteenOn(getRowRules("case20", {}, mark)), false, `mark ${mark}`);
  assert.equal(getRowRules("case20", {}, 17).has(BEFORE_EIGHTEEN_RULE), true, "a row of 17 is rechecked as before18");
  assert.equal(isMarkEighteenOn(getRowRules("case20", {}, 18)), true);
});

test("9-g 1안: FRONT PAGE takes back 1~2 of OVERCLOCK's +4~6 under 18, 2~3 before it", () => {
  assert.deepEqual([...OVERCLOCK_STEP], [4, 6]);
  assert.deepEqual([...FRONT_PAGE_STEP], [2, 3], "the rule before 18 is as it was");
  assert.deepEqual([...FRONT_PAGE_STEP_EIGHTEEN], [1, 2]);
  assert.equal(getFrontPageStep(EIGHTEEN), FRONT_PAGE_STEP_EIGHTEEN);
  assert.equal(getFrontPageStep(BEFORE), FRONT_PAGE_STEP);
  // An OVERCLOCK board, its push widened by OVERCLOCK_STEP, laid with FRONT PAGE.
  const hot = { ...BASE_SCHEMA, mutations: ["overclock"], stepMin: BASE_SCHEMA.stepMin + OVERCLOCK_STEP[0], stepMax: BASE_SCHEMA.stepMax + OVERCLOCK_STEP[1] };
  const now = applyRelics(hot, ["frontPage"], EIGHTEEN);
  const before = applyRelics(hot, ["frontPage"], BEFORE);
  assert.deepEqual([hot.stepMin - now.stepMin, hot.stepMax - now.stepMax], [1, 2]);
  assert.deepEqual([hot.stepMin - before.stepMin, hot.stepMax - before.stepMax], [2, 3]);
  // A board without OVERCLOCK is not touched under either.
  for (const rules of [EIGHTEEN, BEFORE]) {
    const calm = applyRelics(BASE_SCHEMA, ["frontPage"], rules);
    assert.deepEqual([calm.stepMin, calm.stepMax], [BASE_SCHEMA.stepMin, BASE_SCHEMA.stepMax]);
  }
});

test("9-g 1안: FRONT PAGE's card says 1~2 of +4~6, not half, and keeps its +12%", () => {
  assert.match(RELICS.frontPage.text, /\+4~6\)가 1~2 줄어든다/);
  assert.doesNotMatch(RELICS.frontPage.text, /절반/);
  assert.match(RELICS.frontPage.text, /\+12%/);
  assert.equal(RELICS.frontPage.softens.text, "1면: 밀기 폭 1~2 덜 커짐");
});

test("review 12-02 낮음1: FRONT PAGE's words follow the season's mark (relicOf), not the page's", () => {
  const before = relicOf("frontPage", { rulesMark: 17 });
  assert.match(before.text, /절반/);
  assert.doesNotMatch(before.text, /1~2 줄어든다/);
  assert.equal(before.softens.text, "1면: 밀기 폭 절반만 커짐");
  for (const run of [{ rulesMark: 18 }, { rulesMark: RULES_MARK }, null, {}]) assert.equal(relicOf("frontPage", run), RELICS.frontPage);
  // A relic whose words never changed reads the same either way.
  assert.equal(relicOf("metronome", { rulesMark: 16 }).text, RELICS.metronome.text);
});

test("9-g: a new season is stamped 18; one begun under 17 plays 17's FRONT PAGE to its end and its rows say 17", () => {
  const fresh = normalizeRunState(RUN_INITIAL_STATE);
  const seventeen = normalizeRunState({ ...RUN_INITIAL_STATE, rulesMark: 17 });
  assert.equal(fresh.rulesMark, RULES_MARK, "a new season is stamped with the page's mark (19 since 10-b)");
  assert.equal(runPlaysEighteen(fresh), true);
  assert.equal(runPlaysEighteen(seventeen), false);
  assert.equal(runPlaysEighteen({}), true, "a run that says nothing is this page's");
  assert.equal(getFrontPageStep(getTableRules("case20", fresh)), FRONT_PAGE_STEP_EIGHTEEN);
  assert.equal(getFrontPageStep(getTableRules("case20", seventeen)), FRONT_PAGE_STEP);
  assert.equal(isMarkSeventeenOn(getTableRules("case20", seventeen)), true, "and keeps 17's own rules");
  assert.equal(isMarkSeventeenOn(getTableRules("case20", { rulesMark: 16 })), false);
  assert.equal(createRunSummary(fresh)[RULES_MARK_KEY], RULES_MARK);
  assert.equal(createRunSummary(seventeen)[RULES_MARK_KEY], 17, "rechecked by 17 (before18), as it played");
});
