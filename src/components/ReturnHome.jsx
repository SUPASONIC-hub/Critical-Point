import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { CASE_SEQUENCE } from "../gameCases.js";
import { fill } from "../locale.js";
import words from "../copy/returnHome.js";
import edgeNoticesCopy, { EDGE_SENDERS } from "../copy/edgeNotices.js";
import awayMessagesCopy, { AWAY_SPEAKERS, awayMessagesReady } from "../awayMessages.js";
import { awayCaseId, awayMessageLines, edgeNoticeLines, pickAwayMessages } from "../returnMessages.js";
import { noteInboxOpened } from "../returnVisit.js";
import { storyLinkAfter } from "../sideCases.js";
import { unreadCount } from "../messageInbox.js";
import { InboxDialog, MessageFace, receiveMessage, setMessageInboxOpen, useMessageInbox } from "./MessageInbox.jsx";
import { SinceLastSlot } from "./SinceLastSlot.jsx";

/**
 * 재방문 동선 Q2·Q4 (2026-11-30 「전부 1」): under the 이어하기 card and 오늘의 1면
 * on a return (returnVisit.js), the message summary -- how many are unread and
 * the newest two bubbles, a press opening the list -- and the 「지난번 이후」
 * lines merged in (SinceLastCard's `merged`, which drops its resume line: the
 * card above says it). A chunk of its own, fetched by ReturnHomeSlot.jsx on a
 * return only.
 *
 * On its first draw it puts the person of the case in play (or of the next
 * one) into the list, unread (returnMessages.js): the two lines written for
 * returns (awayMessages.js), else their own edge-notice lines, never twice, so a reload adds nothing. Opening the list from here is what
 * the funnel counts (`noteInboxOpened`).
 */
let added = false;

export function ReturnHome({ view }) {
  const { currentCase, caseResults } = view.season;
  const { list, open } = useMessageInbox();
  const wasOpen = useRef(open);

  useEffect(() => {
    if (added) return;
    added = true;
    const completedCases = Object.keys(caseResults ?? {});
    // A story between cases left under way after the closed case (사건 N-1): its people write.
    const story = completedCases.includes(currentCase) ? storyLinkAfter(currentCase) : null;
    const caseId = awayCaseId({ currentCase, completedCases, sequence: CASE_SEQUENCE, storyInPlay: story?.resumable ? story.id : null });
    const linesFor = awayMessageLines(awayMessagesCopy.messages, AWAY_SPEAKERS, edgeNoticeLines(edgeNoticesCopy.notices, EDGE_SENDERS));
    // After the page's language is laid over the lines written for returns (#718), so an en/ja page keeps no Korean line.
    awayMessagesReady.then(() => {
      for (const message of pickAwayMessages({ caseId, linesFor, inbox: list })) receiveMessage(message);
    });
    // Once a page, from the list as it stood when the block first drew.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (open && !wasOpen.current) noteInboxOpened();
    wasOpen.current = open;
  }, [open]);

  const unread = unreadCount(list);
  const latest = list.slice(0, 2);
  return (
    <section className="return-home" data-testid="return-home" aria-label={words.label}>
      <button
        type="button"
        className="return-home-messages"
        data-testid="return-home-messages"
        aria-haspopup="dialog"
        aria-label={unread ? fill(words.messagesLabel, { count: unread }) : `${words.messages}, ${words.noUnread}`}
        onClick={() => setMessageInboxOpen(true)}
      >
        <span className="return-home-messages-head">
          <b>{words.messages}</b>
          <span data-testid="return-home-unread">{unread ? fill(words.unread, { count: unread }) : words.noUnread}</span>
        </span>
        {latest.map((message) => (
          <span key={message.id} className="return-home-bubble" data-testid="return-home-bubble" data-unread={message.read ? undefined : "1"}>
            <MessageFace message={message} size={28} />
            <span>
              <b>{message.from}</b>
              <small>{message.line}</small>
            </span>
          </span>
        ))}
        <em>{words.openMessages}</em>
      </button>
      <SinceLastSlot view={view} merged />
      {/* On the body, as the play header's list is (MessageInbox.jsx). */}
      {open && createPortal(<InboxDialog messages={list} />, document.body)}
    </section>
  );
}
