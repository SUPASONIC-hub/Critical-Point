import assert from "node:assert/strict";
import test from "node:test";
import {
  BASE_SCHEMA, createRunSummary, createWindow, getOpeningGauge, getStartHeat, getTableSchema, normalizeRunState, normalizeSchema, reduceWindow,
  RULES_MARK, RULES_MARK_KEY, RUN_INITIAL_STATE, serializeRunState, withSeasonMark,
} from "../../src/gauntlet/gauntletEngine.js";
import {
  BEFORE_SEVENTEEN_RULE, isMarkSeventeenOn, RULES_SEVENTEEN_MARK, runPlaysSeventeen, SEVENTEEN_RULE, START_HEAT_DRAW, wantsMarkSeventeen,
  withMarkSeventeen, withMarkSixteen,
} from "../../src/gauntlet/nextTableRules.js";
import { getRowRules, isStoryRow, recheckCaseWindows, rowRules, WINDOW_RECORD_KEY } from "../../src/rankingRecheck.js";
import { openTraced, recordClosedWindow, reduceTraced } from "../../src/gauntlet/windowTrail.js";
import { ALL_RULES, getTableRules, getUnlockCards, getUnlockIntro, getUnlockPanelLines, UNLOCK_LADDER, UNLOCK_LADDER_SEVENTEEN, UNLOCK_LADDER_SIXTEEN, VETERAN_TABLE_CASES } from "../../src/gauntlet/tableUnlocks.js";
import { CASES_BEFORE_AUDIT, CASES_BEFORE_AUDIT_MARK4, describeAuditLedger } from "../../src/gauntlet/auditRisk.js";
import { repairSavedState } from "../../src/state/savedState.js";

const SEVENTEEN = withMarkSeventeen(ALL_RULES, true);
const BEFORE = withMarkSeventeen(ALL_RULES, false);
const OLD_SEASON = { rulesMark: 16 };
const adds = (ladder) => Object.fromEntries(ladder.map((step) => [step.caseId, [...step.adds]]));

test("RULES_MARK 17: on by default, off in a script with RULES_MARK17=0, riding on 16, and a row of 16 or before played without it", () => {
  assert.equal(RULES_SEVENTEEN_MARK, 17);
  assert.ok(RULES_MARK >= 17, "RULES_MARK 18 keeps 17's rules");
  assert.equal(wantsMarkSeventeen({}), true);
  assert.equal(wantsMarkSeventeen({ process: { env: { RULES_MARK17: "0" } } }), false);
  assert.equal(isMarkSeventeenOn(ALL_RULES), true);
  assert.equal(isMarkSeventeenOn(SEVENTEEN), true);
  assert.equal(isMarkSeventeenOn(BEFORE), false);
  assert.equal(BEFORE.has(BEFORE_SEVENTEEN_RULE), true);
  assert.equal(isMarkSeventeenOn(withMarkSixteen(ALL_RULES, false)), false, "a set without 16's rules has none of 17's");
  assert.equal(withMarkSeventeen(withMarkSixteen(ALL_RULES, false), true).has(SEVENTEEN_RULE), false);
  assert.equal(withMarkSeventeen(SEVENTEEN, true), SEVENTEEN);
  // The recheck: a row of 16 (or before) was played without 17, a row of 17 with it.
  for (const mark of [5, 15, 16]) assert.equal(isMarkSeventeenOn(getRowRules("case20", {}, mark)), false, `mark ${mark}`);
  assert.equal(getRowRules("case20", {}, 16).has(BEFORE_SEVENTEEN_RULE), true, "a row of 16 is rechecked as before17");
  assert.equal(isMarkSeventeenOn(getRowRules("case20", {}, 17)), true);
});

/* ------------------------------------------------------------- 9-e */

test("9-e: the ladder of 17 opens the draft alone in 프롤로그 05, the stances in 사건 01, and moves OVERCLOCK, the audit and the links one case on", () => {
  assert.equal(UNLOCK_LADDER, UNLOCK_LADDER_SEVENTEEN, "this page plays 17's ladder for a new season");
  const now = adds(UNLOCK_LADDER_SEVENTEEN);
  const before = adds(UNLOCK_LADDER_SIXTEEN);
  assert.deepEqual([now.prologue05, now.case01, now.case02, now.case03, now.case04, now.case05], [["relics"], ["stance"], ["overclock"], ["audit"], ["cascade", "aftershock"], ["silence"]]);
  assert.deepEqual([before.prologue05, before.case01, before.case02, before.case03, before.case04, before.case05], [["stance", "relics"], ["overclock"], ["audit"], ["cascade"], ["aftershock"], ["silence"]]);
  for (const caseId of ["prologue01", "prologue02", "prologue03", "prologue04"]) assert.deepEqual(now[caseId], before[caseId], `${caseId} as it was`);
  // 사건 05 still completes the table: NEW GAME+'s cases (and the server's scene_bust list) are as they were.
  assert.equal(UNLOCK_LADDER_SEVENTEEN.at(-1).rules, ALL_RULES);
  assert.deepEqual(VETERAN_TABLE_CASES, ["prologue01", "prologue02", "prologue03", "prologue04", "prologue05", "case01", "case02", "case03", "case04"]);
  // The record's audit lists are each ladder's.
  for (const [ladder, list] of [[UNLOCK_LADDER_SEVENTEEN, CASES_BEFORE_AUDIT], [UNLOCK_LADDER_SIXTEEN, CASES_BEFORE_AUDIT_MARK4]]) {
    for (const step of ladder) assert.equal(step.rules.has("audit"), !list.includes(step.caseId), step.caseId);
  }
});

test("9-e: a season begun before 17 keeps its ladder to its end; one begun under it plays 17's, and a run that says nothing plays this page's", () => {
  const fresh = normalizeRunState(RUN_INITIAL_STATE);
  assert.equal(fresh.rulesMark, RULES_MARK, "a new season is stamped with the page's mark (18 since 9-g)");
  assert.equal(runPlaysSeventeen(fresh), true);
  assert.equal(runPlaysSeventeen(OLD_SEASON), false);
  assert.equal(runPlaysSeventeen({}), true, "a run that says nothing is this page's");
  assert.equal(getTableRules("prologue05", fresh).has("stance"), false);
  assert.equal(getTableRules("prologue05", OLD_SEASON).has("stance"), true);
  assert.equal(getTableRules("case02", fresh).has("audit"), false);
  assert.equal(getTableRules("case02", OLD_SEASON).has("audit"), true);
  assert.equal(isMarkSeventeenOn(getTableRules("case20", OLD_SEASON)), false, "and 17's table is off for it too");
  assert.equal(isMarkSeventeenOn(getTableRules("case20", fresh)), true);
  assert.deepEqual(getUnlockIntro("case01", OLD_SEASON), UNLOCK_LADDER_SIXTEEN[5].intro);
  assert.deepEqual(getUnlockIntro("case01", fresh), UNLOCK_LADDER_SEVENTEEN[5].intro);
  // The mark is carried through a window's settle and a save, and stamped on the case's rows.
  assert.equal(serializeRunState(fresh).rulesMark, RULES_MARK);
  assert.equal(createRunSummary(fresh)[RULES_MARK_KEY], RULES_MARK);
  assert.equal(createRunSummary(normalizeRunState(OLD_SEASON))[RULES_MARK_KEY], 16, "an old season's rows say 16, and are rechecked by 16");
});

test("9-e: a save from before 17 is read as a season begun under 16, without a recovery notice", () => {
  const saved = serializeRunState(RUN_INITIAL_STATE);
  delete saved.rulesMark;
  assert.deepEqual(withSeasonMark(saved), { ...saved, rulesMark: 16 });
  assert.equal(withSeasonMark({ ...saved, rulesMark: 17 }).rulesMark, 17);
  assert.equal(withSeasonMark(null), null);
  const save = (dynamics) => ({ saveSchemaVersion: 4, started: true, currentCase: "case01", dynamics });
  const { state, repaired } = repairSavedState(save(saved));
  const current = repairSavedState(save(serializeRunState(RUN_INITIAL_STATE)));
  assert.equal(repaired, current.repaired, "marking the season is no repair: the same answer as a save of 17's");
  assert.equal(state.dynamics.rulesMark, 16);
  assert.equal(current.state.dynamics.rulesMark, RULES_MARK, "a save of this page's mark keeps it");
});

test("9-e (3안): the stances and the relics are cards with a practice hand; every other rule keeps its line in the panel", () => {
  const fresh = normalizeRunState(RUN_INITIAL_STATE);
  assert.deepEqual(getUnlockCards("prologue05", fresh).map((card) => card.rule), ["relics"]);
  assert.deepEqual(getUnlockCards("case01", fresh).map((card) => card.rule), ["stance"]);
  assert.equal(getUnlockCards("case01", fresh)[0].lines.length, 2, "the stance line and what a charge carries");
  assert.deepEqual(getUnlockPanelLines("case01", fresh), [], "the panel has nothing left to say");
  for (const caseId of ["prologue02", "case02", "case03", "case04", "case05"]) {
    assert.equal(getUnlockCards(caseId, fresh), null, caseId);
    assert.deepEqual(getUnlockPanelLines(caseId, fresh), getUnlockIntro(caseId, fresh), caseId);
  }
  // A story run is told the stance's first line only; NEW GAME+ nothing.
  assert.equal(getUnlockCards("case01", { ...fresh, story: true })[0].lines.length, 1);
  assert.equal(getUnlockCards("case01", { ...fresh, veteran: true }), null);
  // An old season's 프롤로그 05 has both cards.
  assert.deepEqual(getUnlockCards("prologue05", OLD_SEASON).map((card) => card.rule), ["stance", "relics"]);
});

/* ------------------------------------------------------------- 9-a */

test("9-a: each window of a season begun under 17 opens on its own start heat, 0 to 16 from its seed, shown before the first push", () => {
  const fresh = normalizeRunState(RUN_INITIAL_STATE);
  const board = getTableSchema(fresh);
  assert.equal(board.startDraw, START_HEAT_DRAW);
  assert.equal(START_HEAT_DRAW, 16);
  assert.equal(fresh.schema.startDraw, undefined, "laid over at the deal, never written into the run's board");
  assert.equal(getTableSchema(normalizeRunState(OLD_SEASON)).startDraw, undefined, "a season begun before 17 draws none");
  assert.equal(getTableSchema({ ...fresh, story: true }).startDraw, undefined, "nor a story case");
  const heats = new Set();
  for (let index = 0; index < 400; index += 1) {
    const seed = `run-a:${index}:p1_start`;
    const window = createWindow({ schema: board, seed });
    assert.ok(window.startHeat >= 0 && window.startHeat <= START_HEAT_DRAW);
    assert.equal(window.gauge, window.startHeat, "on a cold board the gauge is the start heat");
    assert.equal(createWindow({ schema: board, seed }).gauge, window.gauge, "the same seed, the same heat (a reload, a replay)");
    assert.equal(window.wall, createWindow({ schema: BASE_SCHEMA, seed }).wall, "the wall is the seed's as before");
    assert.equal(getOpeningGauge(board, seed), window.gauge);
    heats.add(window.startHeat);
  }
  assert.equal(heats.size, START_HEAT_DRAW + 1, "every heat from 0 to 16 is dealt");
  // On top of the rules' own start (AFTERSHOCK 22), never past the lowest wall less 8.
  const shocked = normalizeSchema({ ...board, startGauge: 22 });
  for (let index = 0; index < 50; index += 1) {
    const window = createWindow({ schema: shocked, seed: `s:${index}` });
    assert.equal(window.gauge, 22 + getStartHeat(shocked, `s:${index}`));
  }
  const tight = normalizeSchema({ ...board, wallMin: 40, wallMax: 60, startGauge: 28 });
  for (let index = 0; index < 50; index += 1) assert.ok(createWindow({ schema: tight, seed: `t:${index}` }).gauge <= 40 - 8);
  // A re-deal (a relic equipped) keeps the seed's heat; a board without the draw has none.
  const window = createWindow({ schema: board, seed: "redeal" });
  assert.equal(reduceWindow(window, { type: "REDEAL", schema: board }).gauge, window.gauge);
  assert.equal(createWindow({ schema: BASE_SCHEMA, seed: "redeal" }).startHeat, 0);
});

test("9-a: the recheck replays a window from its start heat and holds the board's draw to the row's mark", () => {
  const row = (mark, schema) => {
    const seed = `run-r:0:p1_start`;
    let window = reduceTraced(openTraced({ schema, seed }), { type: "SELECT", id: "a" });
    for (let tick = 0; tick < 4; tick += 1) window = reduceTraced(window, { type: "TICK", delta: 0.2 });
    window = reduceTraced(reduceTraced(window, { type: "PUSH" }), { type: "CASH" });
    assert.equal(window.status, "cashed");
    const threshold = { busted: false, cause: "cash", gauge: Math.round(window.gauge), wall: window.wall, pushes: window.pushes, forced: false };
    return { run_id: "run-r", case_id: "prologue01", summary: {}, decision_log: [{ nodeId: "p1_start", choiceId: "c", responseTimeSec: 1, threshold, [WINDOW_RECORD_KEY]: recordClosedWindow(window) }], dynamics: { [RULES_MARK_KEY]: mark, windowIndex: 1 } };
  };
  const drawn = { ...BASE_SCHEMA, startDraw: START_HEAT_DRAW };
  assert.deepEqual(recheckCaseWindows(row(17, drawn)).counts.match, 1, "a row of 17 dealt its start heat replays");
  assert.deepEqual(recheckCaseWindows(row(16, BASE_SCHEMA)).counts.match, 1, "a row of 16 without it replays");
  assert.deepEqual(recheckCaseWindows(row(17, BASE_SCHEMA)).findings[0]?.differs, ["startHeat"], "a row of 17 that left the draw out does not pass");
  assert.deepEqual(recheckCaseWindows(row(16, drawn)).findings[0]?.differs, ["startHeat"], "nor a row of 16 that drew one");
  // 12-02 리뷰 낮음 3: a finale played at the table carries the season's story mark on its summary (one story case
  // earlier in the season); its windows are the table's, drawn and replayed as such. A story case's own are not.
  const finale = (summary, entry, schema) => {
    const made = row(RULES_MARK, schema);
    return { ...made, case_id: "final", summary, decision_log: made.decision_log.map((item) => ({ ...item, ...entry })) };
  };
  assert.equal(isStoryRow(finale({ assistStory: true }, {}, drawn)), false);
  assert.equal(isStoryRow(finale({ assistStory: true }, { assistStory: true }, BASE_SCHEMA)), true);
  assert.equal(isStoryRow({ summary: { assistStory: true }, decision_log: [] }), true, "a row with no decisions is read by its summary");
  assert.deepEqual(recheckCaseWindows(finale({ assistStory: true }, {}, drawn)).counts.match, 1, "the season's mark does not make the finale a story table");
  assert.deepEqual(recheckCaseWindows(finale({ assistStory: true }, { assistStory: true }, BASE_SCHEMA)).counts.match, 1, "a story finale replays without the draw");
  assert.deepEqual(recheckCaseWindows(finale({ assistStory: true }, { assistStory: true }, drawn)).findings[0]?.differs, ["startHeat"], "and one that drew does not pass");
  assert.equal(rowRules(finale({ assistStory: true }, {}, drawn)).has("fracture"), true, "its rules are the table's");
  assert.equal(rowRules(finale({ assistStory: true }, { assistStory: true }, BASE_SCHEMA)).has("fracture"), false);
  // The table record's audit sentence reads each ladder: a 사건 02 of 17 has no audit yet, one of 16 has.
  const log = [{ threshold: { busted: false, gauge: 30, pushes: 1 } }];
  assert.equal(describeAuditLedger(log, { tableRules: 19 }, "case02"), null);
  assert.notEqual(describeAuditLedger(log, { tableRules: 16 }, "case02"), null);
});
