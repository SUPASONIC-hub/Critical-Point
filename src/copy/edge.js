import { localizeTables } from "../locale.js";

/**
 * The briefing's asides (gauntlet/WeekRulePanel.jsx, ReadingClockAsk.jsx; components/ComfortDialog.jsx): the
 * words they print, read by key so another language can be laid over them
 * (src/locale.js, 다국어 틀). The Korean is the screens' own, moved here
 * unchanged.
 */
const edgeCopy = {
  // WeekRulePanel.jsx
  weekRule: "이번 주의 규칙 · 이 시즌이 끝날 때까지",
  // 「이번 사건만」 (N26, gauntlet/caseRules.js): the same panel, for a case's own rule.
  caseRule: "이번 사건만 · 이 사건이 닫힐 때까지",
  // G36 (RULES_MARK 9): a NEW GAME+ season's act twist dealt in another act than the first season's.
  movedTwist: "NEW GAME+ · 이번 시즌은 이 막에 선 규칙",
  unfold: "지난 시즌에 읽은 장면 · 펼치기",
  pastPick: {
    // The wild card's burn line in the hand: picked the season before, and not.
    wildPicked: "지난 시즌에도 다시 짰다",
    wild: "이 판을 다시 연다",
    // The wild card in the briefing, to a screen reader only.
    wildSr: " 지난 시즌의 당신이 고른 카드",
    // A card's tag, in three parts: what a phone shows, what is clipped there, what only a screen reader hears.
    shown: "지난 시즌",
    clipped: "의 당신",
    heard: "이 고른 카드",
  },
  // ReadingClockAsk.jsx
  ask: {
    kicker: "읽는 시간이 끝났다",
    question: "다 읽고 직접 열기로 바꿀까요?",
    note: "바꾸면 장면이 저절로 넘어가지 않고, 판 열기를 눌러야 판이 열린다. 편의 설정에서 되돌릴 수 있다.",
    hold: "직접 열기로 바꾼다",
    keep: "시계에 맡긴다",
  },
  // WeekRulePanel.jsx SignAsk: G5 8막 실명 서명, before the case's first board.
  sign: {
    kicker: "서명란",
    question: "이번 사건의 서명란에 어떻게 쓸까? 고르지 않으면 조건을 단다.",
    name: "이름만 쓴다",
    terms: "조건을 단다",
    // G16 (RULES_MARK 7): what 「이름만」 does to the wall in this case, drawn for it.
    nameWall: "이번 서명란은 이름만 쓰면 벽 띠가 {wall} 앞당겨 선다.",
    // 15-b (RULES_MARK 31): the season's signatures, counted, reach the ending's 믿음 gates.
    ending: "결말: 이번 시즌 이름만 {name}번 이상이면 OPEN OVERSIGHT·HUMAN RECORD의 믿음 문이 {k} 낮아지고, 조건을 {terms}번 달면 PROFITABLE SILENCE의 믿음 문이 {k} 넓어진다.",
  },
  // G23 여는 판돈 (WeekRulePanel.jsx OpeningAsk).
  opening: { kicker: "여는 판돈", question: "이번 사건을 어떻게 열까? 고르지 않으면 보통으로 연다.", normal: "보통으로 연다", big: "크게 연다", bigNote: "크게 열면 이 사건의 모든 카드 칩이 {chips}배, 대신 벽이 열기 {wall}부터 설 수 있다." },
  // ComfortDialog.jsx
  comfort: {
    title: "편의 설정",
    close: "닫기",
    note: "이 창이 열려 있는 동안 테이블 시계는 멈춥니다.",
  },
};
export default edgeCopy;

localizeTables("screens", { edge: edgeCopy });
