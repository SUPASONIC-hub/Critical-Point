/**
 * 재방문 동선 (2026-11-30, 사용자 「전부 1」; cp-archive 메모-20261130
 * 결정-재방문동선): what a page load does with a run under way, and the three
 * steps of a return the funnel counts.
 *
 * Q1. A run left 30 minutes ago or more, or on an earlier day in Seoul, opens
 * on the start screen, not straight into the scene: the shell writes it back as
 * a paused save first, exactly what 「저장하고 나가기」 leaves (`started: false`,
 * `paused: true`, the table's window kept as `suspended` by the page that
 * went away, useWindowSuspension). 이어하기 then resumes it in one press, with
 * the scene clock started again from the press (AppContent's createResumedSave),
 * so no table time passes on the start screen. A reload inside 30 minutes on
 * the same day goes straight back in, as before.
 *
 * "Last play" is the save's own `savedAt`: the runtime writes it on each
 * choice and when the page is hidden or goes away. A save without one, or
 * with one from the future (a clock moved back), is not a return. A story
 * between cases (사건 17-1, screens/SideCaseScreen.jsx) never writes the
 * season save, so it stamps `LAST_PLAY_KEY` instead, as it opens, at each
 * step and when the page is hidden or goes away; the later of the two is the
 * last play (#725 리뷰 1, 12-02: 35 minutes into a story, a reload opened the
 * start screen as a return to the case before it). The shell stamps it too
 * whenever a run's page is hidden (AppContent `useReturnOnShow`, #725 리뷰 3):
 * a phone reading a scene writes no save as it goes to another app. That
 * handler also sends a tab come back to after 30 minutes to the start screen,
 * as a page load would (리뷰 4).
 *
 * Funnel (scripts/report-funnel.mjs): a tally in this device's storage of the
 * start screens a return opened (`home`), the 이어하기 presses after them
 * (`resume`, with the milliseconds from the screen to the press), and the
 * message list opened from the start screen (`inbox`). The next case row takes
 * it whole (useChoiceCommit, `summary.returnFlow`) and it starts again: the
 * server keeps the summary as any object under 4,096 bytes, so no migration.
 * Numbers only.
 */
import { LAST_PLAY_KEY, readStoredValue, removeStoredValue, writeStoredValue } from "./appConfig.js";

export const RETURN_AWAY_MS = 30 * 60 * 1000;
export const RETURN_TALLY_KEY = "critical-point-return-tally-v1";
/** Press times kept for the row: the newest few, which is all a day's returns make. */
const RESUME_TIMES_KEPT = 5;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** A moment (ms) as its day in Seoul, YYYY-MM-DD. */
export function kstDay(ms) {
  return new Date(ms + KST_OFFSET_MS).toISOString().slice(0, 10);
}

/** A story between cases was just played, or a run's page left or hidden: the moment, for `lastPlayedAt`. */
export function noteLastPlay(now = Date.now()) {
  return writeStoredValue(LAST_PLAY_KEY, new Date(now).toISOString());
}

/**
 * When the run was last played, in ms: the save's own `savedAt`, or a story's
 * stamp after it. Null for a save without a time that reads.
 */
export function lastPlayedAt(saved) {
  const at = Date.parse(saved?.savedAt ?? "");
  if (!Number.isFinite(at)) return null;
  const story = Date.parse(readStoredValue(LAST_PLAY_KEY, "") ?? "");
  return Number.isFinite(story) && story > at ? story : at;
}

/** Whether a run last written at `savedAt` is being come back to: 30 minutes on, or another day in Seoul. */
export function isAwayReturn(savedAt, now = Date.now()) {
  const at = lastPlayedAt({ savedAt });
  if (at === null || at > now) return false;
  return now - at >= RETURN_AWAY_MS || kstDay(at) !== kstDay(now);
}

/**
 * Whether a page load with this save opens on the start screen instead of the
 * scene (Q1): a run under way, come back to. `direct` is any of the shell's
 * reasons to open the runtime at once (a replay link, the recovery centre, an
 * error to show, telemetry waiting, the debug tools), which keep their way in.
 */
export function opensHomeOnReturn(saved, { now = Date.now(), direct = false } = {}) {
  return Boolean(saved?.started) && !direct && isAwayReturn(saved.savedAt, now);
}

/** The save as 「저장하고 나가기」 leaves it: everything kept, the run paused. */
export function pausedForHome(saved) {
  return { ...saved, started: false, paused: true };
}

/**
 * How long ago the run was left, in `words` ({ minutes, hours, days, now }
 * with `{n}`, and `day` for one day where it differs): under a minute "now", then minutes, hours, days. Empty for no time.
 */
export function awayText(words, savedAt, now = Date.now()) {
  const at = lastPlayedAt({ savedAt });
  if (at === null || !words) return "";
  const gone = Math.max(0, now - at);
  const say = (template, n) => String(template ?? "").replace("{n}", String(n));
  if (gone < MINUTE) return words.now ?? "";
  if (gone < HOUR) return say(words.minutes, Math.floor(gone / MINUTE));
  if (gone < DAY) return say(words.hours, Math.floor(gone / HOUR));
  const days = Math.floor(gone / DAY);
  // One day in the singular where the language has one (en "1 day").
  return say(days === 1 && words.day ? words.day : words.days, days);
}

const count = (value) => (Number.isInteger(value) && value > 0 ? value : 0);

function readTally() {
  try {
    const tally = JSON.parse(readStoredValue(RETURN_TALLY_KEY, "null") ?? "null");
    if (!tally || typeof tally !== "object" || Array.isArray(tally)) return null;
    return {
      home: count(tally.home),
      resume: count(tally.resume),
      resumeMs: Array.isArray(tally.resumeMs) ? tally.resumeMs.filter((ms) => Number.isInteger(ms) && ms >= 0).slice(-RESUME_TIMES_KEPT) : [],
      inbox: count(tally.inbox),
    };
  } catch {
    return null;
  }
}

function addToTally(change) {
  const tally = readTally() ?? { home: 0, resume: 0, resumeMs: [], inbox: 0 };
  writeStoredValue(RETURN_TALLY_KEY, JSON.stringify(change(tally)));
}

// When this page showed a return's start screen: the press is timed from it.
let homeShownAt = null;

/**
 * The return this tab has already counted, in sessionStorage as `{ savedAt, at }`:
 * the start screen a return opened is written back with the save's own `savedAt`
 * (pausedForHome), so a reload, a language switch or coming back from 오늘의 1면's
 * page would read as the same return again. Counted once, and timed from its first screen.
 */
export const RETURN_SHOWN_SESSION_KEY = "critical-point-return-shown-v1";

function readShown() {
  try {
    const shown = JSON.parse(globalThis.sessionStorage?.getItem(RETURN_SHOWN_SESSION_KEY) ?? "null");
    return shown && typeof shown.savedAt === "string" && Number.isFinite(shown.at) ? shown : null;
  } catch {
    return null;
  }
}

function writeShown(savedAt, at) {
  try {
    globalThis.sessionStorage?.setItem(RETURN_SHOWN_SESSION_KEY, JSON.stringify({ savedAt, at }));
  } catch {
    // No storage: each page counts its own screen, as before.
  }
}

/** A return opened the start screen (once a page, and once a tab for the same save's `savedAt`). */
export function noteReturnHome(now = Date.now(), savedAt = null) {
  if (homeShownAt !== null) return;
  const shown = typeof savedAt === "string" ? readShown() : null;
  if (shown && shown.savedAt === savedAt) {
    homeShownAt = shown.at;
    return;
  }
  homeShownAt = now;
  if (typeof savedAt === "string") writeShown(savedAt, now);
  addToTally((tally) => ({ ...tally, home: tally.home + 1 }));
}

/** 이어하기 pressed on a return's start screen; a press on any other start screen is not counted. */
export function noteReturnResume(now = Date.now()) {
  if (homeShownAt === null) return;
  const ms = Math.max(0, Math.round(now - homeShownAt));
  homeShownAt = null;
  addToTally((tally) => ({ ...tally, resume: tally.resume + 1, resumeMs: [...tally.resumeMs, ms].slice(-RESUME_TIMES_KEPT) }));
}

/** The message list opened from the start screen. */
export function noteInboxOpened() {
  addToTally((tally) => ({ ...tally, inbox: tally.inbox + 1 }));
}

/** The tally as a case row carries it (`summary.returnFlow`), emptied; null when nothing was counted. */
export function takeReturnTally() {
  const tally = readTally();
  if (tally) removeStoredValue(RETURN_TALLY_KEY);
  if (!tally || tally.home + tally.resume + tally.inbox === 0) return null;
  return tally;
}

/** For the unit tests: forget this page's start screen. */
export function resetReturnPage() {
  homeShownAt = null;
}
