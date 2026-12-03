// 13-d (RULES_MARK 25): EVIDENCE REFORM's 공정함 gate 84, not 86 (the user's Q13-4 (1) of 2026-12-03). The page's ruling, as the gates of 11.
process.env.RULES_NEXT = "1";
const assert = (await import("node:assert/strict")).default;
const { test } = await import("node:test");
const engine = await import("../../src/gauntlet/gauntletEngine.js");
const { marksOnByDefault } = await import("../../src/gauntlet/rulesSwitch.js");
const { REFORM_LEGITIMACY_TWENTY_FIVE, RULES_TWENTY_FIVE_MARK, runPlaysTwentyFive, twentyFiveByDefault, wantsMarkTwentyFive } = await import("../../src/gauntlet/nextTableRules.js");
const { withReformGate } = await import("../../src/seasonStanding.js");
const { ENDING_THRESHOLDS, getEndingVariant } = await import("../../src/gameLogic.js");
const { CASE_SEQUENCE } = await import("../../src/gameCases.js");
const { getRowRules } = await import("../../src/rankingRecheck.js");

const CASES = CASE_SEQUENCE.length;
const season = ({ legitimacy, trust = 60, answer = "control" }) =>
  getEndingVariant({
    resources: { trust, legitimacy, capital: 50, humanCost: 0 },
    discoveredClues: Array.from({ length: CASES }, (_, index) => `clue-${index}`),
    log: [{ nodeId: "f_aftershock", choiceId: `f_after_${answer}` }],
    casesPlayed: CASES,
    seasonWindows: 100,
    seasonBusts: 0,
    sustainedPressure: 40,
    seasonReframeRoutes: 0,
  }).id;

test("RULES_MARK 25: on by default, off in a script with RULES_MARK25=0, riding on 24, and a new season stamped 25 or later", () => {
  assert.equal(RULES_TWENTY_FIVE_MARK, 25);
  assert.ok(engine.RULES_MARK >= 25, "a later mark stamps over it (14-b: 28)");
  assert.equal(wantsMarkTwentyFive({}), true);
  assert.equal(wantsMarkTwentyFive({ process: { env: { RULES_MARK25: "0" } } }), false);
  assert.equal(twentyFiveByDefault(), true);
  assert.equal(marksOnByDefault(25), twentyFiveByDefault());
  assert.equal(marksOnByDefault(25, { process: { env: { RULES_MARK24: "0" } } }), false, "25 rides on the marks before");
  const fresh = engine.normalizeRunState(engine.RUN_INITIAL_STATE);
  const old = engine.normalizeRunState({ ...engine.RUN_INITIAL_STATE, rulesMark: 24 });
  assert.equal(fresh.rulesMark, engine.RULES_MARK);
  assert.equal(runPlaysTwentyFive(fresh), true);
  assert.equal(runPlaysTwentyFive(old), false);
  assert.equal(engine.createRunSummary(fresh)[engine.RULES_MARK_KEY], engine.RULES_MARK);
  assert.equal(engine.createRunSummary(old)[engine.RULES_MARK_KEY], 24);
  // No table rule moves: a row of 25 is rechecked with 24's table rules.
  assert.deepEqual([...getRowRules("case44", {}, 25)].sort(), [...getRowRules("case44", {}, 24)].sort());
});

test("13-d: EVIDENCE REFORM's 공정함 gate is 84 from 25, 86 before; the finale line reads the same gate", () => {
  assert.equal(REFORM_LEGITIMACY_TWENTY_FIVE, 84);
  assert.equal(withReformGate(86), 84);
  assert.equal(ENDING_THRESHOLDS.reformLegitimacy, 84);
  assert.ok(ENDING_THRESHOLDS.reformLegitimacy > ENDING_THRESHOLDS.oversightLegitimacy, "still over OPEN OVERSIGHT's 82");
  // 개혁 at 84 (and 85) reaches EVIDENCE REFORM now; at 83 it is still under the bar.
  assert.equal(season({ legitimacy: 84 }), "evidence-reform");
  assert.equal(season({ legitimacy: 85 }), "evidence-reform");
  assert.notEqual(season({ legitimacy: 83 }), "evidence-reform");
  // 폭로 with OPEN OVERSIGHT's trust under its bar reads EVIDENCE REFORM after COLD JUSTICE, at the same 84.
  assert.equal(season({ legitimacy: 84, answer: "witness" }), "evidence-reform");
});
