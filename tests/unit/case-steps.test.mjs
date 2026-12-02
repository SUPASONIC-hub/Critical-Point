import assert from "node:assert/strict";
import { test } from "node:test";

import { createStorage } from "./helpers/browser.mjs";

globalThis.localStorage = createStorage();

const { CASE_RESULT_NODES, CASE_SEQUENCE, CASE_START_NODES } = await import("../../src/gameCases.js");
const { nodes } = await import("../../src/gameData.js");
const { isSignNode } = await import("../../src/gauntlet/storyAutoCash.js");
const { readCaseSteps, readStepsOption, tablesToSign } = await import("../../src/gauntlet/caseSteps.js");

const signOf = (caseId) => Object.keys(nodes).find((id) => nodes[id].caseId === caseId && isSignNode(caseId, nodes[id]));

test("every case's start reaches its 결재 판, and the 결재 판 is 0 tables from itself", () => {
  for (const caseId of CASE_SEQUENCE) {
    const left = tablesToSign(caseId, CASE_START_NODES[caseId]);
    assert.ok(Number.isInteger(left) && left >= 1, `${caseId} start: ${left}`);
    assert.equal(tablesToSign(caseId, signOf(caseId)), 0, caseId);
  }
});

test("a scene one card from the 결재 판 has one table left; a case with no result has none", () => {
  const sign = signOf("case01");
  const before = Object.keys(nodes).find((id) => nodes[id].caseId === "case01" && (nodes[id].choices ?? []).some((choice) => choice.type !== "reframe" && choice.next === sign));
  assert.equal(tablesToSign("case01", before), 1);
  assert.equal(tablesToSign("side-made-up", "x"), null);
  assert.equal(tablesToSign("case01", "not-a-scene"), null);
  assert.equal(tablesToSign(undefined, "x"), null);
});

test("an authority's card is not counted on, and a gate's bypass is", () => {
  const graph = {
    a: { caseId: "t", choices: [{ next: "b" }, { next: "s", requiredAuthority: "FIELD ACCESS" }, { type: "reframe", next: "s" }] },
    b: { caseId: "t", choices: [{ next: "c", branchBypass: "s" }] },
    c: { caseId: "t", choices: [{ next: "s" }] },
    s: { caseId: "t", choices: [{ next: "t_result" }, { next: "t_result" }] },
    g: { caseId: "t", choices: [{ next: "s", requiredAuthority: "FIELD ACCESS" }] },
  };
  CASE_RESULT_NODES.t = "t_result";
  try {
    assert.equal(tablesToSign("t", "a", graph), 2);
    assert.equal(tablesToSign("t", "b", graph), 1);
    // Every card behind an authority: they are what the scene has.
    assert.equal(tablesToSign("t", "g", graph), 1);
  } finally {
    delete CASE_RESULT_NODES.t;
  }
});

test("the step counts the case's windows so far, and the 결재 판 reads of/of", () => {
  const start = CASE_START_NODES.case01;
  const left = tablesToSign("case01", start);
  const run = { windowIndex: 9, open: { caseId: "case01", windowIndex: 7 } };
  assert.deepEqual(readCaseSteps({ run, node: nodes[start], nodeId: start }), { at: 3, of: 3 + left, sign: false });
  const sign = signOf("case01");
  assert.deepEqual(readCaseSteps({ run, node: nodes[sign], nodeId: sign }), { at: 3, of: 3, sign: true });
  // A run whose open snapshot is another case's, or none, starts the count here.
  assert.equal(readCaseSteps({ run: { windowIndex: 9, open: { caseId: "case02", windowIndex: 1 } }, node: nodes[start], nodeId: start }).at, 1);
  assert.equal(readCaseSteps({ run: null, node: nodes[start], nodeId: start }).at, 1);
  assert.equal(readCaseSteps({ run, node: { caseId: "side-made-up" }, nodeId: "x" }), null);
  assert.equal(readCaseSteps({ run, node: null, nodeId: start }), null);
});

test("the design option off the address: 1안 without a flag", () => {
  assert.equal(readStepsOption(""), 1);
  assert.equal(readStepsOption("?steps=g11e0"), 0);
  assert.equal(readStepsOption("?steps=g11e2"), 2);
  assert.equal(readStepsOption("?steps=g11e3&lang=en"), 3);
  assert.equal(readStepsOption("?steps=g11e9"), 1);
  assert.equal(typeof readStepsOption(), "number");
});
