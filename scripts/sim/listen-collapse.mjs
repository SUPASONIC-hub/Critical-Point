import { CASE_SEQUENCE } from "../../src/gameCases.js";
import { readCollapseGate, readCollapseTally } from "../../src/seasonStanding.js";
import { actOf } from "./round-eleven.mjs";

/**
 * 게임성 21차 21-d (cp-archive 메모-20261209 21차-후보.md, 결정 Q21-d (1)):
 * the listening money hand's collapse, split. check:endings' paired line
 * (Q7) says how often that hand collapses (38.8% on both seeds at RULES_MARK
 * 37); this says when and through what: the door, the act the season went
 * over the gate in and the act it stayed over from, early or late, and the
 * collapsed seasons beside the hand's standing ones -- harm a case, the
 * cards that cost people, BUSTs and the longest BUST chain, the audit and
 * CASCADE. Report only: nothing here plays, draws, asserts or writes.
 */

/** Acts counted early: the prologues (0) to 4막. 5막 to the finale are late. */
export const EARLY_LAST_ACT = 4;

const ACTS = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const orderOf = (caseId) => {
  const at = CASE_SEQUENCE.indexOf(caseId);
  return at < 0 ? CASE_SEQUENCE.length : at;
};

/** A season's closed cases in season order, as [caseId, summary]. */
const closedInOrder = (caseResults = {}) =>
  Object.entries(caseResults ?? {})
    .filter(([, summary]) => Boolean(summary))
    .sort(([a], [b]) => orderOf(a) - orderOf(b));

/**
 * Where a season stood against the collapse gate after each case: the
 * season's tally so far (`readCollapseTally`) at the gate (`readCollapseGate`),
 * with the table's harm at that case's close, as the closing ruling reads the
 * table's harm at the season's end. Returns the acts whose last closed case
 * stood over the gate (`over`, the season's line act by act: an act's
 * mean over few cases swings, so the prologues' first case alone is not
 * read as the turn), and the act of the case from which the season stayed
 * over to its last case (`since`; null if it did not end over).
 */
export function collapseActs(caseResults = {}) {
  const cases = closedInOrder(caseResults);
  const summaries = [];
  const closes = {};
  let since = null;
  for (const [caseId, summary] of cases) {
    summaries.push(summary);
    const { cause } = readCollapseGate({ ...readCollapseTally(summaries), resources: summary.finalResources ?? {} });
    closes[actOf(caseId)] = Boolean(cause);
    since = cause ? (since ?? actOf(caseId)) : null;
  }
  const over = Object.entries(closes).filter(([, isOver]) => isOver).map(([act]) => Number(act));
  return { over, since };
}

/** The longest run of cases in a row that each closed on at least one BUST. */
export function longestBustRun(caseResults = {}) {
  let run = 0;
  let longest = 0;
  for (const [, summary] of closedInOrder(caseResults)) {
    run = (Number(summary.pushRecord?.busts) || 0) > 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  return longest;
}

/** The choices a season made that cost people: entries of its case logs (one a scene answered) whose applied effect has humanCost above 0. */
export function harmCards(caseLogs = {}) {
  return Object.values(caseLogs ?? {}).reduce((sum, log) => sum + (Array.isArray(log) ? log.filter((entry) => (Number(entry?.effect?.humanCost) || 0) > 0).length : 0), 0);
}

const newSide = () => ({ seasons: 0, harm: 0, harmCards: 0, busts: 0, bustRun: 0, caught: 0, cascadeBusts: 0 });

/** An empty split: the seasons, the collapses by door and by act, and the two sides' sums. */
export const newListenCollapse = () => ({ seasons: 0, doors: {}, over: {}, since: {}, under: 0, collapsed: newSide(), standing: newSide() });

/** Adds one season `playSeason` returned (the listening money hand's, in the paired run). */
export function addListenCollapse(split, season) {
  split.seasons += 1;
  const collapsed = season?.ending?.id === "collapse";
  const side = collapsed ? split.collapsed : split.standing;
  const strain = season?.strain ?? {};
  side.seasons += 1;
  side.harm += (Number(strain.seasonHumanCost) || 0) / Math.max(1, Number(strain.casesPlayed) || 1);
  side.harmCards += harmCards(season?.caseLogs);
  side.busts += Number(strain.seasonBusts) || 0;
  side.bustRun += longestBustRun(season?.caseResults);
  side.caught += Number(season?.audits?.caught) || 0;
  side.cascadeBusts += Number(season?.links?.busts) || 0;
  if (!collapsed) return split;
  const door = season.ending.cause?.id ?? "none";
  split.doors[door] = (split.doors[door] ?? 0) + 1;
  const { over, since } = collapseActs(season.caseResults);
  for (const act of over) split.over[act] = (split.over[act] ?? 0) + 1;
  // A collapse the case-by-case reading does not find over at its last case: counted apart, not in an act.
  if (since === null) split.under += 1;
  else split.since[since] = (split.since[since] ?? 0) + 1;
  return split;
}

const mean = (side, key, digits = 1) => (side.seasons ? (side[key] / side.seasons).toFixed(digits) : "-");
const byAct = (counts) => ACTS.map((act) => counts[act] ?? 0).join("/");

/** The two report lines check:endings prints. */
export function formatListenCollapse(split, seasons = split.seasons) {
  const { collapsed, standing } = split;
  const early = ACTS.filter((act) => act <= EARLY_LAST_ACT).reduce((sum, act) => sum + (split.since[act] ?? 0), 0);
  const late = ACTS.filter((act) => act > EARLY_LAST_ACT).reduce((sum, act) => sum + (split.since[act] ?? 0), 0);
  const percent = seasons ? ((100 * collapsed.seasons) / seasons).toFixed(1) : "-";
  const doors = ["harm", "overreach", "reckless"].map((door) => split.doors[door] ?? 0).join("/");
  return [
    `Listening money collapse, split (21-d, measured, ${collapsed.seasons} of ${seasons} paired seasons, ${percent}%): door harm/overreach/reckless ${doors}; over the gate at the close of act 0~8 ${byAct(split.over)}; over to the end from act 0~8 ${byAct(split.since)} — early (프롤로그~${EARLY_LAST_ACT}막) ${early} / late (${EARLY_LAST_ACT + 1}~8막) ${late}${split.under ? `, not over case by case ${split.under}` : ""}`,
    `Listening money, collapsed / standing (21-d, measured, a season): harm a case ${mean(collapsed, "harm")} / ${mean(standing, "harm")}, choices costing people ${mean(collapsed, "harmCards")} / ${mean(standing, "harmCards")}, BUSTs ${mean(collapsed, "busts")} / ${mean(standing, "busts")}, longest BUST chain (cases) ${mean(collapsed, "bustRun")} / ${mean(standing, "bustRun")}, audit caught ${mean(collapsed, "caught", 2)} / ${mean(standing, "caught", 2)}, CASCADE BUSTs ${mean(collapsed, "cascadeBusts", 2)} / ${mean(standing, "cascadeBusts", 2)}`,
  ];
}
