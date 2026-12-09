// 20-a (RULES_MARK 37): from 2막 a BUST's BLACKOUT pulls the wall 4 closer, not 6 (the user's Q20-a3 (1) of 2026-12-08).
import assert from "node:assert/strict";
import test from "node:test";
import { BASE_SCHEMA, blackoutWallFor, buildNextSchema, createRunSummary, describeMutations, isShallowBlackoutCase, normalizeRunState, normalizeSchema, resolveWindow, RULES_MARK, RULES_MARK_KEY, RUN_INITIAL_STATE } from "../../src/gauntlet/gauntletEngine.js";
import {
  BEFORE_THIRTY_SEVEN_RULE, BLACKOUT_LIGHT_FROM_ACT, BLACKOUT_WALL_THIRTY_SEVEN, isMarkThirtySevenOn, RULES_THIRTY_SEVEN_MARK, runPlaysThirtySeven, THIRTY_SEVEN_RULE, wantsMarkThirtySeven, withMarkThirtySeven, withMarkTwentySeven,
} from "../../src/gauntlet/nextTableRules.js";
import { BLACKOUT_WALL_SHIFT, CARBON_COPY_HOLD } from "../../src/gauntlet/tableRules.js";
import { actOfCase } from "../../src/gauntlet/relicWork.js";
import { getRowRules } from "../../src/rankingRecheck.js";
import { ALL_RULES, getTableRules, getUnlockIntro } from "../../src/gauntlet/tableUnlocks.js";
import unlocksCopy from "../../src/copy/unlocks.js";
import enUnlocks from "../../src/locales/en/screens/unlocks.js";
import jaUnlocks from "../../src/locales/ja/screens/unlocks.js";
import { RELICS } from "../../src/gauntlet/relics.js";

const THIRTY_SEVEN = withMarkThirtySeven(ALL_RULES, true);
const BEFORE = withMarkThirtySeven(ALL_RULES, false);
const fresh = normalizeRunState(RUN_INITIAL_STATE);
// 21-a/21-b (RULES_MARK 38, 39) move 8막's wall and CARBON COPY's hold; a season stamped 37 plays 37 as it was.
const thirtySevenRun = normalizeRunState({ ...RUN_INITIAL_STATE, rulesMark: 37 });
const thirtySix = normalizeRunState({ ...RUN_INITIAL_STATE, rulesMark: 36 });
const inCase = (run, caseId) => ({ ...run, open: { caseId } });
const bustAfter = (run, caseId, relics = []) => {
  const rules = getTableRules(caseId, run);
  const at = inCase(run, caseId);
  return buildNextSchema({ outcome: "bust", cause: "push", gauge: 70, pushes: 3, caseClosed: false, relics, rules, shallowBlackout: isShallowBlackoutCase(at, rules), blackoutWall: blackoutWallFor(at, rules) });
};

test("RULES_MARK 37: on by default, off in a script with RULES_MARK37=0, riding on 27's set, and a row of 36 or before played without it", () => {
  assert.equal(RULES_THIRTY_SEVEN_MARK, 37);
  assert.ok(RULES_MARK >= 37);
  assert.equal(wantsMarkThirtySeven({}), true);
  assert.equal(wantsMarkThirtySeven({ process: { env: { RULES_MARK37: "0" } } }), false);
  assert.equal(isMarkThirtySevenOn(THIRTY_SEVEN), true);
  assert.equal(isMarkThirtySevenOn(BEFORE), false);
  assert.equal(BEFORE.has(BEFORE_THIRTY_SEVEN_RULE), true);
  assert.equal(isMarkThirtySevenOn(withMarkTwentySeven(ALL_RULES, false)), false, "a set without 27's rules has none of 37's");
  assert.equal(withMarkThirtySeven(withMarkTwentySeven(ALL_RULES, false), true).has(THIRTY_SEVEN_RULE), false);
  for (const mark of [5, 23, 27, 36]) assert.equal(isMarkThirtySevenOn(getRowRules("case20", {}, mark)), false, `mark ${mark}`);
  assert.equal(isMarkThirtySevenOn(getRowRules("case20", {}, 37)), true);
});

test("20-a: from 2막 a BUST's BLACKOUT pulls the wall 4, the cards still face down; 1막 and a season begun at 36 as before", () => {
  assert.deepEqual([BLACKOUT_WALL_THIRTY_SEVEN, BLACKOUT_WALL_SHIFT, BLACKOUT_LIGHT_FROM_ACT], [4, 6, 2]);
  assert.equal(actOfCase("case07"), 1);
  assert.equal(actOfCase("case08"), 2);
  for (const caseId of ["case08", "case20", "case44"]) {
    const board = bustAfter(thirtySevenRun, caseId);
    assert.equal(board.wallMin, BASE_SCHEMA.wallMin - 4, caseId);
    assert.equal(board.wallMax, BASE_SCHEMA.wallMax - 4, caseId);
    assert.equal(board.faceDown, true, caseId);
    assert.equal(board.blackoutWall, 4, caseId);
    assert.equal(normalizeSchema(board).blackoutWall, 4, "the board keeps it through a save");
    const before = bustAfter(thirtySix, caseId);
    assert.equal(before.wallMin, BASE_SCHEMA.wallMin - 6, `${caseId} at 36`);
    assert.equal("blackoutWall" in before, false, `${caseId} at 36`);
  }
  // 1막: 사건 04~06 the deep 6 (07 is the act's peak, its wall closer still), 프롤로그 02~사건 03 12-a's shallow 3.
  for (const caseId of ["case04", "case06"]) assert.equal(bustAfter(fresh, caseId).wallMin, BASE_SCHEMA.wallMin - 6, caseId);
  assert.equal(bustAfter(fresh, "case02").wallMin, BASE_SCHEMA.wallMin - 3);
  assert.equal(blackoutWallFor({}, THIRTY_SEVEN), BLACKOUT_WALL_SHIFT, "a run with no case open is dealt as before");
});

test("20-a: the table deals it -- resolveWindow's BUST in 2막 moves the wall 4, CARBON COPY holds 3 of it back", () => {
  const staked = { id: "c", chips: 10, burn: {} };
  const bust = (run) => resolveWindow({ run, window: { status: "bust", cause: "push", gauge: 70 }, card: staked, rules: getTableRules("case20", run) }).nextRun.schema;
  const plain = bust(normalizeRunState({ ...RUN_INITIAL_STATE, rulesMark: 37, open: { caseId: "case20" } }));
  const copy = bust(normalizeRunState({ ...RUN_INITIAL_STATE, rulesMark: 37, relics: ["carbonCopy"], open: { caseId: "case20" } }));
  const old = bust(normalizeRunState({ ...RUN_INITIAL_STATE, rulesMark: 36, open: { caseId: "case20" } }));
  assert.equal(copy.wallMin - plain.wallMin, CARBON_COPY_HOLD);
  assert.equal(plain.wallMin - old.wallMin, BLACKOUT_WALL_SHIFT - BLACKOUT_WALL_THIRTY_SEVEN);
  // 21-b (RULES_MARK 39): the page's copy says 39's hold now (rules-mark39.test.mjs); the sentence is the same.
  assert.ok(RELICS.carbonCopy.text.includes("덜 당긴다"));
});

test("20-a: BLACKOUT's line says the board's own wall, in the briefing of 사건 04 too, in three languages", () => {
  const [light] = describeMutations(bustAfter(fresh, "case20")).filter((entry) => entry.id === "blackout");
  assert.match(light.text, /벽이 4 가까워진다/);
  const [deep] = describeMutations(bustAfter(fresh, "case05")).filter((entry) => entry.id === "blackout");
  assert.match(deep.text, /벽이 6 가까워진다/);
  // 21-a (RULES_MARK 38): the page's briefing says 38's (rules-mark38.test.mjs); 37's line is kept as it was.
  assert.ok(getUnlockIntro("case04", fresh).includes(unlocksCopy.steps.case04.introThirtyEight[0]));
  assert.match(unlocksCopy.steps.case04.introThirtySeven[0], /2막 사건 08부터는 4/);
  assert.match(enUnlocks.steps.case04.introThirtySeven[0], /4 from Act 2, Case 08/);
  assert.match(jaUnlocks.steps.case04.introThirtySeven[0], /事件08からは4/);
});

test("20-a: a new season is stamped 37; one begun under 36 keeps BLACKOUT's 6 and its rows say 36", () => {
  assert.ok(fresh.rulesMark >= 37);
  assert.equal(runPlaysThirtySeven(fresh), true);
  assert.equal(runPlaysThirtySeven(thirtySix), false);
  assert.equal(runPlaysThirtySeven({}), true);
  assert.ok(createRunSummary(fresh)[RULES_MARK_KEY] >= 37);
  assert.equal(createRunSummary(thirtySix)[RULES_MARK_KEY], 36);
});
