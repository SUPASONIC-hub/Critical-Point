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
    // 15-b (RULES_MARK 33): the season's signatures, counted, lean on the last answer.
    ending: "결말: 이번 시즌 이름만 {name}번 이상 쓰면 마지막 답이 올리는 값(밖으로 넘기면 믿음, 규칙을 붙이면 공정함)이 {k} 더 오르고, 조건을 {terms}번 이상 달면 믿음이 {k} 내려간다.",
    // 17-b (12-04): the season's count so far, this case as it is signed now included (gauntlet/signCount.js `readSignCount`).
    tally: "이번 시즌 셈(이 사건 포함): 이름만 {name}번 · 조건 {terms}번(안 고름 포함). 이름만 {nameNeed}번이면 마지막 답이 올리는 값 +{k}, 조건 {termsNeed}번이면 믿음 −{k}.",
    // Q-가 + 18-b (RULES_MARK 36, SignAskThirtySix.jsx): the case must be signed by choice, and three count for half.
    questionMust: "이번 사건의 서명란에 어떻게 쓸까? 골라야 첫 판이 열린다.",
    questionShort: "이번 사건의 서명란에 어떻게 쓸까?",
    endingHalf: "결말: 이번 시즌 이름만 {nameNeed}번 쓰면 마지막 답이 올리는 값(밖으로 넘기면 믿음, 규칙을 붙이면 공정함)이 {k} 더 오르고, {half}번이면 절반인 {h}만 오른다. 조건은 {termsNeed}번 달면 믿음이 {k}, {half}번이면 {h} 내려간다. 2번씩이면 그대로다.",
    tallyHalf: "이번 시즌 셈: 이름만 {name}번 · 조건 {terms}번.",
    tallyPending: "이 사건은 아직 고르지 않았다.",
    must: "서명란 먼저",
    mustAlert: "서명란에서 하나를 골라야 첫 판이 열린다.",
    nameEffect: "결말: 마지막 답이 올리는 값이 오른다",
    termsEffect: "결말: 믿음이 내려간다",
    nameWallShort: "이 사건: 벽 띠가 {wall} 앞당겨 선다",
    ruleTitle: "이번 시즌 서명의 무게",
    ruleFull: "한쪽으로 {nameNeed}번: {k}",
    ruleHalf: "한쪽으로 {half}번: 절반인 {h}",
    ruleNone: "2번씩: 0",
    meterName: "이름만 {name}/{nameNeed}",
    meterTerms: "조건 {terms}/{termsNeed}",
    confirm: "서명하고 첫 판 열기",
  },
  // 18-a: in a season begun under a rule of the week the signature moves no board, so this line stands where `sign.nameWall` does.
  signWeek: "이번 주의 규칙 시즌이라 어떻게 써도 판은 그 규칙 그대로다.",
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
