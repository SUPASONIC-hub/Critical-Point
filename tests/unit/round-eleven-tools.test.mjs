import assert from "node:assert/strict";
import { test } from "node:test";

import {
  ACT_HEADER,
  actOf,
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
