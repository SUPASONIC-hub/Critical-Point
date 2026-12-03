// 13-f (RULES_MARK 32, a provisional number): PROFITABLE SILENCE's 돈 gate 90, not 91 (the user's Q13d-1 (1) of 2026-12-03). The page's ruling, as the gates of 11 and 25.
process.env.RULES_NEXT = "1";
const assert = (await import("node:assert/strict")).default;
const { test } = await import("node:test");
const engine = await import("../../src/gauntlet/gauntletEngine.js");
const { marksOnByDefault } = await import("../../src/gauntlet/rulesSwitch.js");
const { RULES_THIRTY_TWO_MARK, runPlaysThirtyTwo, SILENCE_CAPITAL_THIRTY_TWO, thirtyTwoByDefault, wantsMarkThirtyTwo } = await import("../../src/gauntlet/nextTableRules.js");
const { withSilenceGate } = await import("../../src/seasonStanding.js");
const { ENDING_THRESHOLDS, getEndingVariant } = await import("../../src/gameLogic.js");
const { CASE_SEQUENCE } = await import("../../src/gameCases.js");
const { getRowRules } = await import("../../src/rankingRecheck.js");

const CASES = CASE_SEQUENCE.length;
const season = ({ capital, trust = 30, legitimacy = 50 }) =>
  getEndingVariant({
    resources: { trust, legitimacy, capital, humanCost: 0 },
    discoveredClues: [],
    log: [],
    casesPlayed: CASES,
    seasonWindows: 100,
    seasonBusts: 0,
    sustainedPressure: 40,
    seasonReframeRoutes: 0,
  }).id;

test("RULES_MARK 32: on by default, off in a script with RULES_MARK32=0, riding on 25, and a new season stamped 32", () => {
  assert.equal(RULES_THIRTY_TWO_MARK, 32);
  assert.equal(engine.RULES_MARK, 32);
  assert.equal(wantsMarkThirtyTwo({}), true);
  assert.equal(wantsMarkThirtyTwo({ process: { env: { RULES_MARK32: "0" } } }), false);
  assert.equal(thirtyTwoByDefault(), true);
  assert.equal(marksOnByDefault(32), thirtyTwoByDefault());
  assert.equal(marksOnByDefault(32, { process: { env: { RULES_MARK25: "0" } } }), false, "32 rides on the marks before");
  const fresh = engine.normalizeRunState(engine.RUN_INITIAL_STATE);
  const old = engine.normalizeRunState({ ...engine.RUN_INITIAL_STATE, rulesMark: 25 });
  assert.equal(fresh.rulesMark, 32);
  assert.equal(runPlaysThirtyTwo(fresh), true);
  assert.equal(runPlaysThirtyTwo(old), false);
  assert.equal(engine.createRunSummary(fresh)[engine.RULES_MARK_KEY], 32);
  assert.equal(engine.createRunSummary(old)[engine.RULES_MARK_KEY], 25);
  assert.equal(engine.isRankedRulesMark(32), true);
  // No table rule moves: a row of 32 is rechecked with 24's table rules.
  assert.deepEqual([...getRowRules("case44", {}, 32)].sort(), [...getRowRules("case44", {}, 24)].sort());
});

test("13-f: PROFITABLE SILENCE's 돈 gate is 90 from 32, 91 before; the other gates stay", () => {
  assert.equal(SILENCE_CAPITAL_THIRTY_TWO, 90);
  assert.equal(withSilenceGate(91), 90);
  assert.equal(ENDING_THRESHOLDS.silenceCapital, 90);
  assert.equal(ENDING_THRESHOLDS.reformLegitimacy, 84, "25's gate stays");
  assert.equal(ENDING_THRESHOLDS.oversightLegitimacy, 82);
  // A quiet season with 돈 90 and 믿음 under 45 closes as PROFITABLE SILENCE now; at 89 it is still under the bar.
  assert.equal(season({ capital: 90 }), "profitable-silence");
  assert.equal(season({ capital: 91 }), "profitable-silence");
  assert.notEqual(season({ capital: 89 }), "profitable-silence");
});
