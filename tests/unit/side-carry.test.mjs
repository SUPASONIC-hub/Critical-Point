import assert from "node:assert/strict";
import test from "node:test";
import { recheckCaseGap, recheckChain } from "../../src/chainRecheck.js";
import { carrySideCase, normalizeCaseOpen, normalizeRunState, openCaseRun } from "../../src/gauntlet/gauntletEngine.js";
import { normalizeSideCarry, SIDE_CARRY_MOST } from "../../src/gauntlet/sideCarry.js";

// 12-03 (사건 34-1 showed the KD은행 계좌 at $0): what a story between cases
// won or lost goes into the season's vault once, and the next case's opening
// snapshot carries it for the chain recheck.

const between = (fields = {}) => normalizeRunState({ vault: 50_000, handVault: 40_000, seasonGained: 70_000, seasonLost: 20_000, open: { caseId: "case34" }, ...fields });

test("a carry is a side id, the case it follows and a whole amount, a gain at most SIDE_CARRY_MOST", () => {
  assert.deepEqual(normalizeSideCarry({ caseId: "side08", after: "case34", amount: -1200, extra: 1 }), { caseId: "side08", after: "case34", amount: -1200 });
  assert.deepEqual(normalizeSideCarry({ caseId: "side08", after: "case34", amount: SIDE_CARRY_MOST }).amount, SIDE_CARRY_MOST);
  for (const bad of [
    null,
    [],
    "side08",
    { caseId: "case08", after: "case34", amount: 1 },
    { caseId: "side8", after: "case34", amount: 1 },
    { caseId: "side08", after: "", amount: 1 },
    { caseId: "side08", after: "x".repeat(33), amount: 1 },
    { caseId: "side08", after: 34, amount: 1 },
    { caseId: "side08", after: "case34", amount: 1.5 },
    { caseId: "side08", after: "case34", amount: "100" },
    { caseId: "side08", after: "case34", amount: SIDE_CARRY_MOST + 1 },
    { caseId: "side08", after: "case34", amount: Number.MIN_SAFE_INTEGER - 2 },
  ]) assert.equal(normalizeSideCarry(bad), null, JSON.stringify(bad));
});

test("the carry moves the vault once, between the case the story follows and the next", () => {
  const run = between();
  const won = carrySideCase(run, { caseId: "side08", after: "case34", amount: 12_400 });
  assert.equal(won.vault, 62_400);
  assert.equal(won.handVault, 40_000);
  assert.equal(won.seasonGained, 82_400);
  assert.equal(won.seasonLost, 20_000);
  assert.equal(won.lastChange, 12_400);
  assert.deepEqual(won.side, { caseId: "side08", after: "case34", amount: 12_400 });
  // Once: a second carry, of this story or another, leaves the run as it is.
  assert.equal(carrySideCase(won, { caseId: "side08", after: "case34", amount: 12_400 }), won);
  assert.equal(carrySideCase(won, { caseId: "side09", after: "case34", amount: 5 }), won);
  // Not between that case and the next: another case open, a replay on the table, an unreadable carry.
  const elsewhere = between({ open: { caseId: "case35" } });
  assert.equal(carrySideCase(elsewhere, { caseId: "side08", after: "case34", amount: 100 }), elsewhere);
  const replay = openCaseRun(run, { caseId: "case34", replayOf: { pushRecord: null } });
  assert.equal(carrySideCase(replay, { caseId: "side08", after: "case34", amount: 100 }), replay);
  assert.equal(carrySideCase(run, { caseId: "side08", after: "case34", amount: 0.5 }), run);
  // A loss: the vault and its hand share down, never under $0, and the record says what was moved.
  const lost = carrySideCase(run, { caseId: "side08", after: "case34", amount: -15_000 });
  assert.equal(lost.vault, 35_000);
  assert.equal(lost.handVault, 35_000);
  assert.equal(lost.seasonLost, 35_000);
  assert.equal(lost.lastChange, -15_000);
  const emptied = carrySideCase(run, { caseId: "side08", after: "case34", amount: -80_000 });
  assert.equal(emptied.vault, 0);
  assert.equal(emptied.side.amount, -50_000);
  // A save keeps it (normalizeRunState), and drops one it cannot read.
  assert.deepEqual(normalizeRunState(JSON.parse(JSON.stringify(won))).side, won.side);
  assert.equal("side" in normalizeRunState({ ...won, side: { caseId: "x" } }), false);
});

test("the next case's open snapshot takes the carry off the run; opened again after being left, it carries it again; a replay leaves it waiting", () => {
  const carried = carrySideCase(between(), { caseId: "side08", after: "case34", amount: 9_000 });
  const opened = openCaseRun(carried, { caseId: "case35" });
  assert.deepEqual(opened.open.side, carried.side);
  assert.equal(opened.side, undefined);
  assert.equal(opened.vault, 59_000);
  // Left half way and opened again: the same snapshot says the same.
  assert.deepEqual(openCaseRun(opened, { caseId: "case35" }).open.side, carried.side);
  // The case after it: none.
  assert.equal(openCaseRun(opened, { caseId: "case36" }).open.side, undefined);
  // A replay of the case before: the replay's snapshot holds none, the run keeps it for case35.
  const replay = openCaseRun(carried, { caseId: "case34", replayOf: { pushRecord: null } });
  assert.equal(replay.open.side, undefined);
  assert.deepEqual(replay.side, carried.side);
  assert.deepEqual(openCaseRun(replay, { caseId: "case35" }).open.side, carried.side);
  assert.deepEqual(normalizeCaseOpen({ caseId: "case35", side: carried.side }).side, carried.side);
  assert.equal("side" in normalizeCaseOpen({ caseId: "case35", side: { amount: 1 } }), false);
});

const close = { case_id: "case34", decision_log: [{}], summary: {}, dynamics: { vault: 50_000, handVault: 40_000, windowIndex: 30, practiceWindows: 0, busts: 0, cashes: 0, relics: [], relicOffer: [], stanceMastery: { strike: 0, steady: 0, expose: 0 }, linksOut: [], mutations: [] } };
const opening = (side, vault, extra = {}) => ({
  case_id: "case35",
  decision_log: [{}],
  summary: {},
  dynamics: {
    vault,
    handVault: Math.min(40_000, vault),
    windowIndex: 31,
    busts: 0,
    cashes: 1,
    open: { caseId: "case35", vault, handVault: Math.min(40_000, vault), windowIndex: 30, practiceWindows: 0, relics: [], stanceMastery: { strike: 0, steady: 0, expose: 0 }, linksIn: [], ...(side ? { side } : {}), ...extra },
  },
});
const fields = (before, after) => recheckCaseGap(before, after).breaks.map((entry) => entry.field);

test("the chain recheck opens the next case on the vault the case before closed on, moved by the story's carry", () => {
  const gain = { caseId: "side08", after: "case34", amount: 12_400 };
  assert.deepEqual(fields(close, opening(gain, 62_400)), []);
  const loss = { caseId: "side08", after: "case34", amount: -30_000 };
  assert.deepEqual(fields(close, opening(loss, 20_000)), [], "a loss is a way down, as a draft's price is");
  assert.deepEqual(fields(close, opening({ ...loss, amount: -50_000 }, 0)), []);
  // A vault moved with no carry, a carry that is not what moved, a carry after another case, a loss deeper than the vault.
  assert.ok(fields(close, opening(null, 62_400)).includes("open.vault"));
  assert.ok(fields(close, opening(gain, 70_000)).includes("open.vault"));
  assert.ok(fields(close, opening(null, 20_000)).includes("vault"), "a loss with no carry is a vault down");
  assert.ok(fields(close, opening({ ...gain, after: "case33" }, 62_400)).includes("open.side"));
  assert.ok(fields(close, opening({ ...loss, amount: -60_000 }, 0)).includes("open.side"));
  assert.ok(fields(close, opening({ caseId: "side08", after: "case34", amount: 2.5 }, 50_000)).includes("open.side"));
  // With a G34 payment before it, the story played on what was left.
  const paid = { caseId: "case34", cost: 9_000, harm: 12 };
  assert.deepEqual(fields(close, opening({ ...loss, amount: -41_000 }, 0, { paid })), []);
  assert.ok(fields(close, opening({ ...loss, amount: -45_000 }, 0, { paid })).includes("open.side"));
  // No story before the season's first case.
  const first = { case_id: "prologue01", decision_log: [{}], summary: {}, dynamics: { vault: 0, handVault: 0, windowIndex: 1, busts: 0, cashes: 1, open: { caseId: "prologue01", vault: 0, handVault: 0, windowIndex: 0, busts: 0, cashes: 0, relics: [], linksIn: [], side: gain } } };
  assert.ok(fields(null, first).includes("open.side"));
});

test("a whole run with a story between two cases chains, and the mark stays off", () => {
  const rows = [close, opening({ caseId: "side08", after: "case34", amount: 12_400 }, 62_400)];
  const chain = recheckChain(rows);
  assert.equal(chain.breaks.some((entry) => /vault|side/.test(entry.field)), false, JSON.stringify(chain.breaks));
});
