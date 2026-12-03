import { localizeTables } from "../locale.js";

/**
 * N1 막 끝 중간 결산 (2026-11-12, Q2 (1)): what the mid-season card says on the
 * act card that follows 프롤로그, 사건 18 and 사건 36 (ActTally.jsx), and what
 * its picture and copied line say (actTally.js). Read by key so another
 * language can be laid over them (src/locale.js, 다국어 틀). Display only: the
 * card reads the season's stored summaries and changes nothing.
 */
const actTallyCopy = {
  heading: "중간 결산 · {end}",
  // What closed before the act card, by the case the card opens.
  ends: {
    case01: "프롤로그 끝",
    case19: "3막 끝 · 사건 18",
    case37: "6막 끝 · 사건 36",
    // N23: the small one on 사건 07's report.
    case08: "1막 끝 · 사건 07",
  },
  // The corner of the picture, where the finale's says SEASON 01 · FINAL RECORD.
  corners: {
    case01: "PROLOGUE · MIDSEASON",
    case19: "ACT 3 · MIDSEASON",
    case37: "ACT 6 · MIDSEASON",
    case08: "ACT 1 · MIDSEASON",
  },
  habit: "지금까지의 판단 유형",
  habitPending: "아직 이름 붙지 않은 판단",
  stake: "가장 큰 판돈",
  stakeKept: "{pot} · {where}에서 금고로",
  stakeLost: "{pot} · {where}에서 벽에 잃음",
  stakeNone: "아직 금고에 넣은 판돈이 없습니다",
  // The picture's one line beside the 논리 유지력.
  stakeShort: "가장 큰 판돈 {pot}",
  caseNo: "사건 {code}",
  prologueNo: "프롤로그 {n}",
  ending: "가까운 결말",
  // The next nearest ending, with what it lacks (src/nearestEnding.js; the gaps are the report's words).
  nearLine: "한 걸음 옆: {ending}까지 {gaps}",
  // 9-c·9-d (12-01): one more line on the act cards of 사건 19 and 37 (actTally.js `buildStandingLine`).
  // The cases are the main story's 55; a side story is not counted.
  collapse: {
    title: "붕괴선",
    short: "{harmLabel} 사건당 {perCase} / {gate}",
    under: "남은 사건 {left}편을 사건당 {allow} 아래로 닫으면 선을 넘지 않습니다",
    over: "선을 넘었습니다. 남은 사건 {left}편을 사건당 {allow} 아래로 닫으면 다시 선 아래입니다",
    shut: "남은 사건 {left}편을 피해 없이 닫는 것만으로는 선 아래로 돌아오지 못합니다",
    covers: " · 보상금 남은 횟수 {n}",
    // 사건 18 회복 1안 (12-02): the next payment's price beside how many are left, and the BUST door (actTally.js `readBustDoor`).
    nextPay: " · 다음 보상금 {cost} (남은 {n}번)",
    bust: "BUST 문 {rate}% / {bustGate}%",
    // Said in place of the line above, which reads as two bare numbers.
    bustSpoken: "BUST 문: 이번 시즌 BUST {rate}%, 한계 {bustGate}%",
    bustOpen: " · 사건당 {harmGate} 이상에서 BUST가 {bustGate}%에 닿으면 붕괴",
    bustShut: " · 닿음: 사건당 {harmGate} 아래로 내리거나 BUST를 {bustGate}% 아래로",
    // 16-c (12-03): the third door from 0.8 of it (actTally.js `readRecklessDoor`), its own line or a tail on the one above.
    recklessOpen: " · 피해와 상관없이 {bustGate}%에 닿으면 붕괴",
    recklessShut: " · 닿음: BUST를 {bustGate}% 아래로",
    recklessAlso: " · BUST만 {bustGate}%여도 붕괴",
  },
  pace: {
    title: "다음 막 목표",
    lead: "남은 사건 {left}편 동안 {items}",
    items: {
      trust: "{label} 사건마다 약 +{pace}",
      legitimacy: "{label} 사건마다 약 +{pace}",
      capital: "{label} 사건마다 약 +{pace}",
      trustOver: "{label} 사건마다 약 −{pace}",
      coldGap: "{legitimacy}−{trust} 차이 사건마다 약 +{pace}",
      pactGap: "{trust}−{legitimacy} 차이 사건마다 약 +{pace}",
      clues: "단서 약 {count}개 더",
      reframes: "판 다시 짜기 약 {count}번 더",
    },
  },
  // The makers' line under the three rows.
  note: "막이 바뀌는 자리에서 우리가 지금까지를 한 장에 묶었습니다. 점수와 결말은 아직 정해지지 않았습니다.",
  shareLine: "「임계점: CRITICAL POINT」 시즌을 {end}까지 왔습니다. 판단 유형은 '{habit}', 가까운 결말은 '{ending}'.",
  // The two buttons and what a press says (ResultCardShare.jsx, with these words).
  buttons: {
    shareLabel: "중간 결산 카드 공유",
    saveLabel: "중간 결산 카드 저장",
    making: "카드를 만드는 중입니다.",
    saved: "중간 결산 카드를 저장하고 소개 문구를 복사했습니다.",
    savedUncopied: "중간 결산 카드를 저장했습니다. 문구는 복사하지 못했습니다.",
    shared: "중간 결산 카드를 공유했습니다.",
    failed: "카드를 만들지 못했습니다. 다시 눌러 주세요.",
    note: "카드에는 이름이 들어가지 않습니다.",
  },
};
export default actTallyCopy;

localizeTables("screens", { actTally: actTallyCopy });
