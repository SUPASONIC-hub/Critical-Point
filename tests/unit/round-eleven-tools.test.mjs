import assert from "node:assert/strict";
import { test } from "node:test";

import {
  ACT_HEADER,
  actOf,
  ACT_CARRY,
  cascadeSeason,
  countNeed,
  readBoostCash,
  createNeedDrop,
  DROP_MODES,
  needOf,
  formatCascadeSplit,
  newCascadeSplit,
  actSpan,
  actVaultGains,
  formatActRow,
  formatDraftRow,
  lateSwaps,
  TIMEOUT_FLAG,
  timeoutShare,
  toolCombos,
  topHeldTool,
} from "../../scripts/sim/round-eleven.mjs";

/** 게임성 11차 측정 도구 (report:near-miss 11-c·11-f, check:endings 11-d): the pure pieces. */

test("actOf / actSpan: the prologues are 0, acts 1-8 start at the act cards' cases, 8막 runs to the finale", () => {
  assert.equal(actOf("prologue03"), 0);
  assert.equal(actOf("case01"), 1);
  assert.equal(actOf("case07"), 1);
  assert.equal(actOf("case08"), 2);
  assert.equal(actOf("case18"), 3);
  assert.equal(actOf("case37"), 7);
  assert.equal(actOf("case42"), 7);
  assert.equal(actOf("final"), 8);
  assert.equal(actOf("nope"), null);
  assert.deepEqual(actSpan(7), ["case37", "case42"]);
  assert.deepEqual(actSpan(8), ["case43", "final"]);
  assert.equal(actSpan(9), null);
});

test("actVaultGains: what each case banked, by act, a 보상금 paid at a close not counted against the next case", () => {
  const gains = actVaultGains(
    { prologue01: { vault: 100 }, case01: { vault: 300 }, case02: { vault: 500 }, case08: { vault: 900 } },
    { case01: { covered: { cost: 200 } } },
  );
  assert.deepEqual(gains.get(0), { gain: 100, cases: 1 });
  // case01: 300 - 100; case02: 500 - (300 - 200 paid) = 400.
  assert.deepEqual(gains.get(1), { gain: 600, cases: 2 });
  assert.deepEqual(gains.get(2), { gain: 400, cases: 1 });
  assert.equal(actVaultGains().size, 0);
});

test("timeoutShare: the timeouts among the BUSTs, null with none", () => {
  assert.equal(timeoutShare({ push: 6, creep: 2, timeout: 2, other: 0 }), 0.2);
  assert.equal(timeoutShare({ push: 0, creep: 0, timeout: 0, other: 0 }), null);
});

test("formatActRow: the act line's columns, and ◆ only past the 10% timeout line", () => {
  assert.equal(TIMEOUT_FLAG, 0.1);
  const row = formatActRow({ act: 7, windows: 1234, bust: 0.15, pushBust: [0.01, 0.05, 0.1], vaultPerCase: 5123.4, timeout: 0.123, timeoutListens: 0.2, timeoutHeat: 0.01 });
  assert.equal(row, "act 7    case37-case42            1234   15.0%      1.0%/5.0%/10.0%      5123       12.3% (20.0%/1.0%) ◆ timeout > 10%");
  assert.equal(row.slice(0, ACT_HEADER.length).length, ACT_HEADER.length);
  assert.ok(!formatActRow({ act: 7, timeout: 0.1 }).includes("◆"));
  assert.equal(formatActRow({ act: 0 }), "prologue prologue01-prologue05       0       -                -/-/-         -                  - (-/-)");
});

test("topHeldTool: one top tool by name, a tie at the top reads 동점 instead of the first by name", () => {
  assert.deepEqual(topHeldTool([["b", "a"], ["b"]]), { top: "b", tied: ["b"], count: 2, label: "b" });
  const tie = topHeldTool([["coldBlood", "auditContact"], ["auditContact", "coldBlood"]]);
  assert.equal(tie.top, null);
  assert.deepEqual(tie.tied, ["auditContact", "coldBlood"]);
  assert.equal(tie.label, "동점(auditContact=coldBlood)");
  assert.equal(topHeldTool([]).label, "(none)");
});

test("toolCombos: the season-end sets counted whatever order they were taken in", () => {
  assert.deepEqual(toolCombos([["a", "b"], ["b", "a"], ["a", "c"]]), { kinds: 2, top: "a+b", topShare: 2 / 3 });
  assert.deepEqual(toolCombos([]), { kinds: 0, top: "(none)", topShare: null });
});

test("lateSwaps: closes after case10, a swap when a tool held at the close before is gone", () => {
  const dynamics = {
    case09: { relics: ["x"] },
    case10: { relics: ["a", "b"] },
    case11: { relics: ["a", "b", "c"] }, // took one in: no swap
    case12: { relics: ["a", "c", "d"] }, // b put down: a swap
    case13: { relics: ["a", "c", "d"] }, // kept
  };
  assert.deepEqual(lateSwaps(dynamics), { closes: 3, swapped: 1 });
  assert.deepEqual(lateSwaps({}), { closes: 0, swapped: 0 });
});

test("formatDraftRow: the 11-d line", () => {
  assert.equal(formatDraftRow("money", { kinds: 3, topShare: 0.5 }, { closes: 40, swapped: 2 }), "money 3 kinds (top 50.0%), swapped after case10 5.0% of 40 closes");
  assert.equal(formatDraftRow("all", { kinds: 1, topShare: 1 }, { closes: 0, swapped: 0 }), "all 1 kind (top 100.0%), swapped after case10 - of 0 closes");
});

test("cascadeSeason: CASCADE boards against the others under the same conditions (11-b)", () => {
  const split = newCascadeSplit();
  const window = (outcome, mutations) => ({ verdict: { outcome }, board: { mutations } });
  const listening = cascadeSeason();
  // cash (plain) -> bust (CASCADE, after a cash, no other rule) -> cash (BLACKOUT, after a bust) -> cash (CASCADE+OVERCLOCK, after a cash)
  for (const settled of [window("cash", []), window("bust", ["cascade"]), window("cash", ["blackout", "aftershock"]), window("cash", ["cascade", "overclock"])]) listening.watch(settled);
  listening.close(split, true);
  const deaf = cascadeSeason();
  deaf.watch(window("bust", []));
  deaf.close(split, false);
  assert.deepEqual(split.all, { cascade: { boards: 2, busts: 1 }, other: { boards: 3, busts: 1 } });
  assert.deepEqual(split.listens, { cascade: { boards: 2, busts: 1 }, other: { boards: 2, busts: 0 } });
  assert.deepEqual(split.deaf, { cascade: { boards: 0, busts: 0 }, other: { boards: 1, busts: 1 } });
  assert.deepEqual(split.afterCash, { cascade: { boards: 2, busts: 1 }, other: { boards: 0, busts: 0 } });
  assert.deepEqual(split.bare, { cascade: { boards: 1, busts: 1 }, other: { boards: 2, busts: 1 } });
  assert.equal(
    formatCascadeSplit(split),
    "BUST on CASCADE / other boards: every board 50.0% / 33.3% (2/3), hands that listen 50.0% / 0.0% (2/2), hands that do not - / 100.0% (0/1), right after a cash 50.0% / - (2/0), no other rule 100.0% / 50.0% (1/2)",
  );
});

/** 11-d 재측정 (Q-J 1): the measuring bot's drop -- the least needed goes, a tie by the fixed order; "order" is the default bot. */
const ORDER = ["coldBlood", "encore", "metronome", "carbonCopy", "auditContact", "insurance", "fieldNote", "testimony", "heatSink", "frontPage"];
const verdict = (fields = {}) => ({ nextMutations: [], outcome: "cash", logic: { move: "none" }, ...fields });

test("countNeed / needOf: a dealt rule counts for the tool that softens it, the hand's own moves for the rest", () => {
  const need = {};
  countNeed(need, verdict({ nextMutations: [{ id: "overclock" }, { id: "blackout" }] }));
  countNeed(need, verdict({ outcome: "bust", lostPot: 40, logic: { move: "bust" } }));
  countNeed(need, verdict({ logic: { move: "break" }, cause: "timeout" }));
  countNeed(need, verdict({ logic: { move: "build", held: 2 } }));
  countNeed(need, verdict({ logic: { move: "build", held: 1 } }));
  assert.equal(needOf(need, "frontPage"), 1);
  assert.equal(needOf(need, "carbonCopy"), 1);
  assert.equal(needOf(need, "insurance"), 1);
  assert.equal(needOf(need, "encore"), 1);
  assert.equal(needOf(need, "metronome"), 1);
  assert.equal(needOf(need, "testimony"), 1);
  assert.equal(needOf(need, "fieldNote"), 1);
  assert.equal(needOf(need, "heatSink"), 0);
  // A bust that lost nothing is no use for INSURANCE.
  assert.equal(needOf(countNeed({}, verdict({ outcome: "bust", lostPot: 0 })), "insurance"), 0);
});

test("createNeedDrop: order is the default bot (no tracker); an unknown mode throws", () => {
  assert.deepEqual(DROP_MODES, ["order", "season", "act"]);
  assert.equal(createNeedDrop("order", ORDER), null);
  assert.throws(() => createNeedDrop("random", ORDER), /drop mode/);
});

test("createNeedDrop season: the least needed is put down, a tie by the fixed order", () => {
  const tracker = createNeedDrop("season", ORDER)();
  const held = ["auditContact", "fieldNote", "frontPage", "heatSink", "testimony", "carbonCopy"];
  // Nothing needed yet: the fixed order's weakest, as the default bot.
  assert.equal(tracker.weakest(held), "carbonCopy");
  tracker.see(verdict({ nextMutations: [{ id: "blackout" }] }));
  // CARBON COPY needed once: AUDIT CONTACT is now the weakest of the unneeded.
  assert.equal(tracker.weakest(held), "auditContact");
  tracker.see(verdict({ nextMutations: [{ id: "overclock" }, { id: "heatDebt" }] }));
  tracker.see(verdict({ logic: { move: "build", held: 3 } }));
  tracker.see(verdict({ cause: "creep" }));
  tracker.see(verdict({ nextMutations: [{ id: "overclock" }] }));
  // Every tool needed but AUDIT CONTACT; FRONT PAGE (2) stays over the ones needed once.
  assert.equal(tracker.weakest(held), "auditContact");
  assert.equal(tracker.weakest(held.filter((id) => id !== "auditContact")), "carbonCopy");
  assert.equal(tracker.weakest(["frontPage", "heatSink"]), "heatSink");
});

test("createNeedDrop act: an act's opening halves what came before; season mode does not", () => {
  const act = createNeedDrop("act", ORDER)();
  const season = createNeedDrop("season", ORDER)();
  for (const tracker of [act, season]) {
    tracker.see(verdict({ nextMutations: [{ id: "overclock" }, { id: "overclock" }] }));
    tracker.enterCase("case07");
    tracker.enterCase("case08");
    tracker.see(verdict({ nextMutations: [{ id: "heatDebt" }, { id: "heatDebt" }] }));
  }
  assert.equal(needOf(act.need, "frontPage"), 2 * ACT_CARRY);
  assert.equal(needOf(season.need, "frontPage"), 2);
  // Under the act's rules HEAT SINK (2) is needed over FRONT PAGE (1); over the season they tie and the order keeps FRONT PAGE.
  assert.equal(act.weakest(["frontPage", "heatSink"]), "frontPage");
  assert.equal(season.weakest(["frontPage", "heatSink"]), "heatSink");
});

test("20-b: with its board, a paid cash counts for the tools whose G4 condition it met (TESTIMONY on a fast cash)", () => {
  const board = { run: { lastOutcome: "cash", schema: { seconds: 40, mutations: ["overclock"] } }, window: { schema: { seconds: 40 } } };
  const cash = { outcome: "cash", pot: 100, gauge: 80, pushes: 3, elapsed: 10, logic: { move: "build", held: 1, streak: 1 }, focus: { mode: "strike", charge: 0 }, nextMutations: [] };
  const need = countNeed({}, cash, 1, board);
  assert.equal(needOf(need, "testimony"), 1, "30 of 40 seconds left");
  assert.equal(needOf(need, "heatSink"), 1, "a cash at 80");
  assert.equal(needOf(need, "frontPage"), 1, "an OVERCLOCK board");
  assert.equal(needOf(need, "coldBlood"), 0, "not after a bust");
  assert.equal(needOf(countNeed({}, { ...cash, elapsed: 30 }, 1, board), "testimony"), 0, "10 of 40 left");
  assert.deepEqual(countNeed({}, cash), {}, "without a board, as before");
  assert.equal(readBoostCash({ ...cash, outcome: "bust" }, board), null);
});
