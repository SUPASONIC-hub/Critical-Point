import { useEffect, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Mail, MessageCircle } from "lucide-react";
import { useDialogFocus } from "../gauntlet/useDialogFocus.js";
import { addMessage, markAllRead, parseInbox, saveInbox, unreadCount } from "../messageInbox.js";
import { MESSAGE_INBOX_KEY, readStoredValue } from "../appConfig.js";
import { getSpeakerPortrait } from "../speakerPortraits.js";
import { SpeakerPortrait } from "./SpeakerPortrait.jsx";
import headerCopy from "../copy/header.js";
import { fill } from "../locale.js";

/**
 * 받은 메시지 (PC 브라우저 테스트 4, 2026-11-30): the envelope in the play
 * header and the list it opens -- every messenger line and mail the table's
 * edge notice has shown (EdgeNotice.jsx, kept in gauntlet/messageInbox.js),
 * newest first, each with who sent it.
 *
 * The list is a modal page like the comfort settings (ComfortDialog.jsx): it
 * takes focus when it opens, keeps Tab inside, gives focus back to the
 * envelope when it closes, and Escape or the backdrop closes it. A key pressed
 * in it goes no further, so the table's keys stand down; the table holds its
 * clock while it is open (`useComfortDialogOpen`).
 *
 * The list is kept on the device (src/messageInbox.js) and read here into a
 * store outside React, because the two that share it have no parent in
 * common: the table's notice writes, the play header reads. The stored value
 * is read again on every look and parsed only when it changed, so a reset, a
 * new season or another tab that cleared or wrote it is seen at once.
 */
let state = { raw: undefined, list: [], open: false };
const listeners = new Set();
const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const read = () => {
  const raw = readStoredValue(MESSAGE_INBOX_KEY);
  if (raw !== state.raw) state = { ...state, raw, list: parseInbox(raw) };
  return state;
};
const emit = (next) => {
  state = next;
  for (const listener of listeners) listener();
};

/** A notice the table has just shown: on top of the list, read at once if the list is open. */
export function receiveMessage(message) {
  const { list, open } = read();
  const next = addMessage(list, message);
  store(open ? markAllRead(next) : next, open);
}

/** The list written, then held as it was written (trimmed to the record's cap); kept in memory alone where storage is refused. */
function store(list, open) {
  saveInbox(list);
  const raw = readStoredValue(MESSAGE_INBOX_KEY);
  emit({ raw, list: raw === null ? list : parseInbox(raw), open });
}

export function setMessageInboxOpen(open) {
  const current = read();
  if (current.open === open) return;
  if (open) store(markAllRead(current.list), open);
  else emit({ ...current, open });
}

/** The list as stored and whether it is open. */
export function useMessageInbox() {
  return useSyncExternalStore(subscribe, read, read);
}

const close = () => setMessageInboxOpen(false);

/** A message's face: the sender's portrait, or the envelope for an office's mail. */
export function MessageFace({ message, size = 36 }) {
  if (message.kind === "mail") {
    return (
      <span className="message-face message-face-mail" aria-hidden="true">
        <Mail size={Math.round(size / 2)} />
      </span>
    );
  }
  return <SpeakerPortrait className="message-face" name={message.speaker ?? message.from} src={getSpeakerPortrait(message.speaker)} size={size} />;
}

export function InboxDialog({ messages }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  // The page behind is inert while the list is open (modalBackground.js, #720), as the other modal pages.
  const trapTab = useDialogFocus(dialogRef, closeRef, { inertBackground: true });
  const onKeyDown = (event) => {
    event.stopPropagation();
    if (event.key !== "Escape") return trapTab(event);
    event.preventDefault();
    return close();
  };
  return (
    <div
      className="decision-reveal-backdrop comfort-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div
        ref={dialogRef}
        className="comfort-dialog message-inbox"
        role="dialog"
        aria-modal="true"
        aria-labelledby="message-inbox-title"
        aria-describedby="message-inbox-note"
        data-testid="message-inbox"
        tabIndex={-1}
        onKeyDown={onKeyDown}
      >
        <div className="comfort-dialog-head">
          <h2 id="message-inbox-title">{headerCopy.inbox}</h2>
          <button ref={closeRef} type="button" className="ghost" data-testid="message-inbox-close" onClick={close}>
            {headerCopy.inboxClose}
          </button>
        </div>
        <p id="message-inbox-note" className="comfort-dialog-note">{headerCopy.inboxNote}</p>
        {messages.length ? (
          <ol className="message-inbox-list">
            {messages.map((message) => (
              <li key={message.id} data-testid="message-inbox-item" data-kind={message.kind}>
                <MessageFace message={message} />
                <div>
                  <b>
                    <small>{headerCopy.inboxKinds[message.kind === "mail" ? 1 : 0]}</small> {message.from}
                  </b>
                  <p>{message.line}</p>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="message-inbox-empty">{headerCopy.inboxEmpty}</p>
        )}
      </div>
    </div>
  );
}

/** The envelope, with how many came since the list was last opened, and the list while it is open. */
export function MessageInbox() {
  const { list, open } = useMessageInbox();
  const unread = unreadCount(list);
  // Leaving the play screen closes the list, so the next table's clock is not held by it.
  useEffect(() => () => setMessageInboxOpen(false), []);
  const label = unread ? fill(headerCopy.inboxUnread, { count: unread }) : headerCopy.inbox;
  return (
    <>
      <button
        type="button"
        className="ghost message-inbox-button"
        onClick={() => setMessageInboxOpen(true)}
        aria-haspopup="dialog"
        aria-label={label}
        title={headerCopy.inbox}
        data-testid="message-inbox-open"
      >
        <MessageCircle size={16} />
        {unread > 0 && (
          <span className="message-inbox-badge" aria-hidden="true" data-testid="message-inbox-badge">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {/* On the body, not in the header's row: the row's button rules would size the dialog's 닫기 too. */}
      {open && createPortal(<InboxDialog messages={list} />, document.body)}
    </>
  );
}
