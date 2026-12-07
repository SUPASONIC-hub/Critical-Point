import { localizeTables } from "../locale.js";

/**
 * The other players' lines on a scene, read by key so another language can
 * be laid over them (src/locale.js, 다국어 틀): how many staked the same card
 * (sceneChoices.js, under the decision reveal, with 「드문 선택」 for the
 * minority's) and how many hit the wall here (sceneTraces.js, under the
 * scene's 사건 파일, with the count of windows the rate stands on). The
 * Korean is those modules', moved here.
 */
const sceneRatesCopy = {
  choice: "같은 카드를 고른 분석관 {percent}%",
  rare: " · 드문 선택",
  trace: "이 장면에서 다른 분석관의 {percent}%가 벽에 닿았습니다. (판단 {windows}번 기준)",
  collecting: "이 장면에서 벽에 닿은 다른 분석관의 기록은 모으는 중입니다. (판단 {windows}번)",
  // D3 1안 (12-02): the same rate on the table's heat bar, in words only, and what a screen reader hears of it.
  short: "다른 분석관 {percent}% BUST (판단 {windows}번)",
  shortSpoken: "이 판에서 다른 분석관의 {percent}%가 BUST였습니다. 판단 {windows}번 기준입니다.",
  // Q-나 (12-04, gauntlet/listenLine.js): the season's own rate on the same reading row -- 사건 06's first board, once, after the first hour's mirror. A season's rate, never a push's odds. No digit: every number is a blank.
  listen: "내 BUST 비율 {rate}% / BUST 문 {gate}% · 심박이 빨라지면 확정 — 듣는 손은 약 {heard}%",
  listenSpoken: "사건 {code}까지 내 BUST 비율은 {rate}%, BUST 문은 {gate}%입니다. 심박을 듣는 손은 심박이 빨라지면 확정하고, 그 손의 BUST 비율은 약 {heard}%입니다.",
};
export default sceneRatesCopy;

localizeTables("screens", { sceneRates: sceneRatesCopy });
