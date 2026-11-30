/**
 * 재방문 Q2 (2026-11-30, 「전부 1」): on a return (returnVisit.js), one or two
 * messenger lines from the person of the case in play -- or of the next one,
 * when the case in play is closed -- go into the message list unread, so the
 * start screen has someone writing. No new words: they are the table's own
 * edge notices (copy/edgeNotices.js and its en/ja), the same lines the bubble
 * shows in play.
 *
 * Pure: the shell hands in the notices table (its chunk is fetched on a
 * return only), the Korean sender names (the portrait's key) and the list as
 * it stands, and gets back the entries to add, in the message list's shape
 * (messageInbox.addMessage). A line the list already holds -- shown in play,
 * or added by an earlier return -- is not added again, so a reload adds nothing.
 */

/** The case whose person writes: the one in play, or the next in `sequence` once it is closed. */
export function awayCaseId({ currentCase = null, completedCases = [], sequence = [] } = {}) {
  if (!currentCase) return null;
  if (!completedCases.includes(currentCase)) return currentCase;
  const at = sequence.indexOf(currentCase);
  return at >= 0 && at + 1 < sequence.length ? sequence[at + 1] : null;
}

const held = (inbox, caseId, lineIndex) =>
  Array.isArray(inbox) && inbox.some((entry) => entry?.caseId === caseId && entry?.kind === "messenger" && entry?.lineIndex === lineIndex);

/**
 * The messenger lines to add for `caseId`: at most `count`, oldest first, each
 * `{ caseId, kind: "messenger", speaker, lineIndex, from, line, receivedAt }`.
 * `notices` is copy/edgeNotices' `notices` (`[[name, line, line], [office, …]]`
 * by case), `speakers` the Korean name by case, `inbox` the list as it stands.
 */
export function pickAwayMessages({ caseId, notices, speakers = {}, inbox = [], now = Date.now(), count = 2 } = {}) {
  const messenger = caseId ? notices?.[caseId]?.[0] : null;
  if (!Array.isArray(messenger) || messenger.length < 2) return [];
  const [from, ...lines] = messenger;
  const speaker = speakers?.[caseId]?.[0] ?? speakers?.[caseId] ?? from;
  return lines
    .slice(0, Math.max(0, count))
    .map((line, lineIndex) => ({ line, lineIndex }))
    .filter(({ line, lineIndex }) => typeof line === "string" && line && !held(inbox, caseId, lineIndex))
    .map(({ line, lineIndex }, order, picked) => ({
      caseId,
      kind: "messenger",
      speaker: typeof speaker === "string" ? speaker : from,
      lineIndex,
      from,
      line,
      // A second apart, the later line the newer one.
      receivedAt: now - (picked.length - 1 - order) * 1000,
    }));
}
