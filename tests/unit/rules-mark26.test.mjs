import assert from "node:assert/strict";
import test from "node:test";
import { CASE_SEQUENCE } from "../../src/gameCases.js";
import { getEndingVariant, getSeasonStrain } from "../../src/gameLogic.js";
import { createRunSummary, normalizeRunState, RULES_MARK, RULES_MARK_KEY, RUN_INITIAL_STATE } from "../../src/gauntlet/gauntletEngine.js";
import { isMarkTwentyOneOn, LATE_ACT_WEIGHT, marksLateActs, RULES_TWENTY_SIX_MARK, wantsMarkTwentySix } from "../../src/gauntlet/nextTableRules.js";
import { getRowRules } from "../../src/rankingRecheck.js";
import { getCaseWeight, LATE_ACT_START, readSeasonMark, seasonWeighsLateActs } from "../../src/seasonStanding.js";

const resources = (value) => ({ time: 60, capital: value, trust: value, legitimacy: value, humanCost: 0, fatigue: 10 });
/** A whole season: every case before 7막 closed on `early`, every case from it on `late`, its rows marked `mark`. */
const season = (early, late, mark) => {
  const at = CASE_SEQUENCE.indexOf(LATE_ACT_START);
  return Object.fromEntries(CASE_SEQUENCE.map((caseId, index) => [caseId, {
    caseId,
    finalResources: resources(index >= at ? late : early),
    ...(mark === undefined ? {} : { gauntlet: { logicStreak: 0, [RULES_MARK_KEY]: mark } }),
  }]));
};

test("RULES_MARK 26: on by default, off in a script with RULES_MARK26=0, a new season stamped with it, no table rule moved", () => {
  assert.equal(RULES_TWENTY_SIX_MARK, 26);
  assert.ok(RULES_MARK >= 26, "RULES_MARK 27 keeps 26's weight");
  assert.equal(LATE_ACT_WEIGHT, 1.5);
  assert.equal(wantsMarkTwentySix({}), true);
  assert.equal(wantsMarkTwentySix({ process: { env: { RULES_MARK26: "0" } } }), false);
  const fresh = normalizeRunState(RUN_INITIAL_STATE);
  assert.ok(fresh.rulesMark >= 26);
  assert.ok(createRunSummary(fresh)[RULES_MARK_KEY] >= 26);
  assert.equal(createRunSummary(normalizeRunState({ ...RUN_INITIAL_STATE, rulesMark: 21 }))[RULES_MARK_KEY], 21, "a season begun at 21 keeps its rows at 21");
  // The recheck plays a row of 26 on the same table rules as one of 24 (the mark before it on main).
  assert.equal(isMarkTwentyOneOn(getRowRules("case40", {}, 26)), true);
  assert.deepEqual([...getRowRules("case40", {}, 26)].sort(), [...getRowRules("case40", {}, 24)].sort());
});

test("13-a: a case of 7막·8막 (사건 37 to the finale) weighs x1.5 on the mean, in a season whose rows say 26 or none", () => {
  assert.equal(LATE_ACT_START, "case37");
  assert.equal(getCaseWeight("case36", true), 1);
  assert.equal(getCaseWeight("case37", true), 1.5);
  assert.equal(getCaseWeight("final", true), 1.5);
  assert.equal(getCaseWeight("prologue01", true), 1);
  assert.equal(getCaseWeight("case40", false), 1);
  assert.equal(getCaseWeight("side-x", true), 1, "a case off the sequence weighs as before");
  assert.equal(readSeasonMark([{ gauntlet: { tableRules: 26 } }, { gauntlet: { tableRules: 21 } }, {}]), 21, "the lowest mark the rows carry");
  assert.equal(readSeasonMark([{}, { rank: "B" }]), null);
  for (const mark of [21, 25, 25.9]) assert.equal(marksLateActs(mark), false, `mark ${mark}`);
  for (const mark of [26, 27, null, undefined]) assert.equal(marksLateActs(mark), true, `mark ${mark}`);
  assert.equal(seasonWeighsLateActs([{ gauntlet: { tableRules: 26 } }, { gauntlet: { tableRules: 21 } }]), false, "a season with a row of 21 is ruled as 21 was");
});

test("13-a: the season's mean standing counts the last fourteen cases x1.5 at 26, as an equal share before it", () => {
  const cases = CASE_SEQUENCE.length;
  const late = cases - CASE_SEQUENCE.indexOf(LATE_ACT_START);
  assert.equal(late, 14);
  const plain = (40 * (cases - late) + 100 * late) / cases;
  const weighed = (40 * (cases - late) + 100 * late * 1.5) / (cases - late + late * 1.5);
  assert.equal(getSeasonStrain(season(40, 100, 21)).seasonResources.trust, Math.round(plain));
  assert.equal(getSeasonStrain(season(40, 100, 26)).seasonResources.trust, Math.round(weighed));
  assert.equal(getSeasonStrain(season(40, 100)).seasonResources.trust, Math.round(weighed), "rows that say no mark are this page's");
  assert.ok(Math.round(weighed) > Math.round(plain));
  // Before 7막 the weight changes nothing: the mean at 사건 36 is the plain mean.
  const upTo36 = Object.fromEntries(Object.entries(season(40, 100, 26)).slice(0, CASE_SEQUENCE.indexOf("case36") + 1));
  assert.equal(getSeasonStrain(upTo36).seasonResources.trust, 40);
  // The collapse gate's harm stays a plain count of cases.
  const harmed = season(40, 100, 26);
  for (const caseId of CASE_SEQUENCE.slice(-3)) harmed[caseId] = { ...harmed[caseId], finalHumanCost: 100 };
  assert.equal(getSeasonStrain(harmed).seasonHumanCost, 300);
  assert.equal(getSeasonStrain(harmed).casesPlayed, cases);
});

test("13-a: a late turn moves the ending at 26 and not at 21", () => {
  // Trust low through 6막, then a people-first 7막·8막: the weight tips the mean over FIELD PACT's gap (15) at 26 only.
  const at = CASE_SEQUENCE.indexOf(LATE_ACT_START);
  const build = (mark) => Object.fromEntries(CASE_SEQUENCE.map((caseId, index) => [caseId, {
    caseId,
    finalResources: { time: 60, capital: 60, trust: index >= at ? 95 : 60, legitimacy: index >= at ? 40 : 60, humanCost: 0, fatigue: 10 },
    gauntlet: { logicStreak: 0, [RULES_MARK_KEY]: mark },
  }]));
  const rule = (mark) => {
    const strain = getSeasonStrain(build(mark));
    return { gap: strain.seasonResources.trust - strain.seasonResources.legitimacy, ending: getEndingVariant({ resources: resources(60), log: [], ...strain }).id };
  };
  const before = rule(21);
  const after = rule(26);
  assert.ok(after.gap > before.gap, JSON.stringify({ before, after }));
  assert.deepEqual([before.ending, after.ending], ["quiet-cover", "field-pact"]);
});
