import assert from "node:assert/strict";
import { test } from "node:test";

import { CASE_SEQUENCE, seasonCasesBase } from "../../src/gameCases.js";
import { ENDING_GATES } from "../../src/gameConstants.js";
import reportLinesCopy from "../../src/copy/reportLines.js";
import edgeCopy from "../../src/copy/edge.js";
import enScreens from "../../src/locales/en/screens/index.js";
import jaScreens from "../../src/locales/ja/screens/index.js";
import { SIGN_ENDING_WEIGHT, SIGN_NAME_ENDING, SIGN_TERMS_ENDING } from "../../src/gauntlet/nextTableRules.js";
import { getSeasonStanding } from "../../src/seasonStanding.js";
import { readSignCount, signCountBlanks } from "../../src/gauntlet/signCount.js";
import { MIRROR_AFTER_CASES, describeMirrorAfter, describeSignCount } from "../../src/seasonNotes.js";
import { createSeasonStandingReadout } from "../../src/viewModels/reportViewModels.js";

// 게임성 17차 17-b·17-c (12-04): the signature count and the mirror's second line. Display only.

const closed = (busts, cashes, gauntlet) => ({ finalHumanCost: 0, pushRecord: { busts, cashes }, ...(gauntlet ? { gauntlet } : {}) });
/** The season closed through `last`: `early` tables a case up to 사건 05, `late` after it. */
function seasonThrough(last, early, late, gauntlet) {
  const until = CASE_SEQUENCE.indexOf("case05");
  return Object.fromEntries(CASE_SEQUENCE.slice(0, CASE_SEQUENCE.indexOf(last) + 1).map((caseId, index) => [caseId, closed(...(index <= until ? early : late), gauntlet)]));
}
const blanks = (line) => line.match(/\{\w+\}/g).sort();
const filled = (line, values) => Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), line);
const after = (caseId, caseResults, route = "harm") => describeMirrorAfter({ caseId, caseResults, standing: getSeasonStanding({ caseResults }), route });

test("17-c: the reports of 사건 07·12·18 read 사건 05's BUST rate beside the rate now and the season's own door", () => {
  assert.deepEqual(MIRROR_AFTER_CASES, ["case07", "case12", "case18"]);
  const gate = Math.round(ENDING_GATES.collapseRecklessRate * 100);
  for (const caseId of MIRROR_AFTER_CASES) {
    // Up to 사건 05: 3 BUSTs in 10 a case (30%); after it: 1 in 10.
    const caseResults = seasonThrough(caseId, [3, 7], [1, 9]);
    const standing = getSeasonStanding({ caseResults });
    const rate = Math.floor((standing.overreach.busts * 100) / standing.overreach.windows);
    assert.ok(rate < 30 && rate > 10, "the season's rate now, not 사건 05's");
    assert.deepEqual(after(caseId, caseResults), {
      id: "first-hour-mirror",
      title: reportLinesCopy.standing.mirrorTitle,
      text: filled(reportLinesCopy.standing.mirrorAfter, { code: "05", then: 30, rate, gate }),
    });
  }
});

test("17-c: no line on another case, with no table by 사건 05, before the third door, or under a standing line that prints the same rate", () => {
  const caseResults = seasonThrough("case07", [3, 7], [1, 9]);
  for (const caseId of ["case05", "case06", "case08", "case19", "final", "", undefined]) assert.equal(after(caseId, caseResults), null, String(caseId));
  assert.equal(after("case07", caseResults, "reckless"), null, "the standing line already prints BUST % / door %");
  assert.ok(after("case07", caseResults, "overreach"), "the 10-a-case door prints another gate");
  assert.equal(after("case07", seasonThrough("case07", [0, 0], [1, 9])), null, "no table played by 사건 05");
  assert.equal(after("case07", {}), null, "no table played");
  assert.equal(describeMirrorAfter({ caseId: "case07", caseResults, standing: { overreach: { windows: 10, busts: 1 }, reckless: { gate: null } } }), null, "no third door");
  assert.equal(describeMirrorAfter({ caseId: "case07", caseResults }), null, "no standing");
  assert.equal(describeMirrorAfter(), null);
  // A summary under an id the season does not have is not counted into 사건 05's rate.
  const stray = { ...caseResults, gone: closed(50, 0) };
  assert.match(after("case07", stray).text, /30%/);
});

test("17-c: a season under a week's rule reads its own, higher door; the words carry no number of their own", () => {
  const week = seasonThrough("case12", [3, 7], [1, 9], { weekRule: "crisis-week" });
  const weekGate = Math.round(ENDING_GATES.collapseRecklessWeekRate * 100);
  assert.notEqual(weekGate, Math.round(ENDING_GATES.collapseRecklessRate * 100));
  assert.ok(after("case12", week).text.endsWith(`${weekGate}%`));
  for (const words of [reportLinesCopy, enScreens.reportLines, jaScreens.reportLines]) {
    assert.deepEqual(blanks(words.standing.mirrorAfter), ["{code}", "{gate}", "{rate}", "{then}"]);
    assert.doesNotMatch(words.standing.mirrorAfter, /\d/, "the case, the rates and the door are blanks");
  }
});

test("17-b: the count is the stored 8막 signatures, with the open case as it is signed now", () => {
  const stored = { case44: closed(0, 1, { signed: "name" }), case45: closed(0, 1), case46: closed(0, 1, { signed: "terms" }) };
  assert.deepEqual(readSignCount(), { name: 0, terms: 0 });
  assert.deepEqual(readSignCount(null), { name: 0, terms: 0 });
  assert.deepEqual(readSignCount(stored), { name: 1, terms: 1 });
  assert.deepEqual(readSignCount(stored, {}), { name: 1, terms: 1 }, "a run with no case open");
  assert.deepEqual(readSignCount(stored, { open: { caseId: "case48" } }), { name: 1, terms: 2 }, "not choosing is conditions");
  assert.deepEqual(readSignCount(stored, { open: { caseId: "case48", signed: "terms" } }), { name: 1, terms: 2 });
  assert.deepEqual(readSignCount(stored, { open: { caseId: "case48", signed: "name" } }), { name: 2, terms: 1 });
  assert.deepEqual(readSignCount(stored, { open: { caseId: "case44", signed: "terms" } }), { name: 0, terms: 2 }, "a case played again counts once, as it is signed now");
  assert.deepEqual(signCountBlanks({ name: 1, terms: 2 }), { name: 1, terms: 2, nameNeed: SIGN_NAME_ENDING, termsNeed: SIGN_TERMS_ENDING, k: SIGN_ENDING_WEIGHT });
});

test("17-b: the report of a signed case prints the count; a case the season did not sign has no line", () => {
  const stored = { case44: closed(0, 1, { signed: "name" }), case45: closed(0, 1), case46: closed(0, 1, { signed: "terms" }) };
  assert.deepEqual(describeSignCount({ caseId: "case46", caseResults: stored }), {
    id: "sign-count",
    title: reportLinesCopy.signCount.title,
    text: filled(reportLinesCopy.signCount.text, { name: 1, terms: 1, nameNeed: SIGN_NAME_ENDING, termsNeed: SIGN_TERMS_ENDING, k: SIGN_ENDING_WEIGHT }),
  });
  assert.equal(describeSignCount({ caseId: "case45", caseResults: stored }), null, "an 8막 case with no signature");
  assert.equal(describeSignCount({ caseId: "case48", caseResults: stored }), null, "not closed yet");
  assert.equal(describeSignCount({ caseId: "case44", caseResults: { case44: closed(0, 1, { signed: "toString" }) } }), null);
  assert.equal(describeSignCount({ caseId: "case44", caseResults: null }), null);
  assert.equal(describeSignCount(), null);
  for (const [ko, en, ja] of [[reportLinesCopy.signCount.text, enScreens.reportLines.signCount.text, jaScreens.reportLines.signCount.text], [edgeCopy.sign.tally, enScreens.edge.sign.tally, jaScreens.edge.sign.tally]]) {
    for (const line of [ko, en, ja]) {
      assert.deepEqual(blanks(line), ["{k}", "{name}", "{nameNeed}", "{k}", "{terms}", "{termsNeed}"].sort());
      assert.doesNotMatch(line, /\d/, "the counts and RULES_MARK 33's numbers are blanks");
    }
  }
  assert.ok(enScreens.reportLines.signCount.title && jaScreens.reportLines.signCount.title);
});

test("the report's one line under the standing: 사건 05's mirror, its second line, or the signature count", () => {
  const readout = (caseResults, extra) => createSeasonStandingReadout({ caseResults, cases: seasonCasesBase, ...extra });
  const early = seasonThrough("case05", [3, 7], [1, 9]);
  const first = readout(early, { mirror: true, caseId: "case05" });
  assert.deepEqual(first.note, { id: "first-hour-mirror", ...first.mirror });
  const second = readout(seasonThrough("case07", [3, 7], [1, 9]), { caseId: "case07" });
  assert.equal(second.mirror, null);
  assert.equal(second.note.id, "first-hour-mirror");
  assert.match(second.note.text, /30%/);
  // BUSTs alone at the third door: the standing line prints the rate against it, so the second line is not printed.
  const reckless = readout(seasonThrough("case07", [5, 5], [5, 5]), { caseId: "case07" });
  assert.equal(reckless.route, "reckless");
  assert.equal(reckless.note, null);
  const signed = readout({ case44: closed(0, 1, { signed: "terms" }) }, { caseId: "case44" });
  assert.equal(signed.note.id, "sign-count");
  assert.equal(readout(seasonThrough("case06", [3, 7], [1, 9]), { caseId: "case06" }).note, null);
  assert.equal(readout(early).note, null, "no case named");
});
