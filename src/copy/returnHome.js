import { localizeTables } from "../locale.js";

/**
 * 재방문 동선 (2026-11-30 「전부 1」): the start screen's top block on a return
 * (src/returnVisit.js) -- the 이어하기 card's "how long ago" and Enter hint,
 * 오늘의 1면 and the message summary (ReturnHome.jsx) -- read by key so
 * another language can be laid over it (src/locale.js, 다국어 틀).
 */
const returnHomeCopy = {
  label: "돌아온 자리",
  away: { now: "방금 멈춤", minutes: "{n}분 전에 멈춤", hours: "{n}시간 전에 멈춤", day: "{n}일 전에 멈춤", days: "{n}일 전에 멈춤" },
  enter: "Enter 키로도 이어집니다",
  front: "오늘의 1면",
  frontCase: "지금 사건과 이어진 기사",
  messages: "받은 톡",
  unread: "안 읽은 톡 {count}개",
  noUnread: "새 톡 없음",
  openMessages: "톡 목록 열기",
  // The summary button's name for a screen reader: short, the bubbles are read inside the list.
  messagesLabel: "받은 톡, 안 읽은 {count}개",
  // 16-d 돌아온 사람 (12-03): where the season stands, inside the 이어하기 card after three days or more (ReturnSeat.jsx).
  seat: {
    title: "시즌 자리",
    now: "지금",
    collapse: "붕괴선",
    nearest: "가장 가까운 결말",
    bust: " · BUST {rate}% / {gate}%",
    bar: "붕괴선까지 {share}%",
  },
};
export default returnHomeCopy;

localizeTables("screens", { returnHome: returnHomeCopy });
