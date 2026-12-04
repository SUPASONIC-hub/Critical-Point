import assert from "node:assert/strict";
import { test } from "node:test";

import { CASE_SEQUENCE } from "../../src/gameCases.js";
import { ENDING_GATES } from "../../src/gameConstants.js";
import { getEndingVariant, getSeasonStrain } from "../../src/gameLogic.js";
import { fill } from "../../src/locale.js";
import { nearestEnding } from "../../src/nearestEnding.js";
import { readReturnSeat } from "../../src/returnSeat.js";
import returnHomeCopy from "../../src/copy/returnHome.js";
import enScreens from "../../src/locales/en/screens/index.js";
import jaScreens from "../../src/locales/ja/screens/index.js";

// 16-d 돌아온 사람 (12-03, the user's (1): 2안): the seat in the 이어하기 card reads what the season already reads.
const closed = (harm, busts, cashes) => ({ finalHumanCost: harm, pushRecord: { busts, cashes }, finalResources: { capital: 80, trust: 58, legitimacy: 61 } });
const seasonAt = (caseId, make) => ({
  currentCase: caseId,
  caseResults: Object.fromEntries(CASE_SEQUENCE.slice(0, CASE_SEQUENCE.indexOf(caseId)).map((id, index) => [id, make(index)])),
});

test("16-d: the seat is the case, the collapse line's share and the nearest ending, as the act cards read them", () => {
  const season = seasonAt("case27", (index) => closed(index % 5 === 0 ? 12 : 9, 2, 6));
  const seat = readReturnSeat(season);
  const harm = Object.values(season.caseResults).reduce((sum, summary) => sum + summary.finalHumanCost, 0) / Object.keys(season.caseResults).length;
  const share = Math.floor((harm / ENDING_GATES.collapseHarmPerCase) * 100 + 1e-9);
  assert.equal(seat.caseLabel, "사건 27");
  assert.equal(seat.share, share);
  assert.equal(seat.barLabel, fill(returnHomeCopy.seat.bar, { share }));
  assert.equal(seat.bust, "", "BUSTs at 25%: under 0.8 of the third door");
  const input = { resources: {}, discoveredClues: [], log: [], ...getSeasonStrain(season.caseResults) };
  const nearest = nearestEnding({ ...input, endingId: getEndingVariant(input).id });
  assert.equal(seat.nearest.label, nearest.label);
  assert.ok(seat.nearest.gaps.length > 0);
});

test("16-d: the third door joins the row from 0.8 of its own gate", () => {
  const seat = readReturnSeat(seasonAt("case27", () => closed(1, 7, 13)));
  assert.equal(seat.bust, fill(returnHomeCopy.seat.bust, { rate: 35, gate: Math.round(ENDING_GATES.collapseRecklessRate * 100) }));
});

test("16-d: no seat before a case has closed or from a save that is not one; a collapse has no nearest ending", () => {
  assert.equal(readReturnSeat(null), null);
  assert.equal(readReturnSeat({ caseResults: {} }), null);
  assert.equal(readReturnSeat({ caseResults: "x" }), null);
  const collapsed = readReturnSeat({ caseResults: { case01: closed(40, 0, 4) }, resources: { humanCost: 40 }, discoveredClues: "x", log: "x" });
  assert.equal(collapsed.nearest, null);
  assert.equal(collapsed.caseLabel, "");
});

test("16-d: the seat's words are there in every language, with the same blanks", () => {
  for (const words of [returnHomeCopy, enScreens.returnHome, jaScreens.returnHome]) {
    // The BUST tail has no Korean in it, so no language lays words over it.
    assert.deepEqual(Object.keys(words.seat), Object.keys(returnHomeCopy.seat).filter((key) => words === returnHomeCopy || key !== "bust"));
    for (const key of Object.keys(words.seat)) assert.deepEqual(words.seat[key].match(/\{\w+\}/g), returnHomeCopy.seat[key].match(/\{\w+\}/g), key);
  }
});
