import { getHeartbeatBpm, getMultiplier, GAUGE_MAX, STANCE_CHARGE } from "./gauntletEngine.js";
import { AUDIT_HEAT } from "./auditRisk.js";
import {
  CLUE_CASH_MULTIPLIER,
  getHotCashMultiplier,
  HOT_CASH_BPM,
  isMarkElevenOn,
  isMarkThirteenOn,
  isMarkTwelveOn,
  isNextOn,
  quartersSkilledHarm,
  readCashBpm,
  SKILL_HARM_MULTIPLIER,
  SKILL_HARM_QUARTER,
  skillHarmShareFor,
  getStrikeHotGauge,
} from "./nextTableRules.js";
import tableCopy from "../copy/table.js";
import { fill } from "../locale.js";

/**
 * 9-f (게임성 9차 후보, 2026-11-30): the one 「다음 문턱」 the HUD can show.
 * The rules read a handful of heats and multipliers -- the OVERCLOCK chain's
 * ×4/×32 (or, from RULES_MARK 12, a heartbeat of HOT_CASH_BPM), the record's
 * ×32, the half and quarter 사람 피해 at ×32 and ×64, the audit's heat 40,
 * STRIKE's hotter cap at 60, the stance's charge of 70 -- and the table drew
 * almost none of them. This reads, for the rules on this table only, the
 * nearest one still ahead on each meter.
 *
 * Display only: every number is the rules' own constant, read and never
 * written, so a season played with it on or off plays the same
 * (check:pressure and check:endings read none of this file).
 *
 * Drawn as one tick on the heat bar with a flag under it (9-f 3안, the
 * user's pick of 2026-11-30), a tick at the charge on LOCK's bar and the
 * chain's beat after the pulse (NextThreshold.jsx).
 */

/** The lowest heat whose multiplier (`getMultiplier`, as the HUD prints it) is `multiplier` or more. */
export function heatForMultiplier(multiplier) {
  for (let tenth = 0; tenth <= GAUGE_MAX * 10; tenth += 1) {
    if (getMultiplier(tenth / 10) >= multiplier) return tenth / 10;
  }
  return GAUGE_MAX;
}

const say = () => tableCopy.threshold;

/**
 * Every threshold of the heat meter this table plays, as `{ id, heat, multiplier }`
 * (multiplier null for a heat rule). `rules` is the table's rule Set
 * (`getTableRules`), `audit` the meters' audit reading (null: not counted
 * here), `card` the staked card.
 */
export function listHeatThresholds({ rules, run = null, win, audit = null, card = null }) {
  const out = [];
  const story = run?.story === true;
  const practice = Boolean(run?.practice);
  // Each says when the rule counts a heat as reached, as the rule reads it: the multiplier as printed, the audit's rounded heat, STRIKE's raw one.
  const byMultiplier = (id, multiplier) => out.push({ id, heat: heatForMultiplier(multiplier), multiplier, reached: (gauge) => getMultiplier(gauge) >= multiplier });
  if (rules?.has?.("overclock") && !isMarkTwelveOn(rules)) byMultiplier("chain", getHotCashMultiplier(rules));
  if (!practice && isMarkElevenOn()) byMultiplier("record", CLUE_CASH_MULTIPLIER);
  if (!practice && isMarkThirteenOn() && (Number(card?.effect?.humanCost) || 0) > 0) {
    byMultiplier("harmHalf", SKILL_HARM_MULTIPLIER);
    if (quartersSkilledHarm(undefined, story)) byMultiplier("harmQuarter", SKILL_HARM_QUARTER);
  }
  // The audit's line of 40 only before RULES_MARK 9 (G35 counts how smooth the cashes run instead: tableMeters.js `auditBand`).
  if (audit && audit.smooth === undefined) out.push({ id: "audit", heat: AUDIT_HEAT, multiplier: null, reached: (gauge) => Math.round(gauge) >= AUDIT_HEAT });
  if (isNextOn(rules) && rules?.has?.("lock") && rules?.has?.("stance") && win?.focusMode === "strike") {
    // 12-c (RULES_MARK 22): the line STRIKE's hot cap opens at under the table's rules.
    const strikeHeat = getStrikeHotGauge(rules);
    out.push({ id: "strike", heat: strikeHeat, multiplier: null, reached: (gauge) => gauge >= strikeHeat });
  }
  return out;
}

/**
 * The next threshold ahead of the heat now: the lowest one the rules do not
 * yet count as reached at `gauge`, with every rule that stands at it (`ids`,
 * the record and the half harm both sit at ×32). `gap` is the heat still to
 * climb (1 at least), `inReach` whether the next push's top (`nextHigh`)
 * reaches it, `sure` whether its least step (`nextLow`) does. null when none
 * is ahead.
 */
export function readNextHeatThreshold({ gauge, nextLow = gauge, nextHigh = nextLow, ...table }) {
  // 17-d (RULES_MARK 35): the ×64 line names the share the season reads (1/4 before 35, 1/8 from it).
  const share = { share: skillHarmShareFor(table.run ?? undefined) };
  const now = Number(gauge) || 0;
  const ahead = listHeatThresholds(table).filter((item) => !item.reached(now));
  if (!ahead.length) return null;
  const heat = Math.min(...ahead.map((item) => item.heat));
  const at = ahead.filter((item) => item.heat === heat);
  const multiplier = at.find((item) => item.multiplier)?.multiplier ?? null;
  const ids = at.map((item) => item.id);
  const words = say();
  return {
    heat,
    multiplier,
    ids,
    gap: Math.max(1, Math.ceil(heat - now)),
    inReach: at.some((item) => item.reached(Number(nextHigh) || 0)),
    sure: at.some((item) => item.reached(Number(nextLow) || 0)),
    // STRIKE is the stance's name in every language.
    short: ids.map((id) => (id === "strike" ? "STRIKE" : fill(words.short[id], share))).join("·"),
    long: ids.map((id) => fill(words.long[id], share)).join(" · "),
  };
}

/** The stance's charge (STANCE_CHARGE) ahead of LOCK's focus, or null when the stance is not on or already charged. */
export function readNextCharge({ rules, focus }) {
  if (!rules?.has?.("stance") || !rules?.has?.("lock")) return null;
  const now = Number(focus) || 0;
  return now < STANCE_CHARGE ? { at: STANCE_CHARGE, gap: Math.ceil(STANCE_CHARGE - now) } : null;
}

/**
 * The chain's heartbeat (RULES_MARK 12) ahead of the pulse, or null when the
 * chain reads a multiplier or is not on. `bpm` is the pulse on screen, which
 * the clock's late rise lifts; the chain hears the beat without it
 * (`readCashBpm`), so the gap is read off `cashBpm`, the beat a cash now
 * would be counted at.
 */
export function readNextBeat({ rules, bpm, cashBpm = bpm }) {
  if (!rules?.has?.("overclock") || !isMarkTwelveOn(rules) || typeof bpm !== "number") return null;
  return { at: HOT_CASH_BPM, gap: Math.max(0, HOT_CASH_BPM - (Number(cashBpm) || 0)) };
}

/**
 * Where the flag under the tick hangs: its own `shift` percent of its width
 * left of the tick, so it never leaves the bar. Near the start (under 22) it
 * hangs from the tick to the right, near the end (over 78) to the left, and in
 * between the share of its width matches the tick's share of the bar.
 */
export const FLAG_EDGE = 22;
export function flagAnchor(heat) {
  const at = Math.max(0, Math.min(GAUGE_MAX, Number(heat) || 0));
  if (at < FLAG_EDGE) return { side: "start", shift: 0 };
  if (at > GAUGE_MAX - FLAG_EDGE) return { side: "end", shift: 100 };
  return { side: "middle", shift: Math.round(at) };
}

/**
 * The three the table draws, read at once for the stage (GauntletStage.jsx):
 * `heat` on the heat bar, `charge` on LOCK's bar, `beat` after the pulse.
 * Nothing on a table that is not live or that the story cashes for the player
 * (`auto`, storyAutoCash.js: no push is the player's there), no charge without
 * LOCK, no beat under a sedative (the pulse reads a word there).
 */
export function readThresholds({ live, auto = false, lockOn, sedated, gauge, nextLow, nextHigh, rules, run, win, audit, card, bpm }) {
  if (!live || auto) return { heat: null, charge: null, beat: null };
  return {
    heat: readNextHeatThreshold({ gauge, nextLow, nextHigh, rules, run, win, audit, card }),
    charge: lockOn ? readNextCharge({ rules, focus: win?.focus }) : null,
    beat: sedated ? null : readNextBeat({ rules, bpm, cashBpm: readCashBpm(gauge, win, getHeartbeatBpm) }),
  };
}

// The flag's last words: how far, or that a push may cross or crosses it. Shown and said alike.
export function readTail(threshold) {
  const words = tableCopy.threshold;
  return threshold.sure ? words.reach : threshold.inReach ? words.reachMaybe : fill(words.gap, { gap: threshold.gap });
}
/** The flag as a sentence: the sr-only copy under the flag, and a part of 「지금 상황 듣기」. */
export const sayThreshold = (threshold) => fill(tableCopy.threshold.spoken, { heat: threshold.heat, what: threshold.long, tail: readTail(threshold) });

/**
 * 「지금 상황 듣기」 (key I, tableVoice.js `more`): what the screen shows of
 * this table past the reading row -- 「결재까지 N판」, the next threshold and
 * the start's heat before the first push -- each only where the table shows
 * it, so a phone on its side that folds them away still says them.
 */
export function statusMore(threshold, { steps } = {}, win = {}) {
  const parts = [];
  if (steps && !steps.sign) parts.push(fill(tableCopy.stage.toSign, steps));
  if (threshold) parts.push(sayThreshold(threshold));
  if (!win.pushes && win.startHeat > 0) parts.push(fill(tableCopy.stage.startHeatLabel, { start: win.startHeat, heat: Math.round(win.gauge) }));
  return parts.join(" · ");
}
