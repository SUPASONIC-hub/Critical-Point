import { CASE_STAMPS_KEY, DEVICE_RECORD_WRITTEN_EVENT, readStoredValue, writeStoredValue } from "./appConfig.js";

/**
 * 10-e (게임성 10차, 1안, the user's pick of 2026-12-01): three stamps a case
 * can leave on this device, for a player with no hall of fame to reach --
 * 「사람 피해 0」 (no 사람 피해 added in the case), 「BUST 없이」 (every table
 * of the case closed without a BUST) and 「×32 이상」 (a table cashed at ×32
 * or more). Three leanings, not one right road: people, care, nerve.
 *
 * Display only. Read off the case's own log when it closes (useChoiceCommit),
 * never written into the save, the log, a case summary or a ranking row, and
 * nothing the server checks reads them. A case played in story mode leaves
 * none (its far wall makes 「BUST 없이」 a given).
 *
 * Stored as `{ v: 1, cases: { case01: "pcx" } }`, one letter a stamp, under a
 * device key of its own, as personalBests.js keeps its bests: once earned a
 * stamp stays, a case played again only adds. NEW GAME+ keeps them (a season
 * replayed is the point); 초기화 clears them (runStorageReset.js); the online
 * save carries them beside the run and a restore takes the union
 * (cloudDeviceRecords.js). A save slot is the run's and leaves them as they are.
 */
export const STAMP_IDS = Object.freeze(["people", "clean", "bold"]);
const LETTER = Object.freeze({ people: "p", clean: "c", bold: "x" });
/** The multiplier 「×32 이상」 asks for: the record's and the half harm's line (nextThreshold.js). */
export const BOLD_STAMP_MULTIPLIER = 32;
const CASE_ID = /^[a-z0-9-]{1,24}$/;
const CASES_KEPT = 80;

const isPlainObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** A stamp string as its ids, in STAMP_IDS order; anything else is dropped. */
export function stampsOf(value) {
  const text = typeof value === "string" ? value : "";
  return STAMP_IDS.filter((id) => text.includes(LETTER[id]));
}

const encode = (ids) => STAMP_IDS.filter((id) => ids.includes(id)).map((id) => LETTER[id]).join("");

/** The stored record as `{ caseId: [ids] }`, the damaged parts left out. */
export function normalizeCaseStamps(value) {
  const cases = isPlainObject(value) && isPlainObject(value.cases) ? value.cases : {};
  return Object.fromEntries(
    Object.entries(cases)
      .filter(([caseId]) => CASE_ID.test(caseId))
      .map(([caseId, text]) => [caseId, stampsOf(text)])
      .filter(([, ids]) => ids.length > 0)
      .slice(0, CASES_KEPT),
  );
}

/** `{ caseId: [ids] }` as it is stored, or null when there are none. */
export function serializeCaseStamps(stamps) {
  const cases = Object.fromEntries(Object.entries(stamps).map(([caseId, ids]) => [caseId, encode(ids)]).filter(([, text]) => text));
  return Object.keys(cases).length ? { v: 1, cases } : null;
}

/** Two records as one: a stamp either holds is kept. Null when neither holds any. */
export function mergeCaseStamps(localValue, remoteValue) {
  const local = normalizeCaseStamps(localValue);
  const remote = normalizeCaseStamps(remoteValue);
  const merged = { ...local };
  for (const [caseId, ids] of Object.entries(remote)) merged[caseId] = [...new Set([...(merged[caseId] ?? []), ...ids])];
  return serializeCaseStamps(merged);
}

/** Every case's stamps on this device, as `{ caseId: [ids] }`. */
export function readCaseStamps() {
  try {
    return normalizeCaseStamps(JSON.parse(readStoredValue(CASE_STAMPS_KEY, "null")));
  } catch {
    return {};
  }
}

/**
 * The stamps a closed case's log earns: the table entries only (`threshold`),
 * a case with no table earns none. `assistStory` (story mode) earns none.
 */
export function earnedStamps(log, { assistStory = false } = {}) {
  const tables = (Array.isArray(log) ? log : []).filter((entry) => isPlainObject(entry?.threshold));
  if (assistStory || tables.length === 0) return [];
  const harm = (Array.isArray(log) ? log : []).reduce((sum, entry) => {
    const delta = (Number(entry?.resourcesAfter?.humanCost) || 0) - (Number(entry?.resourcesBefore?.humanCost) || 0);
    return sum + Math.max(0, delta);
  }, 0);
  const earned = [];
  if (harm === 0) earned.push("people");
  if (tables.every((entry) => !entry.threshold.busted)) earned.push("clean");
  if (tables.some((entry) => !entry.threshold.busted && (Number(entry.threshold.potMultiplier) || 0) >= BOLD_STAMP_MULTIPLIER)) earned.push("bold");
  return earned;
}

/**
 * Adds what the case's log earns to the device's stamps and returns the ones
 * that are new. A refused write keeps nothing and returns none.
 */
export function awardCaseStamps(caseId, log, options) {
  if (!CASE_ID.test(String(caseId ?? ""))) return [];
  const earned = earnedStamps(log, options);
  const stamps = readCaseStamps();
  const had = stamps[caseId] ?? [];
  const fresh = earned.filter((id) => !had.includes(id));
  if (fresh.length === 0) return [];
  stamps[caseId] = [...had, ...fresh];
  if (!writeStoredValue(CASE_STAMPS_KEY, JSON.stringify(serializeCaseStamps(stamps)))) return [];
  // The online save notes a newer device record (cloudSave.js), as the side cases' marks do.
  try {
    globalThis.dispatchEvent?.(new CustomEvent(DEVICE_RECORD_WRITTEN_EVENT, { detail: { key: CASE_STAMPS_KEY } }));
  } catch {
    // No event in this environment: the next save write carries it.
  }
  return fresh;
}
