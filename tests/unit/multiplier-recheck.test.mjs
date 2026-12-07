import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { CASE_SEQUENCE } from "../../src/gameCases.js";
import { getMultiplier, RANKED_RULES_FLOOR, RULES_MARK } from "../../src/gauntlet/gauntletEngine.js";
import { STAGED } from "../../src/gauntlet/tableUnlocks.js";
import { REPLAY_GAUGE_TOLERANCE } from "../../src/gauntlet/windowReplay.js";
import { formatMultiplierReport, lockedMultiplierSpan, MULTIPLIER_EXAMPLES, MULTIPLIER_FINDING, NOT_COMPARABLE, recheckCaseMultipliers, recheckRunMultipliers } from "../../src/multiplierRecheck.js";
import { RECHECK_MARKS, WINDOW_RECORD_KEY } from "../../src/rankingRecheck.js";
import { getSeasonScore } from "../../src/seasonScore.js";
import { readSummary } from "../../scripts/hide-switch-days.mjs";
import { createSeasonBot } from "../../scripts/sim/season-bot.mjs";
import { DB_MARKS, formatReport, hiddenFor, HIDE_MARKS, marksSql, verifyMultipliers, verifyRows } from "../../scripts/verify-ranking-rows.mjs";
import { createWindowRecorder, thresholdOfVerdict } from "./helpers/windowRecorder.mjs";

/**
 * B0 (2026-12-04): the logged pot multiplier beside its replay's, report only.
 * The rows are the checker's own fixture (verify-ranking-rows.test.mjs): a
 * season of the season player, each entry's threshold as useChoiceCommit logs
 * it (`potMultiplier: verdict.multiplier`) with its replay record.
 */
function seasonRows(runId = "run-a", tag = "AB12CD34") {
  const recorder = createWindowRecorder({ digits: 3 });
  const verdicts = [];
  const { caseResults, final } = createSeasonBot({ seed: 11, reduce: recorder.reduce }).playSeason(0, "balanced", false, ({ verdict }) => verdicts.push(verdict));
  const count = final.log.length;
  const windows = recorder.closed.slice(-count);
  const settled = verdicts.slice(-count);
  const decisionLog = final.log.map((entry, index) => ({ ...entry, threshold: { ...entry.threshold, ...thresholdOfVerdict(settled[index]) }, [WINDOW_RECORD_KEY]: windows[index].record }));
  const dynamics = { tableRules: RULES_MARK };
  return [
    { run_id: runId, case_id: "final", summary: caseResults.final, decision_log: decisionLog, resources: final.resources, dynamics },
    { run_id: runId, run_tag: tag, case_id: "season-final", summary: { ...caseResults.final }, decision_log: [], resources: final.resources, dynamics },
  ];
}

/** A whole season, every case a row under its own table, as the page writes it (verify-ranking-rows.test.mjs). */
let dealt = null;
function wholeSeason() {
  if (dealt) return dealt;
  const runId = "run-dealt";
  const recorder = createWindowRecorder({ digits: 3 });
  const verdicts = [];
  const bot = createSeasonBot({ seed: 1000, staged: STAGED, reduce: recorder.reduce, windowSeed: ({ windowIndex, nodeId }) => `${runId}:${windowIndex}:${nodeId}` });
  const season = bot.playSeason(0, "balanced", false, ({ verdict }) => verdicts.push(verdict));
  const total = CASE_SEQUENCE.reduce((sum, caseId) => sum + season.caseLogs[caseId].length, 0);
  let at = recorder.closed.length - total;
  let settled = verdicts.length - total;
  const rows = CASE_SEQUENCE.map((caseId) => ({
    run_id: runId,
    case_id: caseId,
    summary: season.caseResults[caseId],
    decision_log: season.caseLogs[caseId].map((entry) => ({ ...entry, threshold: { ...entry.threshold, ...thresholdOfVerdict(verdicts[settled++]) }, [WINDOW_RECORD_KEY]: recorder.closed[at++].record })),
    resources: null,
    dynamics: season.caseDynamics[caseId],
  }));
  rows.push({ run_id: runId, run_tag: "SEASON1", case_id: "season-final", summary: { ...season.caseResults.final, ...getSeasonScore(season.caseResults) }, decision_log: [], resources: null, dynamics: season.caseDynamics.final });
  dealt = { rows, total };
  return dealt;
}

const HONEST = seasonRows();
const edit = (change, rows = HONEST) => {
  const copy = structuredClone(rows);
  change(copy[0], copy[1]);
  return copy;
};
const windowsOf = (rows) => rows[0].decision_log.filter((entry) => entry.threshold).length;
const none = Object.fromEntries(NOT_COMPARABLE.map((reason) => [reason, 0]));
/** A cashed window of the fixture below ×30: one more on it crosses no harm share (×32, ×64) and no stamp. */
const smallCash = HONEST[0].decision_log.findIndex((entry) => entry.threshold && !entry.threshold.busted && entry.threshold.potMultiplier < 30);
const anyCash = HONEST[0].decision_log.findIndex((entry) => entry.threshold && !entry.threshold.busted);

test("the engine's own multiplier at the replayed heat: a cash within the replay's tolerance, anything else 0", () => {
  assert.deepEqual(lockedMultiplierSpan({ status: "cashed", gauge: 66 }), [getMultiplier(66 - REPLAY_GAUGE_TOLERANCE), getMultiplier(66 + REPLAY_GAUGE_TOLERANCE)]);
  const [low, high] = lockedMultiplierSpan({ status: "cashed", gauge: 66 });
  assert.ok(low <= 64 && 64 <= high, "x64 is heat 66");
  assert.deepEqual(lockedMultiplierSpan({ status: "cashed", gauge: 50 }, 0), [getMultiplier(50), getMultiplier(50)]);
  assert.deepEqual(lockedMultiplierSpan({ status: "bust", gauge: 90 }), [0, 0]);
  assert.deepEqual(lockedMultiplierSpan(null), [0, 0]);
});

test("an honest row agrees on every window", () => {
  assert.ok(smallCash >= 0 && anyCash >= 0, "the fixture has a cash to edit");
  const tally = recheckRunMultipliers(HONEST);
  assert.deepEqual(tally, { compared: windowsOf(HONEST), agree: windowsOf(HONEST), differ: 0, notComparable: none, findings: [] });
});

test("a whole honest season, every case under its own table, differs nowhere", () => {
  const { rows, total } = wholeSeason();
  // Out of season order on purpose: the tally is the same.
  const tally = recheckRunMultipliers([...rows].reverse());
  assert.equal(tally.compared, total);
  assert.equal(tally.agree, total);
  assert.equal(tally.differ, 0);
  assert.deepEqual(tally.notComparable, none);
  assert.ok(rows.some((row) => row.decision_log.some((entry) => entry.threshold.potMultiplier >= 64)), "the season holds a x64 cash, the one RULES_MARK 35 reads");
  assert.ok(rows.some((row) => row.decision_log.some((entry) => entry.threshold.busted && entry.threshold.potMultiplier === 0)), "and a bust, logged as 0");
});

test("an overstated multiplier is found: the window, the logged number and the replay's", () => {
  const forged = edit((row) => {
    row.decision_log[anyCash].threshold.potMultiplier = 199;
  });
  const tally = recheckRunMultipliers(forged);
  assert.equal(tally.compared, windowsOf(HONEST));
  assert.equal(tally.differ, 1);
  assert.equal(tally.agree, windowsOf(HONEST) - 1);
  const [found] = tally.findings;
  assert.deepEqual({ caseId: found.caseId, index: found.index, logged: found.logged }, { caseId: "final", index: anyCash, logged: 199 });
  const honest = HONEST[0].decision_log[anyCash].threshold.potMultiplier;
  assert.ok(found.low <= honest && honest <= found.high && found.high < 199);
  // Understated differs too,
  const under = edit((row) => {
    row.decision_log[anyCash].threshold.potMultiplier = 0;
  });
  assert.deepEqual(recheckRunMultipliers(under).findings.map((finding) => finding.index), [anyCash]);
  // and so does a bust that says it paid: the engine pays a bust 0.
  const season = structuredClone(wholeSeason().rows);
  const row = season.find((item) => item.decision_log.some((entry) => entry.threshold?.busted));
  const bust = row.decision_log.findIndex((entry) => entry.threshold?.busted);
  row.decision_log[bust].threshold.potMultiplier = 64;
  assert.deepEqual(recheckRunMultipliers(season).findings, [{ caseId: row.case_id, index: bust, logged: 64, low: 0, high: 0 }]);
});

test("a row of a mark this engine cannot replay is not comparable, never a difference", () => {
  const forge = (row) => {
    row.decision_log[anyCash].threshold.potMultiplier = 199;
  };
  for (const mark of [RANKED_RULES_FLOOR - 1, RULES_MARK + 1, undefined]) {
    const old = edit((row) => {
      forge(row);
      if (mark === undefined) delete row.dynamics.tableRules;
      else row.dynamics.tableRules = mark;
    });
    assert.deepEqual(recheckRunMultipliers(old), { compared: 0, agree: 0, differ: 0, notComparable: { ...none, "rules-mark": windowsOf(HONEST) }, findings: [] }, `mark ${mark}`);
  }
  // The same forged window under the mark the season was played at is a difference.
  assert.equal(recheckRunMultipliers(edit(forge)).differ, 1);
});

test("a window with no record, a broken record or no logged number is not comparable; a walked-away window is a bust", () => {
  const [a, b, c, d] = HONEST[0].decision_log.map((entry, index) => (entry.threshold ? index : -1)).filter((index) => index >= 0);
  const rows = edit((row) => {
    delete row.decision_log[a][WINDOW_RECORD_KEY];
    row.decision_log[b][WINDOW_RECORD_KEY].v = -1;
    delete row.decision_log[c].threshold.potMultiplier;
    row.decision_log[d].threshold = { ...row.decision_log[d].threshold, cause: "abandon", busted: true, potMultiplier: 0 };
    delete row.decision_log[d][WINDOW_RECORD_KEY];
    row.decision_log.push({ nodeId: "no-window" });
  });
  const tally = recheckCaseMultipliers(rows[0]);
  assert.deepEqual(tally.notComparable, { ...none, "no-record": 1, unreplayable: 1, "no-multiplier": 1 });
  assert.equal(tally.compared, windowsOf(HONEST) - 3);
  assert.equal(tally.differ, 0);
  // Walked away and logged as paid: the engine settles it as a bust.
  rows[0].decision_log[d].threshold.potMultiplier = 64;
  assert.deepEqual(recheckCaseMultipliers(rows[0]).findings, [{ caseId: "final", index: d, logged: 64, low: 0, high: 0 }]);
  rows[0].decision_log[c].threshold.potMultiplier = "64";
  assert.equal(recheckCaseMultipliers(rows[0]).notComparable["no-multiplier"], 1);
  assert.deepEqual(recheckCaseMultipliers(null), { compared: 0, agree: 0, differ: 0, notComparable: none, findings: [] });
  assert.equal(recheckRunMultipliers().compared, 0);
});

test("a difference changes no verdict: the results the marks, the hide switch and the hall of fame read are the same object, value for value", () => {
  const forged = edit((row) => {
    row.decision_log[smallCash].threshold.potMultiplier += 1;
  });
  assert.equal(verifyMultipliers(forged)[0].differ, 1, "B0 sees it");
  const honest = verifyRows(HONEST);
  const results = verifyRows(forged);
  // The whole result: status, marks, triggerMarks, every case's score / windows / drafts, the chain.
  assert.deepEqual(results, honest);
  assert.deepEqual(results[0].marks, []);
  assert.equal(results[0].status, "checked");
  assert.deepEqual(hiddenFor(results[0]), []);
  assert.deepEqual(results[0].cases[0].windows.counts, honest[0].cases[0].windows.counts);
  assert.equal(results[0].cases[0].windows.counts.mismatch, 0);
  assert.equal(marksSql(results), marksSql(honest));
  assert.deepEqual(formatReport(results, { redact: true }), formatReport(honest, { redact: true }));
  // Nothing of B0 is in what verifyRows returns, and reading B0 leaves the rows and the results as they were.
  assert.doesNotMatch(JSON.stringify(results), /multiplier-differs|notComparable/);
  const before = structuredClone(forged);
  verifyMultipliers(forged);
  assert.deepEqual(forged, before);
  assert.deepEqual(verifyRows(forged), results);
  // The name is no mark: not written, not hidden for.
  for (const list of [RECHECK_MARKS, DB_MARKS, HIDE_MARKS]) assert.ok(!list.includes(MULTIPLIER_FINDING));
  assert.deepEqual(hiddenFor({ marks: [MULTIPLIER_FINDING], triggerMarks: [MULTIPLIER_FINDING] }), []);
  // The hide switch's 14-day count reads the summary by its words (hide-switch-days.mjs): B0's lines after it move neither number.
  const report = formatReport(results, { redact: true });
  const withB0 = [...report, ...formatMultiplierReport(verifyMultipliers(forged))].join("\n");
  assert.deepEqual(readSummary(withB0), readSummary(report.join("\n")));
  assert.deepEqual(readSummary(withB0), { hiding: 0, checked: 1 });
  assert.deepEqual(readSummary(formatMultiplierReport(verifyMultipliers(forged)).join("\n")), null);
});

test("the summary: compared, agree, differ, not comparable, and at most five runs by their public tag", () => {
  assert.deepEqual(formatMultiplierReport(verifyMultipliers(HONEST)), [
    `Locked multiplier (B0, report only -- writes no mark, hides nothing): compared ${windowsOf(HONEST)}, agree ${windowsOf(HONEST)}, differ 0, not comparable 0`,
  ]);
  assert.deepEqual(formatMultiplierReport([]), ["Locked multiplier (B0, report only -- writes no mark, hides nothing): compared 0, agree 0, differ 0, not comparable 0"]);
  const run = (runTag, findings, skipped = {}) => ({ runTag, compared: 10, agree: 10 - findings.length, differ: findings.length, notComparable: { ...none, ...skipped }, findings });
  const finding = (caseId, index, logged, low, high) => ({ caseId, index, logged, low, high });
  const lines = formatMultiplierReport([
    run("AB12CD34", [finding("case07", 3, 64, 23.1, 23.3), finding("case07", 5, 64, 2, 2)], { "no-record": 4 }),
    run("OK000001", [], { "rules-mark": 7 }),
    run("손님 <b>이름</b>", [finding("drop table; --", 1, 128, 0, 0)]),
    run(null, [finding("final", 0, 32.5, 31.9, 31.9)]),
  ]);
  assert.deepEqual(lines, [
    "Locked multiplier (B0, report only -- writes no mark, hides nothing): compared 40, agree 36, differ 4, not comparable 11 (rules-mark 7, no-record 4)",
    "  multiplier-differs RUN AB12CD34: 2 windows, first case07 #3 logged x64, replay x23.1~x23.3",
    "  multiplier-differs run 3: 1 windows, first case ? #1 logged x128, replay x0",
    "  multiplier-differs run 4: 1 windows, first final #0 logged x32.5, replay x31.9",
  ]);
  // No run id, no name, no text off a row.
  assert.doesNotMatch(lines.join("\n"), /손님|이름|drop table/);
  const many = Array.from({ length: MULTIPLIER_EXAMPLES + 2 }, (_, index) => run(`TAG${index}`, [finding("final", index, 64, 2, 2)]));
  const capped = formatMultiplierReport(many);
  assert.equal(capped.length, 1 + MULTIPLIER_EXAMPLES + 1);
  assert.equal(capped.at(-1), "  ... and 2 more runs");
  assert.deepEqual(formatMultiplierReport(many, { examples: 0 }).slice(1), [`  ... and ${many.length} more runs`]);
  // verifyMultipliers reads ranked runs only, each by its tag; a run id is never in the lines.
  const forged = edit((row) => {
    row.decision_log[anyCash].threshold.potMultiplier = 199;
  }, seasonRows("secret-run-id", "ZZ99"));
  const runs = verifyMultipliers([...forged, { run_id: "no-ranking-row", case_id: "final", decision_log: [] }, { case_id: "final" }]);
  assert.equal(runs.length, 1);
  assert.equal(runs[0].runTag, "ZZ99");
  const said = formatMultiplierReport(runs).join("\n");
  assert.match(said, /differ 1,/);
  assert.match(said, new RegExp(`^ {2}multiplier-differs RUN ZZ99: 1 windows, first final #${anyCash} logged x199, replay x`, "m"));
  assert.doesNotMatch(said, /secret-run-id/);
  assert.equal(verifyMultipliers(edit((row, ranking) => delete ranking.run_tag))[0].runTag, null);
});

test("the nightly command prints B0's lines after the report, and not in --json", () => {
  const script = fileURLToPath(new URL("../../scripts/verify-ranking-rows.mjs", import.meta.url));
  const dir = mkdtempSync(path.join(tmpdir(), "multiplier-recheck-"));
  const file = path.join(dir, "1.json");
  try {
    const forged = edit((row) => {
      row.decision_log[smallCash].threshold.potMultiplier += 1;
    }, seasonRows("secret-run-id", "ZZ99"));
    writeFileSync(file, JSON.stringify(forged));
    const run = (...args) => execFileSync(process.execPath, [script, file, ...args], { encoding: "utf8" }).trim();
    const lines = run("--redact").split("\n");
    const hide = lines.findIndex((line) => /would hide 0 of 1 checked runs\.$/.test(line));
    assert.ok(hide > 0);
    assert.match(lines[hide - 1] + lines.slice(0, hide).join("\n"), /no marks/);
    assert.match(lines[hide + 1], /^Locked multiplier \(B0, report only -- writes no mark, hides nothing\): compared \d+, agree \d+, differ 1, not comparable 0$/);
    assert.match(lines[hide + 2], /^ {2}multiplier-differs RUN ZZ99: 1 windows, first final #\d+ logged x[\d.]+, replay x[\d.~x]+$/);
    assert.equal(lines.length, hide + 3);
    assert.doesNotMatch(lines.join("\n"), /secret-run-id/);
    assert.doesNotMatch(run("--json"), /Locked multiplier|multiplier-differs/);
    writeFileSync(file, "[]");
    assert.equal(run(), "No ranked run among the rows (none has a season-final row).");
  } finally {
    unlinkSync(file);
    rmdirSync(dir);
  }
});
