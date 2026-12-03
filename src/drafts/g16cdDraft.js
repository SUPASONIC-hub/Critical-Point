/**
 * Display draft (2026-12-03, 16차 16-c·16-d, the user's (1)s: 「표시만, 사진
 * 1·2·3안 먼저」; not for release). `?mirror=1|2|3` and `?returnseat=1|2|3`
 * on a dev server or a debug build pick a draft; a release build has no
 * `__CP_DEBUG_BUILD__`, so both are 0 there and every caller's branch is dead
 * code the bundler drops. No rule, score, ending or MARK moves: every number
 * is `getSeasonStanding`'s and `nearestEnding`'s.
 *
 * 16-c 첫 시간 거울 (사건 05's result screen): the season's own BUST rate as
 * the collapse's third door reads it (BUST ÷ (cashes + BUSTs)), beside the
 * door (`collapseRecklessRate`, 0.40) and a hand that listens (about 5%).
 *   1 -- one more line under the standing line, in its words (기존 개선).
 *   2 -- a panel of its own with a bar: you, the listening hand, near, door (새로).
 *   3 -- the line of 1 with the bar of 2 under it, no panel (합침).
 * All three: the act card's BUST door also reads from 0.8 of the third door
 * (`readRecklessDoor`), not only at 10 harm a case.
 *
 * 16-d 돌아온 사람 (the 이어하기 block after three days or more): where the
 * season stands, in one place.
 *   1 -- one more line in the block: case · collapse line % · nearest ending (기존 개선).
 *   2 -- three rows and a bar inside the 이어하기 card itself, on the first screen (새로).
 *   3 -- the line of 1 with the bar of 2 under it (합침).
 */
import { fill, LANG } from "../locale.js";

const DEBUG = typeof __CP_DEBUG_BUILD__ !== "undefined" && __CP_DEBUG_BUILD__;

function readDraft(name) {
  const value = Number(new URLSearchParams(globalThis.location?.search ?? "").get(name));
  return [1, 2, 3].includes(value) ? value : 0;
}

export const MIRROR_DRAFT = DEBUG ? readDraft("mirror") : 0;
export const RETURN_SEAT_DRAFT = DEBUG ? readDraft("returnseat") : 0;

if (DEBUG && (MIRROR_DRAFT || RETURN_SEAT_DRAFT)) import("./g16cdDraft.css");

/** What a hand that listens to the heartbeat busts, about (m1-nearmiss-case-vault.log: 4.6% of tables, ~5% of a season). */
export const HEARD_RATE = 5;

const WORDS = {
  ko: {
    mirror: {
      title: "첫 시간 거울",
      line: "내 판 {tables}개 중 BUST {busts}개 · 내 BUST 비율 {rate}% / BUST 문 {gate}%",
      hint: "심박을 듣고 친 손은 약 {heard}%. {gate}%에 닿으면 피해와 상관없이 시즌이 무너집니다.",
      bar: "내 BUST 비율 {rate}%, 심박을 듣는 손 약 {heard}%, 가까움 {near}%, BUST 문 {gate}%",
      you: "나 {rate}%",
      heard: "듣는 손",
      near: "가까움",
      door: "BUST 문",
    },
    door: {
      line: "BUST 문 {rate}% / {gate}%",
      open: " · 피해와 상관없이 {gate}%에 닿으면 붕괴",
      shut: " · 닿음: BUST를 {gate}% 아래로",
      spoken: "BUST 문: 이번 시즌 내 BUST {rate}%, 피해와 상관없이 무너지는 선 {gate}%",
      also: " · BUST만 {gate}%여도 붕괴",
    },
    seat: {
      title: "시즌 자리",
      line: "{case} · 붕괴선 {share}% · 가장 가까운 결말 {ending}({gaps})",
      lineNone: "{case} · 붕괴선 {share}%",
      bust: " · BUST {rate}% / {gate}%",
      now: "지금",
      collapse: "붕괴선",
      nearest: "가장 가까운 결말",
      bar: "붕괴선까지 {share}%",
      gaps: { trust: "{label} −{value}", legitimacy: "{label} −{value}", capital: "{label} −{value}", trustOver: "{label} +{value}", clues: "단서 −{value}", reframes: "다시 짜기 −{value}", coldGap: "{legitimacy}−{trust} −{value}", pactGap: "{trust}−{legitimacy} −{value}" },
    },
  },
  en: {
    mirror: {
      title: "First-hour mirror",
      line: "Your tables: {busts} BUST of {tables} · your BUST rate {rate}% / BUST door {gate}%",
      hint: "A hand that listens to the heartbeat busts about {heard}%. At {gate}% the season collapses, whatever the harm.",
      bar: "Your BUST rate {rate}%, a listening hand about {heard}%, near from {near}%, BUST door {gate}%",
      you: "You {rate}%",
      heard: "Listening",
      near: "Near",
      door: "BUST door",
    },
    door: {
      line: "BUST door {rate}% / {gate}%",
      open: " · at {gate}% the season collapses, whatever the harm",
      shut: " · reached: get BUST under {gate}%",
      spoken: "BUST door: your BUSTs this season at {rate}%, the season collapses at {gate}% whatever the harm",
      also: " · BUST {gate}% alone collapses too",
    },
    seat: {
      title: "Where the season stands",
      line: "{case} · collapse line {share}% · nearest ending {ending} ({gaps})",
      lineNone: "{case} · collapse line {share}%",
      bust: " · BUST {rate}% / {gate}%",
      now: "Now",
      collapse: "Collapse line",
      nearest: "Nearest ending",
      bar: "{share}% of the way to the collapse line",
      gaps: { trust: "{label} −{value}", legitimacy: "{label} −{value}", capital: "{label} −{value}", trustOver: "{label} +{value}", clues: "clues −{value}", reframes: "reframes −{value}", coldGap: "{legitimacy}−{trust} −{value}", pactGap: "{trust}−{legitimacy} −{value}" },
    },
  },
  ja: {
    mirror: {
      title: "最初の1時間の鏡",
      line: "あなたの勝負 {tables}回中 BUST {busts}回 · あなたのBUST率 {rate}% / BUSTの門 {gate}%",
      hint: "心拍を聞いて打つ手は約{heard}%。{gate}%に届くと被害に関係なくシーズンが崩れます。",
      bar: "あなたのBUST率 {rate}%、心拍を聞く手 約{heard}%、接近 {near}%、BUSTの門 {gate}%",
      you: "あなた {rate}%",
      heard: "聞く手",
      near: "接近",
      door: "BUSTの門",
    },
    door: {
      line: "BUSTの門 {rate}% / {gate}%",
      open: " · 被害に関係なく{gate}%に届くと崩壊",
      shut: " · 到達：BUSTを{gate}%未満へ",
      spoken: "BUSTの門：今シーズンのあなたのBUST {rate}%、被害に関係なく崩れる線 {gate}%",
      also: " · BUSTだけでも{gate}%で崩壊",
    },
    seat: {
      title: "シーズンの位置",
      line: "{case} · 崩壊線 {share}% · いちばん近い結末 {ending}（{gaps}）",
      lineNone: "{case} · 崩壊線 {share}%",
      bust: " · BUST {rate}% / {gate}%",
      now: "いま",
      collapse: "崩壊線",
      nearest: "いちばん近い結末",
      bar: "崩壊線まで {share}%",
      gaps: { trust: "{label} −{value}", legitimacy: "{label} −{value}", capital: "{label} −{value}", trustOver: "{label} +{value}", clues: "手がかり −{value}", reframes: "組み直し −{value}", coldGap: "{legitimacy}−{trust} −{value}", pactGap: "{trust}−{legitimacy} −{value}" },
    },
  },
};

/** The draft's words in the page's language. */
export const draftWords = () => WORDS[LANG] ?? WORDS.ko;

/** A rate as a whole percent, cut, never rounded up to a gate. */
export const cutPercent = (rate) => Math.floor((Number(rate) || 0) * 100 + 1e-9);

/**
 * 16-c: the third door as the mirror reads it -- tables, BUSTs, the rate and
 * the door -- off `getSeasonStanding`'s values. Null with no table played or
 * no third door (before RULES_MARK 30).
 */
export function readMirror(standing) {
  const { overreach, reckless, nearShare } = standing ?? {};
  if (!overreach?.windows || !reckless?.gate) return null;
  return {
    tables: overreach.windows,
    busts: overreach.busts,
    rate: cutPercent(reckless.bustRate),
    gate: Math.round(reckless.gate * 100),
    near: Math.round(reckless.gate * (nearShare ?? 0.8) * 100),
    level: reckless.level,
  };
}

/**
 * 16-c on the act card: the third door from 0.8 of it (16-c 1안: 「피해 10 이상
 * 또는 BUST ≥ 0.8×R」 -- the 10-a-case door stays `readBustDoor`'s). Null under it.
 */
export function readRecklessDoor(standing) {
  const door = standing?.reckless;
  if (!door?.gate || door.level === "clear") return null;
  return { rate: cutPercent(door.bustRate), gate: Math.round(door.gate * 100), reached: door.level === "over" };
}

/** 16-c on the act card: the third door's line, or the phrase put after the 10-a-case door's (`withOther`). Null under 0.8 of it. */
export function recklessDoorLine(standing, withOther = false) {
  const door = readRecklessDoor(standing);
  if (!door) return null;
  const words = draftWords().door;
  if (withOther) return { also: fill(words.also, door) };
  const tail = fill(door.reached ? words.shut : words.open, door);
  return { bust: fill(words.line, door) + tail, bustSpoken: fill(words.spoken, door) + tail };
}
