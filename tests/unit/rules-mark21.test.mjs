import assert from "node:assert/strict";
import test from "node:test";
import { createRunSummary, createWindow, decisionWindowSeconds, getTableSchema, normalizeRunState, normalizeSchema, RULES_MARK, RULES_MARK_KEY, RUN_INITIAL_STATE } from "../../src/gauntlet/gauntletEngine.js";
import { HEARING_STAKE_CUT } from "../../src/gauntlet/actTwists.js";
import {
  BEFORE_TWENTY_ONE_RULE, isMarkTwentyOneOn, RULES_TWENTY_ONE_MARK, runPlaysTwentyOne, TWENTY_ONE_RULE, wantsMarkTwentyOne, withMarkTwenty, withMarkTwentyOne,
} from "../../src/gauntlet/nextTableRules.js";
import { STAKE_CLOCK_CUT } from "../../src/gauntlet/tableRules.js";
import { getRowRules } from "../../src/rankingRecheck.js";
import { ALL_RULES, getTableRules } from "../../src/gauntlet/tableUnlocks.js";

const TWENTY_ONE = withMarkTwentyOne(ALL_RULES, true);
const BEFORE = withMarkTwentyOne(ALL_RULES, false);
const inCase = (caseId, extra = {}) => normalizeRunState({ ...RUN_INITIAL_STATE, ...extra, open: { caseId } });

test("RULES_MARK 21: on by default, off in a script with RULES_MARK21=0, riding on 20, and a row of 20 or before played without it", () => {
  assert.equal(RULES_TWENTY_ONE_MARK, 21);
  assert.ok(RULES_MARK >= 21, "RULES_MARK 26 keeps 21's rules");
  assert.equal(wantsMarkTwentyOne({}), true);
  assert.equal(wantsMarkTwentyOne({ process: { env: { RULES_MARK21: "0" } } }), false);
  assert.equal(isMarkTwentyOneOn(ALL_RULES), true);
  assert.equal(isMarkTwentyOneOn(TWENTY_ONE), true);
  assert.equal(isMarkTwentyOneOn(BEFORE), false);
  assert.equal(BEFORE.has(BEFORE_TWENTY_ONE_RULE), true);
  assert.equal(isMarkTwentyOneOn(withMarkTwenty(ALL_RULES, false)), false, "a set without 20's rules has none of 21's");
  assert.equal(withMarkTwentyOne(withMarkTwenty(ALL_RULES, false), true).has(TWENTY_ONE_RULE), false);
  assert.equal(withMarkTwentyOne(TWENTY_ONE, true), TWENTY_ONE);
  for (const mark of [5, 19, 20]) assert.equal(isMarkTwentyOneOn(getRowRules("case20", {}, mark)), false, `mark ${mark}`);
  assert.equal(isMarkTwentyOneOn(getRowRules("case20", {}, 21)), true);
});

test("11-f: the stake clock takes HEARING_STAKE_CUT a tier on a board that carries it, STAKE_CLOCK_CUT on any other", () => {
  assert.deepEqual([HEARING_STAKE_CUT, STAKE_CLOCK_CUT], [3, 5]);
  const plain = { seconds: 45, stakeClock: true };
  const hearing = { ...plain, stakeCut: HEARING_STAKE_CUT };
  assert.deepEqual([20, 50, 70].map((gauge) => decisionWindowSeconds(gauge, plain)), [45, 40, 35]);
  assert.deepEqual([20, 50, 70].map((gauge) => decisionWindowSeconds(gauge, hearing)), [45, 42, 39]);
  assert.equal(normalizeSchema(hearing).stakeCut, 3, "the board keeps it through a save");
  assert.equal("stakeCut" in normalizeSchema(plain), false);
});

test("11-f: a hearing case's board carries the cut in a season begun at 21, not one begun at 20, and no other case's", () => {
  const fresh = inCase("case37");
  const twenty = inCase("case37", { rulesMark: 20 });
  const hearingBoard = getTableSchema(fresh);
  assert.equal(hearingBoard.stakeCut, HEARING_STAKE_CUT);
  assert.equal(hearingBoard.lockDrag, true, "it is the hearing's board");
  assert.equal("stakeCut" in getTableSchema(twenty), false, "a season begun under 20 keeps 5 a tier to its end");
  assert.equal(getTableSchema(twenty).lockDrag, true);
  assert.equal("stakeCut" in getTableSchema(inCase("case20")), false);
  // The window dealt from it runs the shorter cut.
  const win = createWindow({ schema: hearingBoard, seed: "g11f" });
  assert.equal(win.schema.stakeCut, HEARING_STAKE_CUT);
});

test("11-f: a new season is stamped 21; one begun under 20 keeps its rules and its rows say 20", () => {
  const fresh = normalizeRunState(RUN_INITIAL_STATE);
  const twenty = normalizeRunState({ ...RUN_INITIAL_STATE, rulesMark: 20 });
  assert.ok(fresh.rulesMark >= 21);
  assert.equal(runPlaysTwentyOne(fresh), true);
  assert.equal(runPlaysTwentyOne(twenty), false);
  assert.equal(runPlaysTwentyOne({}), true, "a run that says nothing is this page's");
  assert.equal(isMarkTwentyOneOn(getTableRules("case20", fresh)), true);
  assert.equal(isMarkTwentyOneOn(getTableRules("case20", twenty)), false);
  assert.ok(createRunSummary(fresh)[RULES_MARK_KEY] >= 21);
  assert.equal(createRunSummary(twenty)[RULES_MARK_KEY], 20, "rechecked by 20 (before21), as it played");
});

test("11-f: 청문회's line says the stake clock's 3 seconds in a season begun at 21, and reads as before in one begun at 20, in ko, en and ja", async () => {
  const { getCaseRule } = await import("../../src/gauntlet/weeklyRules.js");
  const ko = (await import("../../src/copy/weekRules.js")).default;
  const en = (await import("../../src/locales/en/screens/weekRules.js")).default;
  const ja = (await import("../../src/locales/ja/screens/weekRules.js")).default;
  for (const table of [ko, en, ja]) assert.match(table.actTwists.hearing.stakeLine, /\{cut\}/);
  const before = getCaseRule("case37", "hearing").text;
  const now = getCaseRule("case37", "hearing", { hearingCut: true }).text;
  assert.equal(now, `${before} 판돈이 오를 때 시계는 3초씩 줄어든다.`);
  assert.equal(getCaseRule("case37", "hearing", { hearingCut: false }).text, before);
  assert.equal(getCaseRule("case10", "lateBill", { hearingCut: true })?.text, getCaseRule("case10", "lateBill")?.text, "only the hearing's line");
});
