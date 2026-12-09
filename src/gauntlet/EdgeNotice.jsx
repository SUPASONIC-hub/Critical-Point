import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAccessibility } from "../state/accessibilitySettings.js";
import edgeNoticesCopy, { EDGE_SENDERS } from "../copy/edgeNotices.js";
import { getSpeakerPortrait } from "../speakerPortraits.js";
import { MessageFace, receiveMessage } from "../components/MessageInbox.jsx";

/**
 * The office's noise at the table's edge (개선 포인트 A5, the form it kept).
 *
 * The note asked for a screen that fills with spam, a boss's messenger and
 * blinking lamps as the stake grows, and kept only this: one or two notices at
 * the edge that never cover a number, and a switch that turns them off
 * (편의 설정, `edgeNotices`). So a hand pushed a third time gets a message,
 * and a sixth a mail, from someone the case is about; each stays a few seconds
 * and goes.
 *
 * It does not say what the table already says. The heat, the wall's band and
 * the tier are the meter's, the tab's (TAB_TITLES) and the voice's
 * (tableVoice.js); a notice carries no number and no reading of the board,
 * only that someone is waiting on the decision. It is counted in presses, the
 * stake the player chose, not in heat, so it never doubles the tension's own
 * steps.
 *
 * A speech bubble since 2026-11-30 (PC 브라우저 테스트 4: the one grey line
 * read as nothing): the sender's portrait beside a bubble with their name
 * over the line, or an envelope for an office's mail. Each one shown is kept
 * in the header's 받은 메시지 list (MessageInbox.jsx, messageInbox.js). It is
 * read out in its own polite region, which never takes focus; it takes no
 * pointer, so a press meant for the table below lands there. Under reduced
 * motion, or with 번쩍임·흔들림 줄이기 on, it appears and goes without sliding.
 *
 * A file of its own (EDGE_NOTICE in vite.config.js), the way the week's panel
 * is: the PlayScreen chunk has no room for it (scripts/check-bundle-size.mjs).
 * Its style is messages.css's, with the inbox's; on a phone edge-pill.css's.
 *
 * On a phone (Q-E1알림en 3안, 2026-12-09) the bubble is a one-line pill in the
 * same corner, and when that pill would cover a card of the hand it goes up
 * to the KD은행 account band at the top of the screen for its four seconds
 * (data-place="top"); the hand never moves. Linux CI: English at 360x740 put
 * the two-line bubble 52px over the hand's last card.
 */

/** The presses that bring a notice: the third a message, the sixth a mail. A window shows each once. */
export const EDGE_AT = Object.freeze([3, 6]);

/**
 * Who writes, case by case (B-15, per case since 2026-10-24, user's decision):
 * for each case in CASE_SEQUENCE a message from someone the player has met by
 * then and a mail from an office that case's own scenes name, about what is
 * already happening in it, never a later case's news and never a number. Each
 * entry is [name, line, line] for the message and [office, line, line] for the
 * mail; the "메신저 · " and "메일 · " labels are put on when it is read. A per-act
 * table (nine pairs) showed 프롤로그 01-05 the sales check that only begins in 04.
 * The words are copy/edgeNotices.js's (`notices`, `kinds`), where another language
 * lays its own over them (2026-10-26).
 */
export const EDGE_NOTICES = edgeNoticesCopy.notices;

const EDGE_NOTICE_MS = 4000;

/**
 * The notice a window's press count brings in a case, or null. `n` picks its line, so windows differ.
 * A case with no row brings none (2026-11-30): read as 프롤로그 01, it put 오진우 and 강서지점 into
 * every case without one. The 번외 사건 have their own rows since #717.
 */
export function pickEdgeNotice(pushes, n = 0, caseId) {
  const kind = EDGE_AT.indexOf(pushes);
  const row = EDGE_NOTICES[caseId];
  if (kind < 0 || !row) return null;
  const [from, ...lines] = row[kind];
  return { from: edgeNoticesCopy.kinds[kind] + from, line: lines[n % lines.length] };
}

const STILL = "(prefers-reduced-motion: reduce)";
/** edge-pill.css's phone: a narrow screen, or one on its side. */
const PHONE = "(max-width: 480px), (max-height: 500px)";

/** Whether the notice's box lies over any card of the hand. */
function coversCard(element) {
  const box = element.getBoundingClientRect();
  return [...document.querySelectorAll(".choices .choice")].some((card) => {
    const b = card.getBoundingClientRect();
    return b.width > 0 && box.left < b.right && box.right > b.left && box.top < b.bottom && box.bottom > b.top;
  });
}
let shown = 0;

/**
 * The notice as the bubble and the inbox draw it (src/messageInbox.js's entry): its kind, the sender as printed,
 * their Korean name -- a person's portrait is found by it -- or the office's, which line it is, and the line.
 */
function readNotice(pushes, n, caseId) {
  const picked = pickEdgeNotice(pushes, n, caseId);
  if (!picked) return null;
  const at = EDGE_AT.indexOf(pushes);
  const [from, ...lines] = EDGE_NOTICES[caseId][at];
  return { caseId, kind: at === 0 ? "messenger" : "mail", speaker: EDGE_SENDERS[caseId][at], lineIndex: n % lines.length, from, line: picked.line };
}

/** `voice` is the table voice's facts (TableNotices): its presses, and whether the table is running; `caseId` picks the case's lines. */
export function EdgeNotice({ voice, caseId }) {
  const pushes = voice.win.pushes;
  const live = voice.speaking;
  const { edgeNotices } = useAccessibility();
  const [notice, setNotice] = useState(null);
  const [seen, setSeen] = useState(pushes);
  const [topFor, setTopFor] = useState(null);
  const ref = useRef(null);
  const kept = useRef(null);

  // A press that brings a notice puts it up; any other leaves the one up be,
  // and a new window (no presses yet) takes the last one's down.
  if (seen !== pushes) {
    setSeen(pushes);
    const next = readNotice(pushes, shown, caseId);
    if (next || pushes === 0) setNotice(next);
  }

  // The sender's face is fetched as the case opens, so the bubble never waits
  // on it: a sender need not speak in the case's scenes (윤상혁 in 사건 49),
  // and warmCasePortraits fetches only the scenes' speakers.
  useEffect(() => {
    const src = getSpeakerPortrait(EDGE_SENDERS[caseId]?.[0]);
    if (src && typeof globalThis.fetch === "function") globalThis.fetch(src, { priority: "low" }).catch(() => {});
  }, [caseId]);

  const visible = notice && live && edgeNotices ? notice : null;
  const onTop = Boolean(visible) && topFor === visible;

  // Over the action bar as it stands: its buttons wrap with the font and the
  // width, and a press can rewrap them while the notice is up, so its top is
  // read now and again whenever it moves (messages.css's bottom is the fallback).
  // On a phone the pill is checked against the hand then and as the hand
  // scrolls: once over a card it stays at the top until it goes.
  useLayoutEffect(() => {
    const bar = document.querySelector(".gx-actions");
    if (!bar || !visible) return;
    const phone = globalThis.matchMedia?.(PHONE).matches;
    const place = () => {
      const element = ref.current;
      const top = bar.getBoundingClientRect().top;
      if (!element) return;
      if (top) element.style.setProperty("--edge-bottom", `${Math.max(8, window.innerHeight - top + 8)}px`);
      if (phone && !element.dataset.place && coversCard(element)) setTopFor(visible);
    };
    place();
    const watch = globalThis.ResizeObserver && new ResizeObserver(place);
    watch?.observe(bar);
    if (phone) document.addEventListener("scroll", place, { capture: true, passive: true });
    return () => {
      watch?.disconnect();
      document.removeEventListener("scroll", place, { capture: true });
    };
  }, [visible]);

  // Each notice keeps its own few seconds, whatever is pressed meanwhile.
  useEffect(() => {
    if (!notice) return;
    shown += 1;
    const timer = setTimeout(() => setNotice(null), EDGE_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  // Shown is received: into the header's list once, and slid in unless motion is down.
  useEffect(() => {
    if (!visible || kept.current === visible) return;
    kept.current = visible;
    receiveMessage(visible);
    const still = globalThis.matchMedia?.(STILL).matches || document.documentElement.hasAttribute("data-calm-effects");
    if (!still) ref.current?.animate?.([{ transform: "translateY(12px) scale(0.96)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 220, easing: "ease-out" });
  }, [visible]);

  // The polite region is on the page before anything is said in it, so the first notice is read too.
  // On the body, not in the stage: the table keeps its one region (table-voice), and the bubble is
  // the office's, fixed over the screen's edge.
  return createPortal(
    <div className="gx-edge-live" role="status" aria-live="polite" aria-atomic="true">
      {visible && (
        <div ref={ref} className={`gx-edge-notice gx-edge-${visible.kind}`} data-testid="edge-notice" data-kind={visible.kind} data-place={onTop ? "top" : undefined}>
          <MessageFace message={visible} size={32} />
          <p className="gx-edge-bubble">
            <b>
              <span className="sr-only">{edgeNoticesCopy.kinds[visible.kind === "mail" ? 1 : 0]}</span>
              {visible.from}
            </b>
            <span>{visible.line}</span>
          </p>
        </div>
      )}
    </div>,
    document.body,
  );
}
