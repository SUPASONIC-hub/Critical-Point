/**
 * Relics: the tools a run carries between cases.
 *
 * Every mutation the table deals is a punishment for something the player did.
 * Until relics, nothing went the other way: a season could only be survived,
 * never built. A relic is drafted when a case closes -- three offered, one kept
 * -- and it bends one rule of the table for the rest of the season. Most of
 * them soften a specific punishment, so the draft is a read of how this player
 * tends to break the board; the rarest are unlocked by feats and stay unlocked
 * across seasons in the codex.
 *
 * C-7 (2026-10-25): five of the twelve -- LOCKPICK, SPLINT, HIGH ROLLER,
 * STEADY ANCHOR and GLASS LENS -- measured lifting the best heartbeat play by
 * -1.8% to +0.1% (check:pressure), and with five tools in the first draft and
 * five slots every first season ended holding the same five (80 of 80
 * seasons, no pass). They are gone; in their place five tools each tied to a
 * person of the season -- 반재욱 of the 감사팀, 임경수's paper, 오진우's time
 * limit, 차지원's front page, 도윤하's field notes -- and all five are in the
 * first draft, so it holds eight for five slots. A pass is a choice of its own
 * now: 「숨 고르기」 (`equipRelic`, BREATHER_* in tableRules.js).
 *
 * A relic never prints or narrows the wall. `check:pressure` plays every relic
 * alone and all of them together and holds the same invariants the bare table
 * holds: the heartbeat stays an instrument, and busting to skip stays a loss.
 *
 * This file is pure data and pure rules. The engine applies them; the codex
 * hook owns their persistence. The numbers a sentence quotes are the rule's own
 * (`tableRules.js`), so retuning a relic cannot leave its card saying the old one.
 */

import { subjectParticle } from "../playerLanguage.js";
import { formatMoney } from "../gameConstants.js";
import relicsCopy from "../copy/relics.js";
import { fill } from "../locale.js";
import { AUDIT_CONTACT_SLACK, AUDIT_LIMIT, SMOOTH_LIMIT } from "./auditRisk.js";
import { FRONT_PAGE_STEP_EIGHTEEN, isMarkEighteenOn, isMarkNineOn, isNextOn, runPlaysEighteen } from "./nextTableRules.js";
import { CARBON_COPY_HOLD_THIRTY_NINE, thirtyNineByDefault } from "./nextTableRules.js";
import { boostPercent, COLD_BLOOD_WALL, HOT_CASH_HEAT, LONG_STREAK, LOW_CASH_HEAT, RELIC_BOOSTS, SIDE_STREAK } from "./relicsNext.js";
import {
  AFTERSHOCK_START,
  BREATHER_SECONDS,
  BREATHER_WALL,
  CARBON_COPY_HOLD,
  COLD_BLOOD_START,
  HEAT_SINK_SECONDS,
  HEAT_SINK_SHARE,
  INSURANCE_SHARE,
  KINETIC_GRIP_CHIPS,
  LOGIC_HOLD,
  OVERCLOCK_STEP,
  SILENCE_SECONDS,
  TESTIMONY_SHARE,
} from "./tableRules.js";

export const RELIC_OFFER_SIZE = 3;
/**
 * How many relics a season carries at once. Twelve with no cap meant a season
 * that never passed held every relic open to it by case 15, and three of them
 * (INSURANCE, KINETIC GRIP, STETHOSCOPE) made 70% of what all twelve were
 * worth (day 10, item 6). With five, a draft that finds the slots full takes
 * the new relic only by putting one down, in the same answer.
 *
 * A season saved before the cap that already carries more keeps them: the cap
 * is checked when a relic is taken, never when a save is read, so such a run
 * still has to put one down to take another.
 */
export const RELIC_SLOTS = 5;
/**
 * What the KD은행 계좌 pays at a draft (C9, 11-30; design-kd-spend-relic.md,
 * the user's answers of 2026-11-04, all 1): a second draw of the three, and a
 * second relic out of the three on the table. Each once a draft, taken out of
 * the vault at the press with no question asked, so the ending's vault slack
 * reads what is left. Neither moves the pot, the wall or the gauge.
 */
export const RELIC_REROLL_COST = 4000;
// Under the next rules (G4) the reroll is relicsNext.js `NEXT_REROLL_COST` and one more is once a season.
export const RELIC_EXTRA_COST = 12000;
/** The logic streak that unlocks ENCORE: the streak at which the pot's bonus is full. */
const ENCORE_UNLOCK_COMBO = 8;
/** The pot the wall has to take from you before INSURANCE is on the table. */
export const INSURANCE_UNLOCK_LOSS = 5000;
/** A stance relic opens when its stance has reshaped enough charged cashes. */
export const STANCE_RELIC_UNLOCK_COUNT = 3;

const relicWords = relicsCopy.relics;

/**
 * One relic: its fixed parts, and its words (src/copy/relics.js) with the
 * rule's numbers filled in. `softens` is the mutation it softens, `unlock`
 * the feat's id; a relic with no feat has `unlock: null`.
 */
function relic(id, { label, icon, softens = null, unlock = null }, values = {}, eighteen = isMarkEighteenOn()) {
  // 9-g (RULES_MARK 18): a tool whose rule changed under 18 says 18's (FRONT PAGE's push).
  const marked = eighteen && relicWords[id].textEighteen ? { ...relicWords[id], text: relicWords[id].textEighteen, softens: relicWords[id].softensEighteen } : relicWords[id];
  // 21-b (RULES_MARK 39): a tool whose rule changed under 39 says 39's (CARBON COPY's hold).
  const words = marked.textThirtyNine && thirtyNineByDefault() ? { ...marked, text: marked.textThirtyNine, softens: marked.softensThirtyNine } : marked;
  // G4: under the next rules a tool says the condition that pays (relicsNext.js);
  // COLD BLOOD says what it does instead, since it does something else.
  const next = isNextOn();
  const boost = Object.hasOwn(RELIC_BOOSTS, id) ? { pct: boostPercent(id), low: LOW_CASH_HEAT, hot: HOT_CASH_HEAT, side: SIDE_STREAK, long: LONG_STREAK, wall: COLD_BLOOD_WALL } : {};
  const say = (line) => fill(line, { ...values, ...boost });
  const text = next && words.nextText ? say(words.nextText) : next && words.next ? `${say(words.text)} ${say(words.next)}` : say(words.text);
  return {
    label,
    name: words.name,
    icon,
    text,
    proc: say(words.proc),
    ...(softens ? { softens: { mutation: softens, text: say(next && words.nextSoftens ? words.nextSoftens : words.softens) } } : {}),
    unlock: unlock ? { id: unlock, text: say(words.unlock) } : null,
  };
}

/** The relics with their words as a season of RULES_MARK 18 or later (`eighteen`) or one before it reads them. */
function buildRelics(eighteen) {
  const at = (id, parts, values) => relic(id, parts, values, eighteen);
  return Object.freeze({
    metronome: at("metronome", { label: "METRONOME", icon: "timer" }),
    coldBlood: at("coldBlood", { label: "COLD BLOOD", icon: "snowflake", softens: "aftershock" }, {
      start: AFTERSHOCK_START, particle: subjectParticle(String(AFTERSHOCK_START)), cold: COLD_BLOOD_START,
    }),
    heatSink: at("heatSink", { label: "HEAT SINK", icon: "fan", softens: "heatDebt" }, { share: HEAT_SINK_SHARE, seconds: HEAT_SINK_SECONDS }),
    // C-7's five, each a person of the season (2026-10-25).
    auditContact: at("auditContact", { label: "AUDIT CONTACT", icon: "clipboard" }, { limit: (isMarkNineOn() ? SMOOTH_LIMIT : AUDIT_LIMIT) + AUDIT_CONTACT_SLACK }),
    carbonCopy: at("carbonCopy", { label: "CARBON COPY", icon: "files", softens: "blackout" }, {
      // 20-a (RULES_MARK 37): BLACKOUT pulls 6 or, from 2막, 4, so the copy says what it holds back;
      // 21-b (RULES_MARK 39): from 2막 2, 1막 still 3.
      hold: thirtyNineByDefault() ? CARBON_COPY_HOLD_THIRTY_NINE : CARBON_COPY_HOLD, firstHold: CARBON_COPY_HOLD,
    }),
    testimony: at("testimony", { label: "TESTIMONY", icon: "hourglass" }, { share: TESTIMONY_SHARE }),
    frontPage: at("frontPage", { label: "FRONT PAGE", icon: "newspaper", softens: "overclock" }, {
      overMin: OVERCLOCK_STEP[0], overMax: OVERCLOCK_STEP[1], backMin: FRONT_PAGE_STEP_EIGHTEEN[0], backMax: FRONT_PAGE_STEP_EIGHTEEN[1],
    }),
    fieldNote: at("fieldNote", { label: "FIELD NOTES", icon: "notebook" }, { hold: LOGIC_HOLD - 1 }),
    encore: at("encore", { label: "ENCORE", icon: "repeat", unlock: "combo" }, { combo: ENCORE_UNLOCK_COMBO }),
    insurance: at("insurance", { label: "INSURANCE", icon: "shield", unlock: "loss" }, {
      share: INSURANCE_SHARE, loss: formatMoney(INSURANCE_UNLOCK_LOSS),
    }),
    stethoscope: at("stethoscope", { label: "STETHOSCOPE", icon: "stethoscope", softens: "silence", unlock: "silence" }, { seconds: SILENCE_SECONDS }),
    kineticGrip: at("kineticGrip", { label: "KINETIC GRIP", icon: "crosshair", softens: "strikeMastery", unlock: "strikeMastery" }, {
      chips: KINETIC_GRIP_CHIPS, count: STANCE_RELIC_UNLOCK_COUNT,
    }),
  });
}

export const RELICS = buildRelics(isMarkEighteenOn());
let relicsBeforeEighteen = null;

/**
 * One relic as `run`'s season reads it (review of 2026-12-02, 낮음1): a season
 * begun under 17 or before keeps FRONT PAGE's old push to its end
 * (`runPlaysEighteen`), so its words say that one, not this page's. With no
 * run, this page's (RELICS).
 */
export function relicOf(id, run = null) {
  if (runPlaysEighteen(run) || !isMarkEighteenOn()) return RELICS[id];
  relicsBeforeEighteen ??= buildRelics(false);
  return relicsBeforeEighteen[id];
}

const breatherWords = relicsCopy.breather;
/**
 * 「숨 고르기」: what a pass on a draft that offered something gives (C-7,
 * `equipRelic`). The draft's pass button says it, and the stage marks the board.
 */
export const BREATHER = Object.freeze({
  name: breatherWords.name,
  short: fill(breatherWords.short, { seconds: BREATHER_SECONDS }),
  text: fill(breatherWords.text, { seconds: BREATHER_SECONDS, wall: BREATHER_WALL }),
});

export const RELIC_IDS = Object.freeze(Object.keys(RELICS));
/**
 * G33 (게임성 개선점 4차, 「전부 1」 of 2026-11-25; RULES_MARK 9): one card of
 * a draft is handed over by the side the case closed on -- the direction its
 * logic hold kept (logicStreak.js), or the record when it kept none -- from
 * that side's tools, by that side's person (a speaker's name, said in the
 * page's language). The other two are drawn as before.
 */
export const HANDED_RELICS = Object.freeze({
  people: Object.freeze(["testimony", "fieldNote", "insurance"]),
  position: Object.freeze(["frontPage", "heatSink", "encore"]),
  record: Object.freeze(["auditContact", "carbonCopy", "stethoscope"]),
});
export const HANDED_BY = Object.freeze({ people: "도윤하", position: "오진우", record: "이민서" });
/** The side a case closed on, from its logic hold's direction (null: none held). */
export const handedSideOf = (direction) => (Object.hasOwn(HANDED_RELICS, direction) && direction !== "record" ? direction : "record");
/** Relics every season can draft without unlocking anything. */
export const DEFAULT_RELIC_POOL = Object.freeze(RELIC_IDS.filter((id) => !RELICS[id].unlock));

/**
 * Known ids, each once, in the order given. The default limit is every relic,
 * not `RELIC_SLOTS`: a season saved before the cap is read as it was saved.
 */
export function normalizeRelicIds(value, limit = RELIC_IDS.length) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  for (const id of value) {
    if (typeof id === "string" && RELICS[id] && !seen.has(id)) seen.add(id);
    if (seen.size >= limit) break;
  }
  return [...seen];
}

/**
 * 12-d (display only): what the tools did in one act, `{ act, counts }`
 * (relicWork.js), as a save holds it, or null. `act` is 0-8, `counts` a
 * tool's id -> the windows it worked in (the verdict's `relicProcs`).
 */
export function normalizeRelicWork(value) {
  if (!value || typeof value !== "object" || !Number.isInteger(value.act) || value.act < 0 || value.act > 8) return null;
  const counts = {};
  for (const [id, count] of Object.entries(value.counts ?? {})) {
    if (RELICS[id] && Number.isInteger(count) && count > 0) counts[id] = Math.min(count, 999);
  }
  return { act: value.act, counts };
}

export function hasRelic(relics, id) {
  return Array.isArray(relics) && relics.includes(id);
}

/** The relic that softened a mutation on this board, if the board carries it. */
export function getSofteningRelic(mutationId, relics) {
  return RELIC_IDS.find((id) => RELICS[id].softens?.mutation === mutationId && hasRelic(relics, id)) ?? null;
}

/**
 * The feats a settled window proves. Each unlock is keyed to a moment the
 * player will remember -- a combo, a loss, a hot cash, a silenced heart -- so
 * a relic arriving in the codex reads as something earned, not a timer.
 */
export function getRelicUnlocks({ verdict, nextRun } = {}, unlocked = []) {
  if (!verdict) return [];
  const earned = [];
  const maxCombo = Math.max(Number(verdict.logic?.streak) || 0, Number(nextRun?.logic?.best) || 0);
  const mastery = nextRun?.stanceMastery && typeof nextRun.stanceMastery === "object" ? nextRun.stanceMastery : {};
  if (maxCombo >= ENCORE_UNLOCK_COMBO) earned.push("encore");
  if (verdict.outcome === "bust" && (Number(verdict.lostPot) || 0) + (Number(verdict.insuredPot) || 0) >= INSURANCE_UNLOCK_LOSS) earned.push("insurance");
  if (Array.isArray(verdict.nextMutations) && verdict.nextMutations.some((mutation) => mutation.id === "silence")) earned.push("stethoscope");
  if ((Number(mastery.strike) || 0) >= STANCE_RELIC_UNLOCK_COUNT) earned.push("kineticGrip");
  return earned.filter((id) => !hasRelic(unlocked, id));
}

/** Everything a season can draft: the defaults plus whatever the codex holds. */
export function getRelicPool(unlocked = []) {
  return RELIC_IDS.filter((id) => !RELICS[id].unlock || hasRelic(unlocked, id));
}
