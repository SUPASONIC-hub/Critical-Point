import { localizeTables } from "../locale.js";

/**
 * 14-b (RULES_MARK 28, the user's 화면 2안 of 2026-12-03): the KD은행 slip on
 * the act card of acts 2 to 8 (ActRecordSlip.jsx, recordBuy.js) -- one record
 * the act left shut, bought out of the vault, once an act. Read by key so
 * another language can be laid over it (src/locale.js).
 */
const actRecordSlipCopy = {
  title: "KD은행 · 기록 열람 전표",
  act: "{n}막",
  lead: "{act}에서 못 연 기록 {count}개 · 막마다 한 번",
  choose: "열 기록 고르기",
  pick: "사건 {code}의 기록",
  rows: { have: "지금 금고", price: "기록 값", after: "남는 금고" },
  how: "이 막 사건당 금고 {perCase} × 2",
  buy: "{cost}에 열기",
  short: "금고가 {gap} 모자랍니다",
  note: "판에서 읽어 열면 값이 들지 않습니다. 산 기록도 결말의 기록 수에 셉니다.",
  // Said once the record is bought, in place of the list (a status line, read aloud).
  bought: "사건 {code}의 기록을 {cost}에 열었습니다. 결말의 기록 수에 셉니다.",
};
export default actRecordSlipCopy;

localizeTables("screens", { actRecordSlip: actRecordSlipCopy });
