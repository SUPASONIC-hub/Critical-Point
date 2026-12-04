// 15-a (RULES_MARK 30): a third door to SYSTEM COLLAPSE, the BUST rate alone (the user's Q15-1 (1) of 2026-12-03). The page's ruling, as 13's collapse gate.
process.env.RULES_NEXT = "1";
const assert = (await import("node:assert/strict")).default;
const { test } = await import("node:test");
const { marksOnByDefault } = await import("../../src/gauntlet/rulesSwitch.js");
const engine = await import("../../src/gauntlet/gauntletEngine.js");
const { RECKLESS_BUST_RATE_THIRTY, RECKLESS_BUST_RATE_WEEK, RULES_THIRTY_MARK, runPlaysThirty, thirtyByDefault, wantsMarkThirty } = await import("../../src/gauntlet/nextTableRules.js");
const { ENDING_GATES } = await import("../../src/gameConstants.js");
const { readCollapseGate, readCollapseTally, getSeasonStanding, recklessGateFor } = await import("../../src/seasonStanding.js");
const { getEndingVariant, getSeasonStrain } = await import("../../src/gameLogic.js");
const { getFailureCause, getFailureObjectives } = await import("../../src/runtimeSystems.js");
const { getFailureRecovery } = await import("../../src/featurePack.js");
const { CASE_SEQUENCE } = await import("../../src/gameCases.js");
const { getRowRules } = await import("../../src/rankingRecheck.js");

const CASES = CASE_SEQUENCE.length;
const RATE = RECKLESS_BUST_RATE_THIRTY;
const season = ({ busts, windows = 400, harm = 0 }) =>
  getEndingVariant({
    resources: { trust: 60, legitimacy: 60, capital: 60, humanCost: 0 },
    discoveredClues: [],
    log: [{ nodeId: "f_aftershock", choiceId: "f_after_control" }],
    casesPlayed: CASES,
    seasonHumanCost: harm * CASES,
    seasonWindows: windows,
    seasonBusts: busts,
    sustainedPressure: 40,
    seasonReframeRoutes: 0,
  });

test("RULES_MARK 30: on by default, off in a script with RULES_MARK30=0, riding on the marks before, and a new season stamped 30", () => {
  assert.equal(RULES_THIRTY_MARK, 30);
  assert.ok(engine.RULES_MARK >= 30);
  const fresh = engine.normalizeRunState(engine.RUN_INITIAL_STATE);
  const old = engine.normalizeRunState({ ...engine.RUN_INITIAL_STATE, rulesMark: 29 });
  assert.ok(fresh.rulesMark >= 30);
  assert.equal(runPlaysThirty(fresh), true);
  assert.equal(runPlaysThirty(old), false);
  assert.equal(engine.createRunSummary(fresh)[engine.RULES_MARK_KEY], engine.RULES_MARK);
  assert.equal(engine.createRunSummary(old)[engine.RULES_MARK_KEY], 29);
  assert.equal(engine.isRankedRulesMark(30), true);
  assert.equal(wantsMarkThirty({}), true);
  assert.equal(wantsMarkThirty({ process: { env: { RULES_MARK30: "0" } } }), false);
  assert.equal(thirtyByDefault(), true);
  assert.equal(marksOnByDefault(30), thirtyByDefault());
  assert.equal(marksOnByDefault(30, { process: { env: { RULES_MARK29: "0" } } }), false, "30 rides on the marks before");
  // The gate the start screen reads (gameConstants.js) is nextTableRules.js's number.
  assert.equal(ENDING_GATES.collapseRecklessRate, RATE);
  assert.ok(RATE > ENDING_GATES.collapseBustRate, "over the overreach door's fifth, which still asks for harm");
  // No table rule moves: a row of 30 is rechecked with 29's table rules.
  assert.deepEqual([...getRowRules("case44", {}, 30)].sort(), [...getRowRules("case44", {}, 29)].sort());
});

test("15-a: the BUST rate alone collapses a season at the gate, whatever its harm; harm and overreach come first", () => {
  const at = Math.ceil(RATE * 400);
  assert.equal(readCollapseGate({ casesPlayed: CASES, seasonBusts: at, seasonWindows: 400 }).cause, "reckless");
  assert.equal(readCollapseGate({ casesPlayed: CASES, seasonBusts: at - 1, seasonWindows: 400 }).cause, null);
  assert.equal(readCollapseGate({ casesPlayed: CASES, seasonBusts: 0, seasonWindows: 0 }).cause, null, "no board, no rate");
  const ending = season({ busts: at });
  assert.equal(ending.id, "collapse");
  assert.equal(ending.cause.id, "reckless");
  assert.notEqual(season({ busts: at - 1 }).id, "collapse");
  // The doors before it keep their order: 10 a case with a fifth busted is overreach, 13 a case is harm.
  assert.equal(season({ busts: at, harm: 10 }).cause.id, "overreach");
  assert.equal(season({ busts: at, harm: 13 }).cause.id, "harm");
});

test("15-a: the standing reads the third door, so the line says 'over' exactly when the ruling collapses", () => {
  const summary = (busts, cashes) => ({ pushRecord: { busts, cashes }, humanCostDelta: 0 });
  const over = getSeasonStanding({ caseResults: { prologue01: summary(40, 60) } });
  assert.equal(over.cause, "reckless");
  assert.equal(over.level, "over");
  assert.equal(over.reckless.level, "over");
  assert.equal(over.reckless.gate, RATE);
  const near = getSeasonStanding({ caseResults: { prologue01: summary(Math.ceil(RATE * 0.85 * 100), 100 - Math.ceil(RATE * 0.85 * 100)) } });
  assert.equal(near.reckless.level, "near");
  assert.equal(near.cause, null);
  const clear = getSeasonStanding({ caseResults: { prologue01: summary(5, 95) } });
  assert.equal(clear.reckless.level, "clear");
  assert.equal(clear.level, "clear");
});

test("15-a: the report names the door and the way back, in the gate's own number", () => {
  const ending = season({ busts: Math.ceil(RATE * 400) });
  const cause = getFailureCause(ending);
  assert.equal(cause.id, "reckless");
  assert.match(cause.text, new RegExp(`${Math.round((Math.ceil(RATE * 400) / 400) * 100)}%`));
  const recovery = getFailureRecovery(ending);
  assert.equal(recovery.key, "reckless");
  assert.match(recovery.text, new RegExp(`${Math.round(RATE * 100)}%`));
  const objectives = getFailureObjectives(ending);
  assert.equal(objectives.length, 3);
  assert.match(objectives[2], new RegExp(`${Math.round(RATE * 100)}%`));
});

test("Q16-2c: a season under a rule of the week reads the higher reckless door; an ordinary week keeps 0.40", () => {
  const WEEK = RECKLESS_BUST_RATE_WEEK;
  assert.equal(ENDING_GATES.collapseRecklessWeekRate, WEEK, "the gate the report quotes is nextTableRules.js's number");
  assert.ok(WEEK > RATE && WEEK < 1);
  assert.equal(recklessGateFor(false), RATE);
  assert.equal(recklessGateFor(true), WEEK);
  // The stamp rides on the case rows (createRunSummary's `weekRule`); one stamped row marks the season.
  const row = (busts, cashes, weekRule = null) => ({ pushRecord: { busts, cashes }, humanCostDelta: 0, gauntlet: { weekRule } });
  assert.equal(readCollapseTally([row(1, 1), row(1, 1, "crisis-week")]).seasonWeekRule, "crisis-week", "17-a: the rule's id");
  assert.equal(readCollapseTally([row(1, 1), row(1, 1)]).seasonWeekRule, false);
  assert.equal(readCollapseTally([{ pushRecord: { busts: 1, cashes: 1 } }]).seasonWeekRule, false, "an older row without the summary");
  // Between the two doors: collapse on an ordinary week, standing under a week's rule.
  const between = Math.ceil(((RATE + WEEK) / 2) * 400);
  assert.equal(readCollapseGate({ casesPlayed: CASES, seasonBusts: between, seasonWindows: 400 }).cause, "reckless");
  assert.equal(readCollapseGate({ casesPlayed: CASES, seasonBusts: between, seasonWindows: 400, seasonWeekRule: true }).cause, null);
  const atWeek = Math.ceil(WEEK * 400);
  assert.equal(readCollapseGate({ casesPlayed: CASES, seasonBusts: atWeek, seasonWindows: 400, seasonWeekRule: true }).cause, "reckless");
  assert.equal(readCollapseGate({ casesPlayed: CASES, seasonBusts: atWeek - 1, seasonWindows: 400, seasonWeekRule: true }).cause, null);
  // The strain carries it from the case rows to the ruling, and the ruling names the door it read.
  const caseResults = { prologue01: row(between, 400 - between, "near-wall") };
  const strain = getSeasonStrain(caseResults);
  assert.equal(strain.seasonWeekRule, "near-wall");
  const base = { resources: { trust: 60, legitimacy: 60, capital: 60, humanCost: 0 }, discoveredClues: [], log: [] };
  assert.notEqual(getEndingVariant({ ...base, ...strain }).id, "collapse", "the same busts stand on a week's rule");
  assert.equal(getEndingVariant({ ...base, ...getSeasonStrain({ prologue01: row(between, 400 - between) }) }).id, "collapse", "and collapse on an ordinary week");
  const weekEnding = getEndingVariant({ resources: { trust: 60, legitimacy: 60, capital: 60, humanCost: 0 }, discoveredClues: [], log: [], casesPlayed: CASES, seasonWindows: 400, seasonBusts: atWeek, seasonWeekRule: true, sustainedPressure: 40, seasonReframeRoutes: 0 });
  assert.equal(weekEnding.cause.id, "reckless");
  assert.equal(weekEnding.cause.recklessGate, WEEK);
  assert.equal(season({ busts: Math.ceil(RATE * 400) }).cause.recklessGate, RATE);
  // The report quotes the door the season read, not the ordinary one.
  assert.match(getFailureRecovery(weekEnding).text, new RegExp(`${Math.round(WEEK * 100)}%`));
  assert.match(getFailureObjectives(weekEnding)[2], new RegExp(`${Math.round(WEEK * 100)}%`));
  // The standing line reads the same door, so it says "over" exactly when the ruling collapses.
  const standing = getSeasonStanding({ caseResults });
  assert.equal(standing.reckless.gate, WEEK);
  assert.equal(standing.cause, null);
  assert.equal(getSeasonStanding({ caseResults: { prologue01: row(between, 400 - between) } }).cause, "reckless");
});
