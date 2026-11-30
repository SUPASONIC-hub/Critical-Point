import assert from "node:assert/strict";
import { test } from "node:test";

import { buildActTallyModel, describeNearLine } from "../../src/actTally.js";
import { getEndingVariant, getSeasonStrain } from "../../src/gameLogic.js";
import { STAGED } from "../../src/gauntlet/tableUnlocks.js";
import { nearestEnding } from "../../src/nearestEnding.js";
import { addArcSeason, coldCashShare, newArcTally, pushIndexRates, readArcPoint, seasonAt } from "../../scripts/sim/round-nine.mjs";
import { createSeasonBot } from "../../scripts/sim/season-bot.mjs";

/** 게임성 9차 측정 도구 (report:near-miss 9-a, report:season-arc 9-c·9-d): the pure pieces. */

test("pushIndexRates: BUST share of the windows that made push i, cash share of the windows standing after i", () => {
  // Cashed after 0, 2, 2, 3 pushes; push-busted on push 2 and 3; the clock busted one after 1 push.
  const rows = pushIndexRates({ cash: [0, 2, 2, 3], pushBust: [2, 3], otherBust: [1] }, 4);
  assert.deepEqual(rows.map(({ index, tried, busts, stood, cashes }) => ({ index, tried, busts, stood, cashes })), [
    { index: 0, tried: 0, busts: 0, stood: 7, cashes: 1 },
    { index: 1, tried: 6, busts: 0, stood: 6, cashes: 0 },
    { index: 2, tried: 5, busts: 1, stood: 4, cashes: 2 },
    { index: 3, tried: 2, busts: 1, stood: 1, cashes: 1 },
    { index: 4, tried: 0, busts: 0, stood: 0, cashes: 0 },
  ]);
  assert.equal(rows[2].bust, 1 / 5);
  assert.equal(rows[2].cash, 2 / 4);
  assert.equal(rows[0].bust, null);
  assert.equal(rows[4].cash, null);
  assert.equal(pushIndexRates().length, 11);
});

test("coldCashShare: cashes under the heat, of the cashes and of the windows", () => {
  assert.deepEqual(coldCashShare([20, 39, 40, 70], 8, 40), { cold: 2, ofCashes: 0.5, ofWindows: 0.25 });
  assert.deepEqual(coldCashShare([], 0), { cold: 0, ofCashes: null, ofWindows: null });
});

test("addArcSeason: near seasons that survive, far ones that collapse, and the endings that match", () => {
  const tally = newArcTally();
  addArcSeason(tally, { case18: { line: 0.9, near: true, endingId: "collapse", nearestId: null }, case36: null }, "field-pact");
  addArcSeason(tally, { case18: { line: 0.2, near: false, endingId: "field-pact", nearestId: "cold-justice" }, case36: null }, "collapse");
  addArcSeason(tally, { case18: { line: 0.85, near: true, endingId: "open-question", nearestId: "field-pact" }, case36: null }, "field-pact");
  assert.equal(tally.seasons, 3);
  assert.equal(tally.collapsed, 1);
  assert.deepEqual(tally.at.case18, { read: 3, near: 2, nearSurvived: 2, far: 1, farCollapsed: 1, sameEnding: 0, nearestRead: 2, nearestIsFinal: 1 });
  assert.equal(tally.at.case36.read, 0);
});

test("seasonAt and readArcPoint read a played season as the act card after it would", () => {
  const { playSeason } = createSeasonBot({ seed: 20261130, staged: STAGED });
  const season = playSeason(0, "balanced");
  assert.equal(seasonAt(season, "case99"), null);
  assert.equal(seasonAt({ caseResults: {} }, "case18"), null);
  const snapshot = seasonAt(season, "case18");
  const ids = Object.keys(snapshot.caseResults);
  assert.equal(ids.at(-1), "case18");
  assert.ok(!ids.includes("case19"));
  assert.ok(snapshot.discoveredClues.length <= season.discoveredClues.length);
  assert.equal(snapshot.log, season.caseLogs.case18);

  const point = readArcPoint(snapshot);
  const model = buildActTallyModel("case19", snapshot);
  assert.equal(point.endingId, model.endingId);
  const input = { resources: snapshot.resources, discoveredClues: snapshot.discoveredClues, log: snapshot.log, ...getSeasonStrain(snapshot.caseResults) };
  const nearest = nearestEnding({ ...input, endingId: getEndingVariant(input).id });
  assert.equal(point.nearestId, nearest && !nearest.burn ? nearest.id : null);
  assert.equal(model.nearLine, nearest?.burn ? "" : describeNearLine(nearest));
  assert.ok(point.line >= 0);
  assert.equal(point.near, point.line >= 0.8);
  assert.equal(readArcPoint(null), null);
});
