import { CASE_SEQUENCE } from "../../src/gameCases.js";
import { ACT_DEVICE_CASES, ACT_TWIST_CASES, MERGER_CHIPS } from "../../src/gauntlet/actTwists.js";
import { CASE_RULES } from "../../src/gauntlet/caseRules.js";

/**
 * The pure pieces of the 게임성 15차 15-c measurement (cp-archive 메모-20261203
 * 15차-후보.md): report-near-miss.mjs's case vault lines, printed only with
 * NEAR_MISS_CASE_VAULT=1. 8막 banked 77.8% of 3막 a case, and the act line
 * could not say why; these say it case by case. Read only: nothing here
 * plays, draws or writes.
 */

/** The cases no twist is dealt in on purpose (actTwists.js `ACT_DEVICE_CASES`: 「the rest cases」). */
export const REST_CASES = Object.freeze(["case42", "case45", "case47"]);

/** What a case's board carries on a first season: its own rule, the act's twist, a rest, or nothing. */
export function caseTwistOf(caseId) {
  if (Object.hasOwn(CASE_RULES, caseId)) return `rule:${CASE_RULES[caseId]}`;
  if (Object.hasOwn(ACT_TWIST_CASES, caseId)) return ACT_TWIST_CASES[caseId];
  if (Object.hasOwn(ACT_DEVICE_CASES, caseId)) return ACT_DEVICE_CASES[caseId];
  if (REST_CASES.includes(caseId)) return "rest";
  return "-";
}

/**
 * What each closed case banked: the vault at its close less the vault the case
 * before handed on (actVaultGains' rule, case by case). Returns caseId -> gain.
 */
export function caseVaultGains(caseDynamics = {}, caseResults = {}) {
  const gains = new Map();
  let handedOn = 0;
  for (const caseId of CASE_SEQUENCE) {
    const close = caseDynamics[caseId];
    if (!close) continue;
    const vault = Number(close.vault) || 0;
    gains.set(caseId, vault - handedOn);
    handedOn = vault - (Number(caseResults[caseId]?.covered?.cost) || 0);
  }
  return gains;
}

/** A case's running tally of its windows (`addCaseWindow`) and closes (`addCaseGain`). */
export const newCaseTally = () => ({ windows: 0, chips: 0, scale: 0, cashes: 0, multiplier: 0, pot: 0, closes: 0, gain: 0 });

/** One settled window: its paid chips, the board's chip scale, and on a cash its multiplier and pot. */
export function addCaseWindow(tally, { outcome, chips = 0, multiplier = 0, pot = 0 } = {}, scale = 1) {
  tally.windows += 1;
  tally.chips += Number(chips) || 0;
  tally.scale += Number(scale) || 0;
  if (outcome !== "cash") return tally;
  tally.cashes += 1;
  tally.multiplier += Number(multiplier) || 0;
  tally.pot += Number(pot) || 0;
  return tally;
}

/** One closed case and what it banked. */
export function addCaseGain(tally, gain) {
  tally.closes += 1;
  tally.gain += Number(gain) || 0;
  return tally;
}

/** Tallies summed (an act's cases, or some of them). */
export function sumCaseTallies(tallies = []) {
  const sum = newCaseTally();
  for (const tally of tallies) for (const key of Object.keys(sum)) sum[key] += tally[key] ?? 0;
  return sum;
}

/**
 * The parts a case's vault is made of, as means: windows a case, paid chips a
 * window, the board's chip scale, card chips before it (chips / scale), cash
 * share, multiplier a cash, pot a cash, vault a case. null where nothing counts.
 */
export function caseParts(tally) {
  const per = (part, whole) => (whole ? part / whole : null);
  const chips = per(tally.chips, tally.windows);
  const scale = per(tally.scale, tally.windows);
  return {
    windowsPerCase: per(tally.windows, tally.closes),
    chips,
    scale,
    cardChips: chips === null || !scale ? null : chips / scale,
    cash: per(tally.cashes, tally.windows),
    multiplier: per(tally.multiplier, tally.cashes),
    potPerCash: per(tally.pot, tally.cashes),
    vaultPerCase: per(tally.gain, tally.closes),
  };
}

const fixed = (value, digits) => (value === null || value === undefined ? "-" : value.toFixed(digits));

/** The header over formatCaseVaultRow's lines. */
export const CASE_VAULT_HEADER = [
  "case".padEnd(10),
  "twist".padEnd(18),
  "closes".padStart(6),
  "win/case".padStart(8),
  "chips".padStart(6),
  "scale".padStart(6),
  "card".padStart(6),
  "cash".padStart(6),
  "mult".padStart(5),
  "pot/cash".padStart(9),
  "vault/case".padStart(10),
].join(" ");

/** One line: a case (or a group of cases) and its parts. */
export function formatCaseVaultRow(name, twist, tally) {
  const parts = caseParts(tally);
  return [
    String(name).padEnd(10),
    String(twist).padEnd(18),
    String(tally.closes).padStart(6),
    fixed(parts.windowsPerCase, 2).padStart(8),
    fixed(parts.chips, 1).padStart(6),
    fixed(parts.scale, 2).padStart(6),
    fixed(parts.cardChips, 1).padStart(6),
    (parts.cash === null ? "-" : `${(parts.cash * 100).toFixed(1)}%`).padStart(6),
    fixed(parts.multiplier, 2).padStart(5),
    fixed(parts.potPerCash, 0).padStart(9),
    fixed(parts.vaultPerCase, 0).padStart(10),
  ].join(" ");
}

/**
 * The three readings of the valley (15-c's causes), 8막 against 3막 a case:
 * as played; 8막 without its rest cases (45, 47); 3막 without the merger's
 * chips (its twist cases' vault over MERGER_CHIPS: the pot is chips-linear,
 * the wall's shift left in). Each is { eight, three, ratio }.
 */
export function valleyReadings(byCase = new Map()) {
  const ids = (act, keep = () => true) => CASE_SEQUENCE.filter((caseId) => act(caseId) && keep(caseId) && byCase.has(caseId));
  const vaultOf = (caseIds, factor = () => 1) => {
    let gain = 0;
    let closes = 0;
    for (const caseId of caseIds) {
      const tally = byCase.get(caseId);
      gain += tally.gain / factor(caseId);
      closes += tally.closes;
    }
    return closes ? gain / closes : null;
  };
  const inAct = (from, to) => (caseId) => {
    const at = CASE_SEQUENCE.indexOf(caseId);
    return at >= CASE_SEQUENCE.indexOf(from) && at <= CASE_SEQUENCE.indexOf(to);
  };
  const three = ids(inAct("case13", "case18"));
  const eight = ids(inAct("case43", "final"));
  const reading = (eightValue, threeValue) => ({ eight: eightValue, three: threeValue, ratio: eightValue !== null && threeValue ? eightValue / threeValue : null });
  const threeAsPlayed = vaultOf(three);
  const unmerged = vaultOf(three, (caseId) => (ACT_TWIST_CASES[caseId] === "merger" && !Object.hasOwn(CASE_RULES, caseId) ? MERGER_CHIPS : 1));
  const eightAsPlayed = vaultOf(eight);
  const eightNoRest = vaultOf(eight.filter((caseId) => !REST_CASES.includes(caseId)));
  return {
    asPlayed: reading(eightAsPlayed, threeAsPlayed),
    noRest: reading(eightNoRest, threeAsPlayed),
    unmerged: reading(eightAsPlayed, unmerged),
    both: reading(eightNoRest, unmerged),
  };
}
