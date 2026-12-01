/**
 * 재방문 Q2 (2026-11-30, 「전부 1」): on a return (returnVisit.js), one or two
 * messenger lines from the person of the case in play -- or of the next one,
 * when the case in play is closed -- go into the message list unread, so the
 * start screen has someone writing.
 *
 * The words come from a source table handed in, as `{ speaker, from, line }`
 * per case: today the table's own edge notices (copy/edgeNotices.js and its
 * en/ja, read through `edgeNoticeLines`), the same lines the bubble shows in
 * play, so nothing new is written. A table of lines written for returns
 * (draft #718, `[speakerKoKey, line]` by case) is one more reader beside it.
 *
 * Pure: the caller hands in the lines, and the message list as it stands, and
 * gets back the entries to add, in the list's shape (messageInbox.addMessage).
 * A line the list already holds -- shown in play, or added by an earlier
 * return -- is not added again, so a reload adds nothing.
 */

/** The case whose person writes: the one in play, or the next in `sequence` once it is closed. */
export function awayCaseId({ currentCase = null, completedCases = [], sequence = [] } = {}) {
  if (!currentCase) return null;
  if (!completedCases.includes(currentCase)) return currentCase;
  const at = sequence.indexOf(currentCase);
  return at >= 0 && at + 1 < sequence.length ? sequence[at + 1] : null;
}

/**
 * A case's messenger lines out of copy/edgeNotices' `notices`
 * (`[[name, line, line], [office, …]]` by case), as `{ speaker, from, line }`:
 * `speakers` holds the Korean name by case (`[name, office]`, the portrait's
 * key), which the page's own `name` stands in for when it is missing.
 */
export function edgeNoticeLines(notices, speakers = {}) {
  return (caseId) => {
    const messenger = caseId ? notices?.[caseId]?.[0] : null;
    if (!Array.isArray(messenger) || messenger.length < 2) return [];
    const [from, ...lines] = messenger;
    const korean = speakers?.[caseId]?.[0];
    return lines.map((line) => ({ speaker: typeof korean === "string" ? korean : from, from, line }));
  };
}

const held = (inbox, caseId, lineIndex) =>
  Array.isArray(inbox) && inbox.some((entry) => entry?.caseId === caseId && entry?.kind === "messenger" && entry?.lineIndex === lineIndex);

/**
 * The messenger lines to add for `caseId`: at most `count`, oldest first, each
 * `{ id, caseId, kind: "messenger", speaker, lineIndex, from, line, receivedAt }`.
 * `linesFor` gives a case's lines (`edgeNoticeLines`), `inbox` is the list as it stands.
 */
export function pickAwayMessages({ caseId, linesFor, inbox = [], now = Date.now(), count = 2 } = {}) {
  const lines = caseId && typeof linesFor === "function" ? linesFor(caseId) : [];
  return (Array.isArray(lines) ? lines : [])
    .slice(0, Math.max(0, count))
    .map((entry, lineIndex) => ({ ...entry, lineIndex }))
    .filter(({ line, from, lineIndex }) => typeof line === "string" && line && typeof from === "string" && !held(inbox, caseId, lineIndex))
    .map(({ speaker, from, line, lineIndex }, order, picked) => ({
      // The same on every device, so an online save's merge (mergeInbox, by id) keeps it once.
      id: `return-${caseId}-${lineIndex}`,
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
