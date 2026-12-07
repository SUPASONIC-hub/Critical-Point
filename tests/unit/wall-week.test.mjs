import assert from "node:assert/strict";
import test from "node:test";
import { ENDING_GATES } from "../../src/gameConstants.js";
import { getEndingVariant, getSeasonStrain } from "../../src/gameLogic.js";
import { getFailureRecovery } from "../../src/featurePack.js";
import { getFailureObjectives } from "../../src/runtimeSystems.js";
import { getSeasonGoals } from "../../src/advancedSystems.js";
import { BASE_SCHEMA, createRunSummary, getTableSchema, normalizeRunState, RUN_INITIAL_STATE } from "../../src/gauntlet/gauntletEngine.js";
import {
  CRISIS_CHIPS, CRISIS_WALL_SHIFT, CRISIS_WALL_SHIFT_FIRST, getCaseRule, getWeekRule, isWallWeekRule, NEAR_WALL_SHIFT, NEAR_WALL_SHIFT_FIRST, playsWallWeek,
  WALL_WEEK_EDITION, WALL_WEEK_FIRST, WALL_WEEK_FROM, WEEK_RULE_CATALOGUE, WEEKLY_RULES, weekEditionAt, weekRuleAt, weekStartMs,
} from "../../src/gauntlet/weeklyRules.js";
import * as standing from "../../src/seasonStanding.js";

// 17-a (Q17-1b (1), 2026-12-04): NEAR WALL and CRISIS WEEK pull the wall in 2, and their seasons read the harm door at 14 --
// for a season that took the rule from 2026-W50 on (its stamp, `weekEdition`). Seasons before it, and 사건 11 and 16, keep 4 and 3 and the door at 13.

const FROM = weekStartMs(WALL_WEEK_FROM);
const DAY = 24 * 60 * 60 * 1000;

test("17-a: the two wall rules, their two editions, and the Monday the second starts on", () => {
  assert.deepEqual([NEAR_WALL_SHIFT, NEAR_WALL_SHIFT_FIRST, CRISIS_WALL_SHIFT, CRISIS_WALL_SHIFT_FIRST], [2, 4, 2, 3]);
  assert.equal(WALL_WEEK_EDITION, 2);
  assert.equal(standing.WALL_WEEK_EDITION, WALL_WEEK_EDITION, "seasonStanding.js reads the stamp without the catalogue");
  // Every rule of the catalogue that moves the wall is one of the two, and the other way round.
  assert.deepEqual(Object.keys(WEEK_RULE_CATALOGUE).filter((id) => WEEK_RULE_CATALOGUE[id].schema?.wallShift).sort(), Object.keys(WALL_WEEK_FIRST).sort());
  assert.deepEqual(WEEK_RULE_CATALOGUE["near-wall"].schema, { wallShift: -2 });
  assert.deepEqual(WEEK_RULE_CATALOGUE["crisis-week"].schema, { wallShift: -2, chipsFactor: CRISIS_CHIPS });
  assert.deepEqual(WALL_WEEK_FIRST, { "near-wall": { wallShift: -4 }, "crisis-week": { wallShift: -3, chipsFactor: CRISIS_CHIPS } });
  assert.equal(isWallWeekRule("near-wall"), true);
  assert.equal(isWallWeekRule("short-clock"), false);
  assert.equal(isWallWeekRule(null), false);
  // 2026-W50's Monday 00:00 KST: 2026-12-06 15:00 UTC. The week in progress when this merged (W49, CRISIS WEEK) is before it.
  assert.equal(new Date(FROM).toISOString(), "2026-12-06T15:00:00.000Z");
  assert.equal(weekEditionAt(FROM - 1, "crisis-week"), null, "2026-W49's last moment");
  assert.equal(weekEditionAt(FROM, "crisis-week"), 2);
  assert.equal(weekEditionAt(FROM, "near-wall"), 2);
  // 18-a: another rule has no second edition; from 2026-W51 on every rule of the week is stamped with the third (week-sign.test.mjs).
  assert.equal(weekEditionAt(FROM + 7 * DAY - 1, "short-clock"), null, "2026-W50's SHORT CLOCK seasons carry no stamp");
  assert.equal(weekEditionAt(FROM + 7 * DAY - 1, "near-wall"), 2, "the second edition to 2026-W50's last moment");
  assert.equal(weekEditionAt(FROM, null), null);
  // No wall week on the calendar starts inside the notice: the next one after W49 is seven days or more past the edition's Monday.
  const ahead = WEEKLY_RULES.filter((entry) => isWallWeekRule(entry.id) && weekStartMs(entry.week) >= FROM);
  assert.equal(ahead[0].week, "2026-W52");
  assert.ok(weekStartMs(ahead[0].week) - FROM >= 7 * DAY);
  assert.ok(ahead.every((entry) => entry.id === "near-wall"), "no CRISIS WEEK is on the calendar after 2026-W49");
});

test("17-a: a season is dealt the wall of the edition it was stamped with; one without the stamp keeps the first", () => {
  const board = (run) => getTableSchema(normalizeRunState(run));
  const wall = (made) => [made.wallMin - BASE_SCHEMA.wallMin, made.wallMax - BASE_SCHEMA.wallMax];
  assert.deepEqual(wall(board({ weekRule: "near-wall", weekEdition: 2 })), [-2, -2]);
  assert.deepEqual(wall(board({ weekRule: "near-wall" })), [-4, -4], "2026-W46's seasons");
  assert.deepEqual(wall(board({ weekRule: "crisis-week", weekEdition: 2 })), [-2, -2]);
  assert.deepEqual(wall(board({ weekRule: "crisis-week" })), [-3, -3], "2026-W49's seasons");
  for (const run of [{ weekRule: "crisis-week", weekEdition: 2 }, { weekRule: "crisis-week" }]) assert.equal(board(run).chipsScale, BASE_SCHEMA.chipsScale * CRISIS_CHIPS, "the chips are the same in both");
  // The second edition's stamp is kept for a wall rule only (18-a: the third for any rule of the week, week-sign.test.mjs), and only as an edition there is.
  assert.equal(normalizeRunState({ weekRule: "near-wall", weekEdition: 2 }).weekEdition, 2);
  assert.equal(Object.hasOwn(normalizeRunState({ weekRule: "near-wall" }), "weekEdition"), false);
  assert.equal(Object.hasOwn(normalizeRunState({ weekRule: "short-clock", weekEdition: 2 }), "weekEdition"), false);
  assert.equal(Object.hasOwn(normalizeRunState({ weekRule: "near-wall", weekEdition: 4 }), "weekEdition"), false);
  assert.equal(Object.hasOwn(normalizeRunState({ weekRule: "near-wall", weekEdition: "2" }), "weekEdition"), false);
  assert.equal(Object.hasOwn(normalizeRunState({ weekEdition: 2 }), "weekEdition"), false);
  assert.equal(Object.hasOwn(RUN_INITIAL_STATE, "weekEdition"), false);
  assert.equal(playsWallWeek({ weekRule: "near-wall", weekEdition: 2 }), true);
  assert.equal(playsWallWeek({ weekRule: "near-wall" }), false);
  assert.equal(playsWallWeek({ weekRule: "short-clock", weekEdition: 2 }), false);
  // It rides on every case row, so the ending and the server's rows can read it.
  assert.equal(createRunSummary(normalizeRunState({ weekRule: "near-wall", weekEdition: 2 })).weekEdition, 2);
  assert.equal(Object.hasOwn(createRunSummary(normalizeRunState({ weekRule: "near-wall" })), "weekEdition"), false);
  assert.equal(Object.hasOwn(createRunSummary(RUN_INITIAL_STATE), "weekEdition"), false);
});

test("17-a: 사건 11 and 16 of an ordinary season keep the first numbers, on the board and in their line", () => {
  const opened = (caseId) => ({ ...RUN_INITIAL_STATE, open: { caseId } });
  const plain = getTableSchema(opened("case10"));
  assert.equal(getTableSchema(opened("case11")).wallMin, plain.wallMin - NEAR_WALL_SHIFT_FIRST);
  assert.equal(getTableSchema(opened("case16")).wallMin, plain.wallMin - CRISIS_WALL_SHIFT_FIRST);
  assert.match(getCaseRule("case11", "near-wall").text, /열기 4만큼/);
  assert.match(getCaseRule("case16", "crisis-week").text, /3/);
  assert.doesNotMatch(getCaseRule("case16", "crisis-week").text, /열기 2/);
});

test("17-a: the rule's words say the numbers of the edition: the week's line by its date, the season's panel by its stamp", () => {
  assert.match(getWeekRule("near-wall").text, /열기 2만큼/);
  assert.match(getWeekRule("near-wall", { first: true }).text, /열기 4만큼/);
  assert.deepEqual(getWeekRule("near-wall", { first: true }).schema, { wallShift: -4 });
  assert.match(getWeekRule("crisis-week").text, /열기 2만큼/);
  assert.match(getWeekRule("crisis-week", { first: true }).text, /열기 3만큼/);
  assert.equal(getWeekRule("short-clock", { first: true }).text, getWeekRule("short-clock").text, "the other rules have one edition");
  // 2026-W49 (CRISIS WEEK, in progress) reads 3 to its last day; 2026-W52 (NEAR WALL) reads 2, and so does its notice the week before.
  assert.match(weekRuleAt(weekStartMs("2026-W49") + 3 * DAY).text, /열기 3만큼/);
  assert.match(weekRuleAt(weekStartMs("2026-W46")).text, /열기 4만큼/);
  assert.match(weekRuleAt(weekStartMs("2026-W52")).text, /열기 2만큼/);
  assert.match(weekRuleAt(weekStartMs("2027-W05") + 6 * DAY).text, /열기 2만큼/);
});

const CASES = 10;
const row = (harm, stamp = {}) => ({ finalHumanCost: harm, finalResources: { humanCost: harm }, pushRecord: { busts: 0, cashes: 8 }, gauntlet: stamp });
const season = (harm, stamp) => Object.fromEntries(Array.from({ length: CASES }, (_, index) => [`case${String(index + 1).padStart(2, "0")}`, row(harm, stamp)]));

test("17-a: the harm door is 14 for a wall week's second edition, 13 for every other season", () => {
  assert.equal(ENDING_GATES.collapseHarmPerCase, 13);
  assert.equal(ENDING_GATES.collapseHarmWallWeek, 14);
  assert.equal(standing.harmGateFor(true), 14);
  assert.equal(standing.harmGateFor(false), 13);
  assert.equal(standing.harmGateFor(), 13);
  const tally = (stamp) => standing.readCollapseTally(Object.values(season(13, stamp)));
  assert.equal(tally({ weekRule: "near-wall", weekEdition: 2 }).seasonWallWeek, true);
  assert.equal(tally({ weekRule: "near-wall", weekEdition: 2 }).seasonWeekRule, "near-wall");
  assert.equal(tally({ weekRule: "crisis-week" }).seasonWallWeek, false, "2026-W49's seasons keep the door at 13");
  assert.equal(tally({ weekRule: "short-clock" }).seasonWallWeek, false);
  assert.equal(tally({}).seasonWallWeek, false);
  const gate = (harm, wallWeek) => standing.readCollapseGate({ seasonHumanCost: harm * CASES, casesPlayed: CASES, seasonWindows: 80, seasonWallWeek: wallWeek });
  assert.equal(gate(13, false).cause, "harm");
  assert.equal(gate(13, true).cause, null, "13 a case stands on a wall week");
  assert.equal(gate(13.9, true).cause, null);
  assert.equal(gate(14, true).cause, "harm");
  assert.deepEqual(gate(14, true).door, { harmGate: 14 });
  assert.equal(gate(14, false).door, null, "an ordinary collapse says no door of its own, as before");
  assert.equal(gate(14, true).harmGate, 14);
  assert.equal(gate(14, false).harmGate, 13);
  // The overreach door is where it was: harm 10 with a fifth of the boards busted.
  assert.equal(standing.readCollapseGate({ seasonHumanCost: 10 * CASES, casesPlayed: CASES, seasonBusts: 20, seasonWindows: 80, seasonWallWeek: true }).cause, "overreach");
});

test("17-a: the ruling, the standing and the report read the door the season read", () => {
  const closing = { trust: 60, legitimacy: 60, capital: 60, humanCost: 0 };
  const rule = (harm, stamp) => getEndingVariant({ resources: closing, discoveredClues: [], log: [], ...getSeasonStrain(season(harm, stamp)) });
  const second = { weekRule: "crisis-week", weekEdition: 2 };
  assert.notEqual(rule(13, second).id, "collapse");
  assert.equal(rule(13, { weekRule: "crisis-week" }).id, "collapse");
  assert.equal(rule(13, {}).id, "collapse");
  const fell = rule(14, second);
  assert.equal(fell.id, "collapse");
  assert.deepEqual(fell.cause, { id: "harm", harmPerCase: 14, bustRate: 0, harmGate: 14 });
  assert.deepEqual(rule(13, {}).cause, { id: "harm", harmPerCase: 13, bustRate: 0 }, "an ordinary season's cause is as it was");
  // The standing line (the report's readout, the act card, the returning seat) reads the same door.
  assert.equal(standing.getSeasonStanding({ caseResults: season(13, second) }).harm.gate, 14);
  assert.equal(standing.getSeasonStanding({ caseResults: season(13, second) }).cause, null);
  assert.equal(standing.getSeasonStanding({ caseResults: season(13, {}) }).harm.gate, 13);
  // The recovery route, the objectives and the season's goal print it.
  assert.match(getFailureRecovery(fell, { humanCost: 14 }).text, /14/);
  assert.doesNotMatch(getFailureRecovery(fell, { humanCost: 14 }).text, /13/);
  assert.match(getFailureRecovery(rule(13, {}), { humanCost: 13 }).text, /13/);
  assert.match(getFailureObjectives(fell)[0], /14/);
  assert.match(getFailureObjectives(rule(13, {}))[0], /13/);
  assert.match(getSeasonGoals(14)[0].text, /14/);
  assert.match(getSeasonGoals()[0].text, /13/);
});
