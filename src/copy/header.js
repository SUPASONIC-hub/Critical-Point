import { localizeTables } from "../locale.js";

/**
 * The play header (GameHeader.jsx): the words it prints and the names its
 * icon buttons announce, read by key so another language can be laid over
 * them (src/locale.js, 다국어 틀). The Korean is the header's own, moved here
 * unchanged. StudioCredit.jsx prints only English and is not here.
 */
const headerCopy = {
  save: "저장",
  saveAndExit: "저장 후 나가기",
  comfort: "편의 설정",
  reset: "초기화",
  statusLabel: "현재 진행 상태",
  // {number} is drawn in bold, in an element of its own.
  caseNumber: "사건 {number}",
  progressLabel: "현재 사건 진행률",
  // 받은 메시지 (MessageInbox.jsx): the envelope beside the four buttons and the list it opens.
  // {count} is how many came since the list was last opened.
  inbox: "받은 메시지",
  inboxUnread: "받은 메시지, 새 메시지 {count}개",
  inboxNote: "판 도중 온 메신저와 메일입니다. 초기화하거나 새 시즌을 시작하면 비워집니다.",
  inboxEmpty: "아직 받은 메시지가 없습니다.",
  inboxClose: "닫기",
  inboxKinds: ["메신저", "메일"],
};
export default headerCopy;

localizeTables("screens", { header: headerCopy });
