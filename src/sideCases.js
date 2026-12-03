/**
 * The stories between the season's cases (E-11 side cases; 「번외 사건」 until
 * 2026-12-01): what the shell and the report need to know about them, in the
 * entry chunk and small. The run itself -- the table, the record writes -- is
 * state/sideRun.js, in the runtime's chunk, and the screen that plays it is
 * screens/SideCaseScreen.jsx, a chunk of its own.
 *
 * Since 12-01 each is a link of the story (src/nodes/sidePacks.js): the
 * report of the case it follows leads into it (`storyLinkAfter`) and its
 * ending leads on to the next case (`caseAfterStoryLink`). Since 12-03 it
 * plays on the season's KD은행 계좌 and its close moves what it won or lost
 * into the season's vault, once (gauntlet/sideCarry.js). What it still never
 * touches: the rest of the season save, NEW GAME+ and its memory, the season
 * record, the past picks, the local ranking, the settled-window log and the
 * telemetry queue (Q3 (1): the score and the ranking are the season's). It keeps one key
 * of its own, `SIDE_CASES_KEY`, unchanged, so a record written before 12-01
 * reads as it did:
 *
 *   { "side01": { "closedAt": "2026-12-..", "outcomeChoiceId": "s1_after_warm", "inProgress": null } }
 *
 * `inProgress` is the run under way (`{ nodeId, resources, log, run }`), or null.
 * The online save (cloudSave.js) carries the completion marks of that key and
 * no more (state/sideMarks.js). A run in progress stays on its device.
 */
import { readStoredValue, SIDE_CASES_KEY } from "./appConfig.js";
import { CASE_SEQUENCE } from "./gameCases.js";
import { SIDE_CASES } from "./nodes/sidePacks.js";

export { SIDE_CASES, SIDE_CASES_KEY };

/** A side case's id: `side` and two digits. Never `caseNN`, which the server reads as a season case. */
const SIDE_CASE_ID_PATTERN = /^side\d{2}$/;

export function isSideCaseId(caseId) {
  return typeof caseId === "string" && SIDE_CASE_ID_PATTERN.test(caseId);
}

/** The season case a story between cases follows (`unlockAfter`): `case17` for 사건 17-1. */
function caseBefore(sideCase) {
  return typeof sideCase?.unlockAfter === "string" ? sideCase.unlockAfter : null;
}

/**
 * The season case played after a story between cases: the one after the case
 * it follows in `CASE_SEQUENCE` (사건 17-1 → `case18`), or null.
 */
export function caseAfterStoryLink(sideCase) {
  const before = caseBefore(sideCase);
  if (!before) return null;
  const at = CASE_SEQUENCE.indexOf(before);
  return at >= 0 ? (CASE_SEQUENCE[at + 1] ?? null) : null;
}

/**
 * 12-01 (Q2 (1), Q4 (1)): the story the report of `caseId` leads into before
 * the next season case -- the one that follows it (`unlockAfter`) and is not
 * closed on this device -- or null, and the report leads on to the next case
 * as before. `resumable` when a run of it is under way.
 */
export function storyLinkAfter(caseId, { cases = SIDE_CASES, record = null } = {}) {
  if (!caseId) return null;
  const sideCase = cases.find((entry) => caseBefore(entry) === caseId);
  if (!sideCase) return null;
  const marks = record ?? readSideRecord();
  if (marks[sideCase.id]?.closedAt) return null;
  return { ...sideCase, resumable: Boolean(marks[sideCase.id]?.inProgress) };
}

/**
 * 게임성 10차 10-a (12-01, 3안): who hands the next draft's handed card over
 * after each story (relics.js `HANDED_BY` is the season's three). A person of
 * that story, said in the page's language (`speakerName`); the card, its tool
 * and the draft's seed are the engine's as before, so only the name changes.
 */
export const SIDE_GIVERS = Object.freeze({
  side10: "변정순",
  side03: "강태민",
  side04: "오민정",
  side01: "반재욱",
  side02: "임소율",
  side05: "문하준",
  side06: "송하율",
  side07: "한지우",
  side08: "비노드 타파",
  side09: "아이굴 세리코바",
  side11: "한서윤",
});

/**
 * 10-a: the story played just before the season case `caseId` in this run --
 * the one between it and the case before, closed on this device after that
 * case closed (`completedAt` of its row) -- as `{ id, label, outcomeChoiceId,
 * giver }`, or null. The case's first briefing carries a line about its ending
 * (SceneBriefing.jsx) and its first draft the story's person
 * (RelicDraft.jsx). Read only; a story closed in an earlier season, or before
 * the case it follows was closed again, is not this run's.
 */
export function storyJustClosedBefore(caseId, { caseResults = {}, cases = SIDE_CASES, record = null } = {}) {
  if (!caseId) return null;
  const sideCase = cases.find((entry) => caseAfterStoryLink(entry) === caseId);
  if (!sideCase) return null;
  const mark = (record ?? readSideRecord())[sideCase.id];
  const before = caseResults?.[caseBefore(sideCase)];
  const closedAt = Date.parse(mark?.closedAt ?? "");
  const caseClosedAt = Date.parse(before?.completedAt ?? "");
  if (!mark?.outcomeChoiceId || !Number.isFinite(closedAt) || !Number.isFinite(caseClosedAt) || closedAt < caseClosedAt) return null;
  return { id: sideCase.id, label: sideCase.label, outcomeChoiceId: mark.outcomeChoiceId, giver: SIDE_GIVERS[sideCase.id] ?? null };
}

// A side case asked for from a case report: the start screen opens it when it
// mounts (IntroScreen reads it with peekRequestedSideCase, a pure read for its
// state's first value, and clears it with requestSideCase(null) after mounting).
let requestedSideCase = null;
export function requestSideCase(caseId) {
  requestedSideCase = isSideCaseId(caseId) ? caseId : null;
}
export function peekRequestedSideCase() {
  return requestedSideCase;
}

const isRecord = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** The record as this build reads it: side ids only, each with its three fields. */
export function normalizeSideRecord(value) {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value)
      .filter(([caseId, entry]) => isSideCaseId(caseId) && isRecord(entry))
      .map(([caseId, entry]) => [
        caseId,
        {
          closedAt: typeof entry.closedAt === "string" && entry.closedAt ? entry.closedAt : null,
          outcomeChoiceId: typeof entry.outcomeChoiceId === "string" && entry.outcomeChoiceId ? entry.outcomeChoiceId : null,
          inProgress: isRecord(entry.inProgress) ? entry.inProgress : null,
        },
      ]),
  );
}

export function readSideRecord() {
  try {
    return normalizeSideRecord(JSON.parse(readStoredValue(SIDE_CASES_KEY, "null")));
  } catch {
    return {};
  }
}
