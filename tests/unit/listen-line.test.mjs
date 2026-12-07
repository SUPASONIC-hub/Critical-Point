import assert from "node:assert/strict";
import { test } from "node:test";

import { CASE_SEQUENCE } from "../../src/gameCases.js";
import { ENDING_GATES } from "../../src/gameConstants.js";
import reportLinesCopy from "../../src/copy/reportLines.js";
import enScreens from "../../src/locales/en/screens/index.js";
import jaScreens from "../../src/locales/ja/screens/index.js";
import { getSeasonStanding, SEASON_STANDING_NEAR } from "../../src/seasonStanding.js";
import { LISTENING_BUST_SHARE } from "../../src/viewModels/reportViewModels.js";
import { LISTEN_LINE_CASE, describeListenLine } from "../../src/gauntlet/listenLine.js";

// Q-나 (12-04): 사건 06's first board, once, for a season whose BUST rate stood near the third door. Display only.

const closed = (busts, cashes, gauntlet) => ({ finalHumanCost: 0, pushRecord: { busts, cashes }, ...(gauntlet ? { gauntlet } : {}) });
/** The season closed through `last`, every case with `busts` BUSTs and `cashes` cashes. */
const seasonThrough = (last, busts, cashes, gauntlet) => Object.fromEntries(CASE_SEQUENCE.slice(0, CASE_SEQUENCE.indexOf(last) + 1).map((caseId) => [caseId, closed(busts, cashes, gauntlet)]));
/** 사건 06 open on its first board (`at` windows into the season), or on a later one. */
const firstBoard = (more = {}) => ({ windowIndex: 60, open: { caseId: "case06", windowIndex: 60 }, ...more });
const filled = (line, values) => Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), line);
const blanks = (line) => [...new Set(line.match(/\{\w+\}/g))].sort();
const line = (caseResults, run = firstBoard(), caseId = "case06") => describeListenLine({ caseId, run, caseResults });

test("Q-나: a season near the third door at 사건 05 reads its rate, the door and the listening hand on 사건 06's first board", () => {
  assert.equal(LISTEN_LINE_CASE, CASE_SEQUENCE[CASE_SEQUENCE.indexOf("case05") + 1], "the case after the mirror's");
  const gate = Math.round(ENDING_GATES.collapseRecklessRate * 100);
  const heard = Math.round(LISTENING_BUST_SHARE * 100);
  // 35 BUSTs in 100 a case: past 0.8 of the door at 40, under the door.
  const caseResults = seasonThrough("case05", 35, 65);
  assert.equal(getSeasonStanding({ caseResults }).reckless.level, "near");
  assert.deepEqual(line(caseResults), {
    text: filled(reportLinesCopy.standing.listen, { rate: 35, gate, heard }),
    spoken: filled(reportLinesCopy.standing.listenSpoken, { code: "05", rate: 35, gate, heard }),
  });
  // Over the door reads it too; the rate is floored as the mirror's is.
  assert.match(line(seasonThrough("case05", 2, 1)).text, /66%/);
  // Exactly at the share of the door (`SEASON_STANDING_NEAR`), and just under it.
  const at = Math.round(ENDING_GATES.collapseRecklessRate * SEASON_STANDING_NEAR * 100);
  assert.ok(line(seasonThrough("case05", at, 100 - at)), "at the share");
  assert.equal(line(seasonThrough("case05", at - 1, 101 - at)), null, "under the share");
});

test("Q-나: no line off 사건 06's first board, in story mode, on a practice table, or once the season holds 사건 06", () => {
  const caseResults = seasonThrough("case05", 35, 65);
  assert.ok(line(caseResults));
  assert.equal(line(caseResults, firstBoard({ windowIndex: 61 })), null, "the second board");
  assert.equal(line(caseResults, firstBoard({ story: true })), null, "story mode");
  assert.equal(line(caseResults, firstBoard({ practice: { caseId: "case06" } })), null, "a practice table");
  assert.equal(line(caseResults, { windowIndex: 60 }), null, "no case open");
  assert.equal(line(caseResults, null), null, "no run");
  for (const caseId of ["case05", "case07", "prologue01", "final", "", undefined]) assert.equal(describeListenLine({ caseId, run: firstBoard(), caseResults }), null, String(caseId));
  assert.equal(line(seasonThrough("case06", 35, 65)), null, "사건 06 played again");
  assert.equal(line(seasonThrough("case04", 35, 65)), null, "사건 05 not closed: no mirror was read");
  assert.equal(line(seasonThrough("case05", 0, 0)), null, "no table played");
  assert.equal(line(seasonThrough("case05", 5, 95)), null, "a hand that listens already");
  assert.equal(line({}), null);
  assert.equal(line(null), null);
  assert.equal(describeListenLine(), null);
});

test("Q-나: a season under a week's rule reads its own, higher door", () => {
  const week = Math.round(ENDING_GATES.collapseRecklessWeekRate * 100);
  const plain = Math.round(ENDING_GATES.collapseRecklessRate * 100);
  assert.ok(week > plain, "the week's door is the higher one");
  // 35% is near the plain door and clear of the week's.
  assert.equal(line(seasonThrough("case05", 35, 65, { weekRule: "crisis-week" })), null);
  const near = Math.round(week * SEASON_STANDING_NEAR) + 1;
  const read = line(seasonThrough("case05", near, 100 - near, { weekRule: "crisis-week" }));
  assert.ok(read.text.includes(`${week}%`) && !read.text.includes(`${plain}%`), read.text);
});

test("Q-나: the words carry no number of their own, and three languages fill the same blanks", () => {
  for (const key of ["listen", "listenSpoken"]) {
    const ko = reportLinesCopy.standing[key];
    for (const [language, text] of [["ko", ko], ["en", enScreens.reportLines.standing[key]], ["ja", jaScreens.reportLines.standing[key]]]) {
      assert.equal(typeof text, "string", `${language} ${key}`);
      assert.doesNotMatch(text, /\d/, `${language} ${key}: every number is a blank`);
      assert.deepEqual(blanks(text), blanks(ko), `${language} ${key}`);
    }
  }
  assert.deepEqual(blanks(reportLinesCopy.standing.listen), ["{gate}", "{heard}", "{rate}"]);
  assert.deepEqual(blanks(reportLinesCopy.standing.listenSpoken), ["{code}", "{gate}", "{heard}", "{rate}"]);
});
