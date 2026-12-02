import { MESSAGE_INBOX_KEY, readStoredValue, writeStoredValue } from "./appConfig.js";

/**
 * 받은 메시지 (PC 브라우저 테스트 4, 2026-11-30): every messenger line and mail
 * the table's edge notice has shown (src/gauntlet/EdgeNotice.jsx), kept on this
 * device beside the save so the play header's envelope (components/MessageInbox.jsx) can
 * list them after the bubble is gone, and so the start screen can say how
 * many are unread.
 *
 * Pure: each function takes the list and returns a new one; `loadInbox` and
 * `saveInbox` are the only reads and writes of storage, which holds
 * `{ v: 1, list }`. The online save carries it as a device record
 * (cloudSave.js, state/cloudDeviceRecords.js `mergeInbox`), so it is kept
 * under the 16,000 characters a record may take. An entry is
 *
 *   id          when it came and which line it was, unique on a device and across two
 *   caseId      the case whose table brought it
 *   kind        "messenger" or "mail"
 *   speaker     the sender's Korean name (the portrait's key), or the office's
 *   lineIndex   which of the sender's lines it was
 *   from, line  the words as the page printed them, in its language then
 *   receivedAt  ms since the epoch
 *   read        whether the list was opened after it came
 *
 * Newest first, at most MESSAGE_INBOX_LIMIT. A reset, a new season and the
 * recovery screen's 새로 시작 clear it (RESET_STORAGE_KEYS, runLifecycle.js,
 * useAppPersistence.js).
 */
export const MESSAGE_INBOX_LIMIT = 60;
/** Under cloudSave.js's DEVICE_RECORD_MAX_LENGTH (16,000), with room to spare. */
export const MESSAGE_INBOX_MAX_CHARS = 15_000;
const KINDS = ["messenger", "mail"];

function isEntry(entry) {
  return Boolean(entry) && typeof entry === "object" && KINDS.includes(entry.kind) && typeof entry.line === "string" && typeof entry.from === "string" && typeof entry.id === "string";
}

const newestFirst = (a, b) => b.receivedAt - a.receivedAt || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);

/** The list as a stored record, `{ v: 1, list }`; trimmed from the oldest until it fits the record's cap. */
export function serializeInbox(list) {
  let kept = list.slice(0, MESSAGE_INBOX_LIMIT);
  let text = JSON.stringify({ v: 1, list: kept });
  while (text.length > MESSAGE_INBOX_MAX_CHARS && kept.length) {
    kept = kept.slice(0, -1);
    text = JSON.stringify({ v: 1, list: kept });
  }
  return text;
}

/** The list a record holds (`{ v: 1, list }`, as stored or as carried); anything else is an empty list. */
export function inboxOf(record) {
  const list = record && typeof record === "object" && Array.isArray(record.list) ? record.list : [];
  return list.filter(isEntry).sort(newestFirst).slice(0, MESSAGE_INBOX_LIMIT);
}

/** The list a stored value holds; anything unreadable is an empty list. */
export function parseInbox(raw) {
  try {
    return inboxOf(JSON.parse(raw ?? "null"));
  } catch {
    return [];
  }
}

/** The list with one message put on top, unread. */
export function addMessage(list, { id = null, caseId = null, kind, speaker = null, lineIndex = 0, from, line, receivedAt = Date.now() }) {
  // A message every device would add alike (a return's, returnMessages.js) brings its own id, so two devices' lists merge it once.
  const entry = { id: typeof id === "string" && id ? id : `${receivedAt}-${caseId}-${kind}-${lineIndex}`, caseId, kind, speaker, lineIndex, from, line, receivedAt, read: false };
  return isEntry(entry) ? [entry, ...list].slice(0, MESSAGE_INBOX_LIMIT) : list;
}

/** The list with every message read. */
export function markAllRead(list) {
  return list.some((entry) => !entry.read) ? list.map((entry) => (entry.read ? entry : { ...entry, read: true })) : list;
}

export function unreadCount(list) {
  return list.filter((entry) => !entry.read).length;
}

/**
 * Two devices' lists as one (a restored online save, state/cloudDeviceRecords.js): every message
 * either has, once by its id, read when either had read it; newest first, within the cap.
 */
export function mergeInbox(local, remote) {
  const byId = new Map();
  for (const entry of [...inboxOf(local), ...inboxOf(remote)]) {
    const kept = byId.get(entry.id);
    byId.set(entry.id, kept ? { ...kept, read: kept.read || entry.read } : entry);
  }
  return [...byId.values()].sort(newestFirst).slice(0, MESSAGE_INBOX_LIMIT);
}

export function loadInbox() {
  return parseInbox(readStoredValue(MESSAGE_INBOX_KEY));
}

export function saveInbox(list) {
  return writeStoredValue(MESSAGE_INBOX_KEY, serializeInbox(list));
}
