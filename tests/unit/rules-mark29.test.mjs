// Q-S1 (RULES_MARK 29): PROFITABLE SILENCE's 믿음 gate 49, not 45 (the user's (1) of 2026-12-03). The page's ruling, as the gates of 11 and 25.
process.env.RULES_NEXT = "1";
const assert = (await import("node:assert/strict")).default;
const { test } = await import("node:test");
const engine = await import("../../src/gauntlet/gauntletEngine.js");
const { marksOnByDefault } = await import("../../src/gauntlet/rulesSwitch.js");
const { RULES_TWENTY_NINE_MARK, runPlaysTwentyNine, SILENCE_TRUST_TWENTY_NINE, twentyNineByDefault, wantsMarkTwentyNine } = await import("../../src/gauntlet/nextTableRules.js");
const { withSilenceTrustGate } = await import("../../src/seasonStanding.js");
const { ENDING_THRESHOLDS, getEndingVariant } = await import("../../src/gameLogic.js");
const { CASE_SEQUENCE } = await import("../../src/gameCases.js");
const { getRowRules } = await import("../../src/rankingRecheck.js");

const CASES = CASE_SEQUENCE.length;
const season = ({ trust, capital = 95, legitimacy = 50 }) =>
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

test("RULES_MARK 29: on by default, off in a script with RULES_MARK29=0, riding on 27, and a new season stamped 29", () => {
  assert.equal(RULES_TWENTY_NINE_MARK, 29);
  assert.ok(engine.RULES_MARK >= 29);
  assert.equal(wantsMarkTwentyNine({}), true);
  assert.equal(wantsMarkTwentyNine({ process: { env: { RULES_MARK29: "0" } } }), false);
  assert.equal(twentyNineByDefault(), true);
  assert.equal(marksOnByDefault(29), twentyNineByDefault());
  assert.equal(marksOnByDefault(29, { process: { env: { RULES_MARK27: "0" } } }), false, "29 rides on the marks before");
  const fresh = engine.normalizeRunState(engine.RUN_INITIAL_STATE);
  const old = engine.normalizeRunState({ ...engine.RUN_INITIAL_STATE, rulesMark: 27 });
  assert.ok(fresh.rulesMark >= 29);
  assert.equal(runPlaysTwentyNine(fresh), true);
  assert.equal(runPlaysTwentyNine(old), false);
  assert.equal(engine.createRunSummary(fresh)[engine.RULES_MARK_KEY], engine.RULES_MARK);
  assert.equal(engine.createRunSummary(old)[engine.RULES_MARK_KEY], 27);
  assert.equal(engine.isRankedRulesMark(29), true);
  // No table rule moves: a row of 29 is rechecked with 27's table rules.
  assert.deepEqual([...getRowRules("case44", {}, 29)].sort(), [...getRowRules("case44", {}, 27)].sort());
});

test("Q-S1: PROFITABLE SILENCE's 믿음 gate is 49 from 29, 45 before; the other gates stay", () => {
  assert.equal(SILENCE_TRUST_TWENTY_NINE, 49);
  assert.equal(withSilenceTrustGate(45), 49);
  assert.equal(ENDING_THRESHOLDS.silenceTrust, 49);
  assert.equal(ENDING_THRESHOLDS.silenceCapital, 91, "the 돈 gate stays");
  assert.equal(ENDING_THRESHOLDS.reformLegitimacy, 84, "25's gate stays");
  // A rich season with 믿음 48 (and 45) closes as PROFITABLE SILENCE now; at 49 it is over the bar.
  assert.equal(season({ trust: 48 }), "profitable-silence");
  assert.equal(season({ trust: 45 }), "profitable-silence");
  assert.notEqual(season({ trust: 49 }), "profitable-silence");
});
