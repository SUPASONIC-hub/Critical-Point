import assert from "node:assert/strict";
import { test } from "node:test";

import { addListenCollapse, collapseActs, EARLY_LAST_ACT, formatListenCollapse, harmCards, longestBustRun, newListenCollapse } from "../../scripts/sim/listen-collapse.mjs";

/** 게임성 21차 21-d (check:endings): the listening money hand's collapse, split. Report only. */

const row = (harm, busts = 0) => ({ finalHumanCost: harm, pushRecord: { busts, cashes: 9 - busts }, finalResources: { humanCost: 0 } });

test("collapseActs: the acts a season closed over the harm gate, and the act it stayed over from", () => {
  // Over in the prologues (harm 30 a case), back under through 1막, over again from 사건 08 (2막) on.
  const results = { prologue01: row(30), case01: row(0), case02: row(0), case03: row(0), case08: row(60), case09: row(60) };
  assert.deepEqual(collapseActs(results), { over: [0, 2], since: 2 });
  // Never over: both null. Over and back under at the end: `since` null.
  assert.deepEqual(collapseActs({ case01: row(1), case02: row(2) }), { over: [], since: null });
  assert.deepEqual(collapseActs({ case01: row(40), case02: row(0), case03: row(0), case04: row(0) }), { over: [], since: null });
  assert.deepEqual(collapseActs({ case01: row(40), case02: row(0), case08: row(0), case09: row(0), case10: row(0) }), { over: [1], since: null });
  // Read in season order, whatever order the object was written in.
  assert.deepEqual(collapseActs({ case43: row(200), case01: row(0) }), { over: [8], since: 8 });
  assert.deepEqual(collapseActs(), { over: [], since: null });
});

test("longestBustRun / harmCards: the BUST chain in cases, and the choices that cost people", () => {
  assert.equal(longestBustRun({ case03: row(0, 1), case01: row(0, 1), case02: row(0, 2), case04: row(0, 0), case05: row(0, 1) }), 3);
  assert.equal(longestBustRun({}), 0);
  assert.equal(harmCards({ case01: [{ effect: { humanCost: 3 } }, { effect: { humanCost: 0 } }, { effect: {} }], case02: [{ effect: { humanCost: 1 } }], bad: null }), 2);
  assert.equal(harmCards(), 0);
});

test("addListenCollapse / formatListenCollapse: doors, acts, early / late, and the two sides", () => {
  const split = newListenCollapse();
  const collapsed = (caseResults, door = "harm") => ({ ending: { id: "collapse", cause: { id: door } }, strain: { seasonHumanCost: 140, casesPlayed: 10, seasonBusts: 4 }, caseResults, caseLogs: { case01: [{ effect: { humanCost: 5 } }] }, audits: { caught: 1 }, links: { busts: 2 } });
  addListenCollapse(split, collapsed({ case01: row(40) }));
  addListenCollapse(split, collapsed({ case01: row(0), case43: row(80) }));
  addListenCollapse(split, collapsed({ case01: row(0) }, "reckless")); // not over case by case: counted apart
  addListenCollapse(split, { ending: { id: "open-oversight" }, strain: { seasonHumanCost: 50, casesPlayed: 10, seasonBusts: 2 }, caseResults: {}, caseLogs: {} });
  assert.equal(split.seasons, 4);
  assert.deepEqual(split.doors, { harm: 2, reckless: 1 });
  assert.deepEqual(split.since, { 1: 1, 8: 1 });
  assert.deepEqual(split.over, { 1: 1, 8: 1 });
  assert.equal(split.under, 1);
  assert.equal(EARLY_LAST_ACT, 4);
  const [doors, sides] = formatListenCollapse(split, 4);
  assert.match(doors, /3 of 4 paired seasons, 75\.0%/);
  assert.match(doors, /door harm\/overreach\/reckless 2\/0\/1/);
  assert.match(doors, /over to the end from act 0~8 0\/1\/0\/0\/0\/0\/0\/0\/1 — early \(프롤로그~4막\) 1 \/ late \(5~8막\) 1, not over case by case 1/);
  assert.match(sides, /harm a case 14\.0 \/ 5\.0, choices costing people 1\.0 \/ 0\.0, BUSTs 4\.0 \/ 2\.0/);
  assert.match(sides, /audit caught 1\.00 \/ 0\.00, CASCADE BUSTs 2\.00 \/ 0\.00/);
  // No seasons yet: dashes, not NaN.
  assert.doesNotMatch(formatListenCollapse(newListenCollapse()).join(" "), /NaN/);
});
