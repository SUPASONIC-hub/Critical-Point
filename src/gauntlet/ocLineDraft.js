/**
 * Display draft (2026-12-03, not for release): three ways to show the
 * overclock chain's sentence on the table's signals row, which a phone cut
 * to about half (ko 55%, en 37%, ja 48% at 360x740). `?ocline=1|2|3` on a
 * dev server or a debug build picks one; a release build has no
 * `__CP_DEBUG_BUILD__`, so `OC_LINE_DRAFT` is 0 there and the rest is dead
 * code the bundler drops.
 *
 *   1 -- one line kept: a short phrase on phones, which has first claim on
 *        the row (the streak's direction words give way).
 *   2 -- the chain on its own line under LOCK and the streak, sentence whole.
 *   3 -- 2 on a phone held upright (it has the height), 1 on a phone on its
 *        side (it has none).
 *
 * All three: on a phone on its side the stance names (STEADY, EXPOSE) keep
 * their letters by tighter tracking, not an ellipsis.
 */
import { LANG, fill } from "../locale.js";

const DEBUG = typeof __CP_DEBUG_BUILD__ !== "undefined" && __CP_DEBUG_BUILD__;

function readDraft() {
  const value = Number(new URLSearchParams(globalThis.location?.search ?? "").get("ocline"));
  return [1, 2, 3].includes(value) ? value : 0;
}

export const OC_LINE_DRAFT = DEBUG ? readDraft() : 0;

if (DEBUG && OC_LINE_DRAFT) import("./ocLineDraft.css");

/** The short phrase for drafts 1 and 3, or null (draft 2, no draft, a release build). */
export function ocShortText(overdrive) {
  if (!DEBUG || !OC_LINE_DRAFT || OC_LINE_DRAFT === 2 || !overdrive) return null;
  const short = {
    ko: {
      ready: "다음 판 칩 2배",
      live: "한 번 더 ×{multiplier}+ → 오버클럭",
      held: "이번 판도 ×{multiplier}+ 확정",
      ignition: "확정하면 연속 1단계",
      dormant: "×{multiplier}+ 확정부터 연속",
      bpmLive: "한 번 더 심박 {bpm}+ → 오버클럭",
      bpmHeld: "이번 판도 심박 {bpm}+ 확정",
      bpmDormant: "심박 {bpm}+ 두 번 → 오버클럭",
    },
    en: {
      ready: "Next hand: ×2 chips",
      live: "One more ×{multiplier}+ → Overclock",
      held: "Commit at ×{multiplier}+ again",
      ignition: "Commit for streak step 1",
      dormant: "Streak starts at ×{multiplier}+",
      bpmLive: "One more at {bpm}+ → Overclock",
      bpmHeld: "Commit at {bpm}+ again",
      bpmDormant: "Twice at {bpm}+ → Overclock",
    },
    ja: {
      ready: "次の勝負はチップ2倍",
      live: "あと1回 ×{multiplier}+ → オーバークロック",
      held: "今回も×{multiplier}+で確定",
      ignition: "確定で連続1段階",
      dormant: "×{multiplier}+の確定で連続開始",
      bpmLive: "あと1回 心拍{bpm}+ → オーバークロック",
      bpmHeld: "今回も心拍{bpm}+で確定",
      bpmDormant: "心拍{bpm}+で2回 → オーバークロック",
    },
  }[LANG] ?? null;
  if (!short) return null;
  const key = overdrive.bpm ? `bpm${overdrive.id[0].toUpperCase()}${overdrive.id.slice(1)}` : overdrive.id;
  const template = short[key] ?? short[overdrive.id];
  return template ? fill(template, overdrive.values ?? {}) : null;
}
