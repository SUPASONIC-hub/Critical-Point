import { getMultiplier, GAUGE_MAX, STANCE_CHARGE } from "./gauntletEngine.js";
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
  SKILL_HARM_MULTIPLIER,
  SKILL_HARM_QUARTER,
  STRIKE_HOT_GAUGE,
} from "./nextTableRules.js";
import tableCopy from "../copy/table.js";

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
  const byMultiplier = (id, multiplier) => out.push({ id, heat: heatForMultiplier(multiplier), multiplier });
  if (rules?.has?.("overclock") && !isMarkTwelveOn(rules)) byMultiplier("chain", getHotCashMultiplier(rules));
  if (!practice && isMarkElevenOn()) byMultiplier("record", CLUE_CASH_MULTIPLIER);
  if (!practice && isMarkThirteenOn() && (Number(card?.effect?.humanCost) || 0) > 0) {
    byMultiplier("harmHalf", SKILL_HARM_MULTIPLIER);
    if (quartersSkilledHarm(undefined, story)) byMultiplier("harmQuarter", SKILL_HARM_QUARTER);
  }
  if (audit) out.push({ id: "audit", heat: AUDIT_HEAT, multiplier: null });
  if (isNextOn(rules) && rules?.has?.("lock") && rules?.has?.("stance") && win?.focusMode === "strike") {
    out.push({ id: "strike", heat: STRIKE_HOT_GAUGE, multiplier: null });
  }
  return out;
}

/**
 * The next threshold ahead of the heat now: the lowest heat over `gauge`,
 * with every rule that stands at it (`ids`, the record and the half harm both
 * sit at ×32). `gap` is the heat still to climb, `inReach` whether the next
 * push's top (`nextHigh`) reaches it. null when none is ahead.
 */
export function readNextHeatThreshold({ gauge, nextHigh = gauge, ...table }) {
  const ahead = listHeatThresholds(table).filter((item) => item.heat > (Number(gauge) || 0));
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
    gap: Math.max(0, Math.ceil(heat - (Number(gauge) || 0))),
    inReach: (Number(nextHigh) || 0) >= heat,
    // STRIKE is the stance's name in every language.
    short: ids.map((id) => (id === "strike" ? "STRIKE" : words.short[id])).join("·"),
    long: ids.map((id) => words.long[id]).join(" · "),
  };
}

/** The stance's charge (STANCE_CHARGE) ahead of LOCK's focus, or null when the stance is not on or already charged. */
export function readNextCharge({ rules, focus }) {
  if (!rules?.has?.("stance") || !rules?.has?.("lock")) return null;
  const now = Number(focus) || 0;
  return now < STANCE_CHARGE ? { at: STANCE_CHARGE, gap: Math.ceil(STANCE_CHARGE - now) } : null;
}

/** The chain's heartbeat (RULES_MARK 12) ahead of the pulse, or null when the chain reads a multiplier or is not on. */
export function readNextBeat({ rules, bpm }) {
  if (!rules?.has?.("overclock") || !isMarkTwelveOn(rules) || typeof bpm !== "number") return null;
  return bpm < HOT_CASH_BPM ? { at: HOT_CASH_BPM, gap: HOT_CASH_BPM - bpm } : { at: HOT_CASH_BPM, gap: 0 };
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
 * Nothing on a table that is not live, no charge without LOCK, no beat under
 * a sedative (the pulse reads a word there).
 */
export function readThresholds({ live, lockOn, sedated, gauge, nextHigh, rules, run, win, audit, card, bpm }) {
  if (!live) return { heat: null, charge: null, beat: null };
  return {
    heat: readNextHeatThreshold({ gauge, nextHigh, rules, run, win, audit, card }),
    charge: lockOn ? readNextCharge({ rules, focus: win?.focus }) : null,
    beat: sedated ? null : readNextBeat({ rules, bpm }),
  };
}
