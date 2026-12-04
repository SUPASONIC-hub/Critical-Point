import assert from "node:assert/strict";
import { test } from "node:test";

import {
  addCaseGain,
  addCaseWindow,
  CASE_VAULT_HEADER,
  caseParts,
  caseTwistOf,
  caseVaultGains,
  formatCaseVaultRow,
  newCaseTally,
  REST_CASES,
  sumCaseTallies,
  valleyReadings,
} from "../../scripts/sim/round-fifteen.mjs";

/** 게임성 15차 15-c 측정 도구 (report:near-miss NEAR_MISS_CASE_VAULT=1): the pure pieces. */

test("caseTwistOf: a case's own rule first, then the act's twist, then the rest cases", () => {
  assert.equal(caseTwistOf("case14"), "rule:heavy-fracture");
  assert.equal(caseTwistOf("case13"), "merger");
  assert.equal(caseTwistOf("case44"), "signedByName");
  assert.equal(caseTwistOf("case45"), "rest");
  assert.equal(caseTwistOf("case43"), "-");
  assert.deepEqual(REST_CASES, ["case42", "case45", "case47"]);
});

test("caseVaultGains: what each case banked, a 보상금 paid at a close not counted against the next case", () => {
  const gains = caseVaultGains(
    { prologue01: { vault: 100 }, case01: { vault: 300 }, case02: { vault: 500 } },
    { case01: { covered: { cost: 200 } } },
  );
  assert.deepEqual([...gains], [["prologue01", 100], ["case01", 200], ["case02", 400]]);
  assert.equal(caseVaultGains().size, 0);
});

test("addCaseWindow / caseParts: chips and scale on every window, multiplier and pot on a cash", () => {
  const tally = newCaseTally();
  addCaseWindow(tally, { outcome: "cash", chips: 60, multiplier: 40, pot: 3000 }, 1.5);
  addCaseWindow(tally, { outcome: "bust", chips: 40, multiplier: 30, pot: 0 }, 2.5);
  addCaseGain(tally, 5000);
  const parts = caseParts(tally);
  assert.equal(parts.windowsPerCase, 2);
  assert.equal(parts.chips, 50);
  assert.equal(parts.scale, 2);
  assert.equal(parts.cardChips, 25);
  assert.equal(parts.cash, 0.5);
  assert.equal(parts.multiplier, 40);
  assert.equal(parts.potPerCash, 3000);
  assert.equal(parts.vaultPerCase, 5000);
  assert.deepEqual(caseParts(newCaseTally()), { windowsPerCase: null, chips: null, scale: null, cardChips: null, cash: null, multiplier: null, potPerCash: null, vaultPerCase: null });
  assert.deepEqual(sumCaseTallies([tally, tally]), { windows: 4, chips: 200, scale: 8, cashes: 2, multiplier: 80, pot: 6000, closes: 2, gain: 10000 });
});

test("formatCaseVaultRow: the line's columns line up under the header", () => {
  const tally = addCaseGain(addCaseWindow(newCaseTally(), { outcome: "cash", chips: 60, multiplier: 40, pot: 3000 }, 1.5), 5000);
  const row = formatCaseVaultRow("case45", "rest", tally);
  assert.equal(row, "case45     rest                    1     1.00   60.0   1.50   40.0 100.0% 40.00      3000       5000");
  assert.equal(row.length, CASE_VAULT_HEADER.length);
  assert.equal(formatCaseVaultRow("case01", "-", newCaseTally()).trim().split(/\s+/).slice(2).join(" "), "0 - - - - - - - -");
});

test("valleyReadings: 8막 against 3막 as played, without the rest cases, and 3막 without the merger's chips", () => {
  const byCase = new Map();
  const put = (caseId, gain) => byCase.set(caseId, addCaseGain(newCaseTally(), gain));
  // 3막: 13, 15, 17, 18 merger (x1.35), 14 and 16 a case rule.
  for (const caseId of ["case13", "case15", "case17", "case18"]) put(caseId, 1350);
  for (const caseId of ["case14", "case16"]) put(caseId, 1000);
  // 8막: the rest cases bank 1600, the six others 400.
  for (const caseId of ["case43", "case44", "case46", "case48", "case49", "final"]) put(caseId, 400);
  for (const caseId of ["case45", "case47"]) put(caseId, 1600);
  const readings = valleyReadings(byCase);
  assert.equal(readings.asPlayed.three, (1350 * 4 + 2000) / 6);
  assert.equal(readings.asPlayed.eight, 700);
  assert.equal(readings.noRest.eight, 400);
  assert.equal(readings.unmerged.three, 1000);
  assert.equal(readings.both.ratio, 0.4);
  assert.deepEqual(valleyReadings().asPlayed, { eight: null, three: null, ratio: null });
});
