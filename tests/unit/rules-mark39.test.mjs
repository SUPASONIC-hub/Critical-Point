// 21-b (RULES_MARK 39): from 2막 CARBON COPY holds back 2 of BLACKOUT's pull, not 3 (the user's Q21-b2 (1) of 2026-12-09).
import assert from "node:assert/strict";
import test from "node:test";
import { carbonHoldFor, createRunSummary, normalizeRunState, resolveWindow, RULES_MARK, RULES_MARK_KEY, RUN_INITIAL_STATE } from "../../src/gauntlet/gauntletEngine.js";
import {
  BEFORE_THIRTY_NINE_RULE, CARBON_COPY_HOLD_THIRTY_NINE, CARBON_LIGHT_FROM_ACT, isMarkThirtyNineOn, RULES_THIRTY_NINE_MARK, runPlaysThirtyNine, THIRTY_NINE_RULE, wantsMarkThirtyNine, withMarkThirtyEight, withMarkThirtyNine,
} from "../../src/gauntlet/nextTableRules.js";
import { CARBON_COPY_HOLD } from "../../src/gauntlet/tableRules.js";
import { getRowRules } from "../../src/rankingRecheck.js";
import { ALL_RULES, getTableRules } from "../../src/gauntlet/tableUnlocks.js";
import { RELICS } from "../../src/gauntlet/relics.js";
import relicsCopy from "../../src/copy/relics.js";
import enRelics from "../../src/locales/en/screens/relics.js";
import jaRelics from "../../src/locales/ja/screens/relics.js";

const THIRTY_NINE = withMarkThirtyNine(ALL_RULES, true);
const BEFORE = withMarkThirtyNine(ALL_RULES, false);
const staked = { id: "c", chips: 10, burn: {} };
/** The wall CARBON COPY gives back on a BUST's BLACKOUT board in `caseId`, for a season stamped `rulesMark` (none: this page's). */
const heldBack = (caseId, rulesMark) => {
  const stamp = rulesMark === undefined ? {} : { rulesMark };
  const bust = (relics) => {
    const run = normalizeRunState({ ...RUN_INITIAL_STATE, ...stamp, relics, open: { caseId } });
    return resolveWindow({ run, window: { status: "bust", cause: "push", gauge: 70 }, card: staked, rules: getTableRules(caseId, run) }).nextRun.schema;
  };
  return bust(["carbonCopy"]).wallMin - bust([]).wallMin;
};

test("RULES_MARK 39: on by default, off in a script with RULES_MARK39=0, riding on 38's set, and a row of 38 or before played without it", () => {
  assert.equal(RULES_THIRTY_NINE_MARK, 39);
  assert.ok(RULES_MARK >= 39);
  assert.equal(wantsMarkThirtyNine({}), true);
  assert.equal(wantsMarkThirtyNine({ process: { env: { RULES_MARK39: "0" } } }), false);
  assert.equal(isMarkThirtyNineOn(THIRTY_NINE), true);
  assert.equal(isMarkThirtyNineOn(BEFORE), false);
  assert.equal(BEFORE.has(BEFORE_THIRTY_NINE_RULE), true);
  assert.equal(isMarkThirtyNineOn(withMarkThirtyEight(ALL_RULES, false)), false, "a set without 38's rules has none of 39's");
  assert.equal(withMarkThirtyNine(withMarkThirtyEight(ALL_RULES, false), true).has(THIRTY_NINE_RULE), false);
  for (const mark of [5, 36, 37, 38]) assert.equal(isMarkThirtyNineOn(getRowRules("case20", {}, mark)), false, `mark ${mark}`);
  assert.equal(isMarkThirtyNineOn(getRowRules("case20", {}, 39)), true);
});

test("21-b: from 2막 CARBON COPY holds back 2 (8막's 6 too), 1막 3; a season begun at 38 keeps 3", () => {
  assert.deepEqual([CARBON_COPY_HOLD_THIRTY_NINE, CARBON_COPY_HOLD, CARBON_LIGHT_FROM_ACT], [2, 3, 2]);
  for (const caseId of ["case08", "case20", "case42", "case44"]) {
    assert.equal(heldBack(caseId), CARBON_COPY_HOLD_THIRTY_NINE, caseId);
    assert.equal(heldBack(caseId, 38), CARBON_COPY_HOLD, `${caseId} at 38`);
  }
  for (const caseId of ["case04", "case06"]) assert.equal(heldBack(caseId), CARBON_COPY_HOLD, caseId);
  assert.equal(carbonHoldFor({}, THIRTY_NINE), CARBON_COPY_HOLD, "a run with no case open is dealt as before");
  assert.equal(carbonHoldFor({ open: { caseId: "case20" } }, BEFORE), CARBON_COPY_HOLD);
  assert.equal(carbonHoldFor({ open: { caseId: "case20" } }, THIRTY_NINE), CARBON_COPY_HOLD_THIRTY_NINE);
});

test("21-b: the copy says 「2 덜 당긴다」 and 1막's 3, in three languages", () => {
  assert.ok(RELICS.carbonCopy.text.includes(`${CARBON_COPY_HOLD_THIRTY_NINE} 덜 당긴다(1막은 ${CARBON_COPY_HOLD})`));
  assert.ok(RELICS.carbonCopy.softens.text.includes(`${CARBON_COPY_HOLD_THIRTY_NINE} 덜 당김`));
  for (const words of [relicsCopy.relics?.carbonCopy ?? relicsCopy.carbonCopy, enRelics.relics?.carbonCopy ?? enRelics.carbonCopy, jaRelics.relics?.carbonCopy ?? jaRelics.carbonCopy]) {
    assert.match(words.textThirtyNine, /\{hold\}.*\{firstHold\}/);
    assert.match(words.softensThirtyNine, /\{hold\}.*\{firstHold\}/);
  }
});

test("21-b: a new season is stamped 39; one begun under 38 keeps CARBON COPY's 3 and its rows say 38", () => {
  const fresh = normalizeRunState(RUN_INITIAL_STATE);
  const thirtyEight = normalizeRunState({ ...RUN_INITIAL_STATE, rulesMark: 38 });
  assert.ok(fresh.rulesMark >= 39);
  assert.equal(runPlaysThirtyNine(fresh), true);
  assert.equal(runPlaysThirtyNine(thirtyEight), false);
  assert.equal(runPlaysThirtyNine({}), true);
  assert.ok(createRunSummary(fresh)[RULES_MARK_KEY] >= 39);
  assert.equal(createRunSummary(thirtyEight)[RULES_MARK_KEY], 38);
});
