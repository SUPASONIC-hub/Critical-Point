/**
 * 재방문 Q2 (2026-11-30, 「전부 1」): on a return (returnVisit.js), one or two
 * messenger lines from the person of the case in play -- or of the next one,
 * when the case in play is closed -- go into the message list unread, so the
 * start screen has someone writing.
 *
 * The words come from a source table handed in, as `{ speaker, from, line }`
 * per case: today the table's own edge notices (copy/edgeNotices.js and its
 * en/ja, read through `edgeNoticeLines`), the same lines the bubble shows in
 * play; and, first, the lines written for returns (awayMessages.js, #718,
 * `[name, line]` by case, read through `awayMessageLines`).
 *
 * Pure: the caller hands in the lines, and the message list as it stands, and
 * gets back the entries to add, in the list's shape (messageInbox.addMessage).
 * A line the list already holds -- shown in play, or added by an earlier
 * return -- is not added again, so a reload adds nothing.
 */

/**
 * The case whose person writes: the one in play, or once it is closed the
 * story between cases under way after it (`storyInPlay`, 사건 N-1: its people,
 * not the next case's, #725 리뷰 1, 12-02), else the next in `sequence`.
 */
export function awayCaseId({ currentCase = null, completedCases = [], sequence = [], storyInPlay = null } = {}) {
  if (!currentCase) return null;
  if (!completedCases.includes(currentCase)) return currentCase;
  if (typeof storyInPlay === "string" && storyInPlay) return storyInPlay;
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

/**
 * A case's lines out of awayMessages.js' `messages` (`[[name, line], [name, line]]`
 * by case, two senders), as `{ speaker, from, line }`: `speakers` holds the Korean
 * names by case (AWAY_SPEAKERS, the portraits' keys); `fallback` reads a case the
 * table has none for (`edgeNoticeLines`).
 */
export const AWAY_LINE_INDEX = 10;

export function awayMessageLines(messages, speakers = {}, fallback = () => []) {
  return (caseId) => {
    const pairs = caseId ? messages?.[caseId] : null;
    if (!Array.isArray(pairs) || !pairs.length) return fallback(caseId);
    return pairs
      .filter((pair) => Array.isArray(pair) && pair.length >= 2)
      .map(([from, line], at) => {
        const korean = speakers?.[caseId]?.[at];
        // From 10 on, so a line written for returns is never taken for an edge notice the list holds (EdgeNotice.jsx's 0, 1, …).
        return { speaker: typeof korean === "string" ? korean : from, from, line, lineIndex: AWAY_LINE_INDEX + at };
      });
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
    .map((entry, at) => ({ ...entry, lineIndex: Number.isInteger(entry?.lineIndex) ? entry.lineIndex : at }))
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
