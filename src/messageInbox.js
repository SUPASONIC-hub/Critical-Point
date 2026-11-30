import { MESSAGE_INBOX_KEY, readStoredValue, writeStoredValue } from "./appConfig.js";

/**
 * 받은 메시지 (PC 브라우저 테스트 4, 2026-11-30): every messenger line and mail
 * the table's edge notice has shown (gauntlet/EdgeNotice.jsx), kept on this
 * device beside the save so the play header's envelope (MessageInbox.jsx) can
 * list them after the bubble is gone, and so the start screen can say how
 * many are unread.
 *
 * Pure: each function takes the list and returns a new one; `loadInbox` and
 * `saveInbox` are the only reads and writes of storage. An entry is
 *
 *   caseId      the case whose table brought it
 *   kind        "messenger" or "mail"
 *   speaker     the sender's Korean name (the portrait's key), or the office's
 *   lineIndex   which of the sender's lines it was
 *   from, line  the words as the page printed them, in its language then
 *   receivedAt  ms since the epoch
 *   read        whether the list was opened after it came
 *
 * Newest first, at most MESSAGE_INBOX_LIMIT. A reset of the run clears it
 * (RESET_STORAGE_KEYS, state/runStorageReset.js).
 */
export const MESSAGE_INBOX_LIMIT = 100;
const KINDS = ["messenger", "mail"];

function isEntry(entry) {
  return Boolean(entry) && typeof entry === "object" && KINDS.includes(entry.kind) && typeof entry.line === "string" && typeof entry.from === "string";
}

/** The list a stored value holds; anything unreadable is an empty list. */
export function parseInbox(raw) {
  try {
    const list = JSON.parse(raw ?? "[]");
    return Array.isArray(list) ? list.filter(isEntry).slice(0, MESSAGE_INBOX_LIMIT) : [];
  } catch {
    return [];
  }
}

/** The list with one message put on top, unread. */
export function addMessage(list, { caseId = null, kind, speaker = null, lineIndex = 0, from, line, receivedAt = Date.now() }) {
  const entry = { caseId, kind, speaker, lineIndex, from, line, receivedAt, read: false };
  return isEntry(entry) ? [entry, ...list].slice(0, MESSAGE_INBOX_LIMIT) : list;
}

/** The list with every message read. */
export function markAllRead(list) {
  return list.some((entry) => !entry.read) ? list.map((entry) => (entry.read ? entry : { ...entry, read: true })) : list;
}

export function unreadCount(list) {
  return list.filter((entry) => !entry.read).length;
}

/** What the list shows: newest first, each with a key that stays put as more arrive. */
export function listMessages(list) {
  return list.map((entry, index) => ({ ...entry, key: `${entry.receivedAt}-${list.length - index}` }));
}

export function loadInbox() {
  return parseInbox(readStoredValue(MESSAGE_INBOX_KEY));
}

export function saveInbox(list) {
  return writeStoredValue(MESSAGE_INBOX_KEY, JSON.stringify(list));
}
