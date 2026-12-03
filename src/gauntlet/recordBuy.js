import { CASE_SEQUENCE } from "../gameCases.js";
import { runPlaysTwentyEight } from "./nextTableRules.js";

/**
 * 14-b 「쌓인 금고를 쓸 곳」 (게임성 14차, the user's Q14-2 (1) and 화면 2안 of
 * 2026-12-03; RULES_MARK 28): the act card of acts 2 to 8 is a KD은행 slip
 * (ActRecordSlip.jsx). Once an act, the vault buys one record the act just
 * closed left shut, the player's choice of them. Its price is the act's vault
 * a case -- what the vault grew by over the act, over the act's closed cases
 * -- times RECORD_BUY_RATE, rounded to the hundred and never under
 * RECORD_BUY_LEAST. Reading a record open at the table costs nothing; this is
 * dearer on purpose, so the reading hand keeps its share.
 *
 * A bought record is a record: it goes into the season's `discoveredClues`
 * (marked `bought` with the act card that sold it), which the ending's record
 * doors and the authority counts read (gameLogic.js). It moves no resource:
 * a case opens on the hand its route deals (settlementRecheck.js
 * `recheckOpeningRoute`), so the table's +2 공정함 −1 피로 of a record read
 * open stays with the table.
 *
 * The money goes the way C9's draft goes: the case on the table has opened
 * (its snapshot holds the vault the case before closed on), the run carries
 * the buy (`recordBuy`, gauntletEngine.js `buyActRecord`) and the case's first
 * decision logs it (useChoiceCommit), so the chain recheck lets the vault be
 * down by its cost (chainRecheck.js `draftSpend`). Never in story mode, in a
 * replay, or on a season stamped before 28.
 */
export const RECORD_BUY_RATE = 2;
export const RECORD_BUY_LEAST = 10_000;
/** The most a buy is taken at: far over any act's vault a case. */
export const RECORD_BUY_MOST = 2_000_000;

/** The cases that open acts 1 to 8; the card of each from the second sells a record of the act before it. */
export const ACT_OPENERS = Object.freeze(["case01", "case08", "case13", "case19", "case25", "case31", "case37", "case43"]);

/** The cases of the act the act card of `opener` closes, or [] for a case that opens no act after the first. */
export function closedActCases(opener) {
  const at = ACT_OPENERS.indexOf(opener);
  if (at < 1) return [];
  return CASE_SEQUENCE.slice(CASE_SEQUENCE.indexOf(ACT_OPENERS[at - 1]), CASE_SEQUENCE.indexOf(opener));
}

const vaultOf = (summary) => Math.max(0, Number(summary?.gauntlet?.vault) || 0);
const idOf = (clue) => (typeof clue === "string" ? clue : clue?.id);

/** The price of the act's record: its vault a case × RECORD_BUY_RATE, to the hundred, RECORD_BUY_LEAST at least. Null with no closed case in it. */
export function recordPrice(opener, caseResults = {}) {
  const cases = closedActCases(opener);
  const closed = cases.filter((caseId) => caseResults?.[caseId]);
  if (!closed.length) return null;
  const before = CASE_SEQUENCE[CASE_SEQUENCE.indexOf(cases[0]) - 1];
  const gained = vaultOf(caseResults[closed.at(-1)]) - vaultOf(caseResults[before]);
  const perCase = Math.max(0, Math.round(gained / closed.length / 100) * 100);
  return { perCase, cost: Math.min(RECORD_BUY_MOST, Math.max(RECORD_BUY_LEAST, perCase * RECORD_BUY_RATE)) };
}

/** Whether the act card of `opener` has sold its record this season. */
export const boughtAt = (opener, discoveredClues = []) => discoveredClues.some((clue) => clue?.bought === opener);

/**
 * What the act card of `opener` offers, or null: `shut` the act's records not
 * yet opened (each `{ caseId, clue }`, in the season's order), the price and
 * the vault before and after. `clueOf(caseId)` is the record a case hides
 * (gameLogic.js `getDiscoveryClue`, handed in so this file stays out of it).
 */
export function readRecordOffer({ opener, caseResults = {}, discoveredClues = [], run = null, clueOf }) {
  if (!run || run.story || run.practice || !runPlaysTwentyEight(run) || boughtAt(opener, discoveredClues)) return null;
  const opened = new Set(discoveredClues.map(idOf));
  const shut = closedActCases(opener)
    .filter((caseId) => caseResults?.[caseId])
    .map((caseId) => ({ caseId, clue: clueOf(caseId) }))
    .filter(({ clue }) => clue && !opened.has(clue.id));
  const price = recordPrice(opener, caseResults);
  if (!shut.length || !price) return null;
  const vault = Math.max(0, Number(run.vault) || 0);
  return { opener, shut, perCase: price.perCase, cost: price.cost, vault, after: vault - price.cost, afford: vault >= price.cost };
}

/** A buy as the run and the case's first log entry carry it, or null for anything else. */
export function normalizeRecordBuy(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { act, caseId, cost } = value;
  if (!ACT_OPENERS.includes(act) || act === ACT_OPENERS[0] || !closedActCases(act).includes(caseId)) return null;
  if (!Number.isSafeInteger(cost) || cost < RECORD_BUY_LEAST || cost > RECORD_BUY_MOST || cost % 100 !== 0) return null;
  return { act, caseId, cost };
}

/** The buy of `caseId`'s record off `offer`, or null when the offer does not hold it or the vault cannot pay. */
export function pickRecord(offer, caseId) {
  const shut = offer?.shut.find((item) => item.caseId === caseId);
  if (!shut || !offer.afford) return null;
  return { buy: { act: offer.opener, caseId, cost: offer.cost }, clue: { ...shut.clue, bought: offer.opener } };
}
