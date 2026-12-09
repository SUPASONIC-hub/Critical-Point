import { localizeTables } from "../locale.js";

/**
 * The tools (relics.js) and their draft (RelicDraft.jsx): the words they
 * print, read by key so another language can be laid over them (src/locale.js,
 * 다국어 틀). The Korean is the screen's own, moved here unchanged. A tool's
 * numbers are the rule's own (tableRules.js), filled into its `{blank}`s;
 * `{particle}` is the Korean particle the number before it takes, which
 * another language leaves out. Each tool keeps its English `label` in
 * relics.js: it is already English.
 */
const relicsCopy = {
  draft: {
    full: "도구 칸 가득",
    closed: "사건 종료",
    // G33 (RULES_MARK 9): on the card the side the case closed on handed over (relics.js HANDED_BY).
    handedBy: "{name}{particle} 건넨 것",
    swapTitle: "내려놓을 도구 하나",
    title: "다음 사건에 가져갈 도구 하나",
    swapLede: "{name}{particle} 들려면 가진 도구 하나를 내려놓는다. 내려놓은 도구는 이 테이블부터 규칙을 바꾸지 않는다.",
    lede: "고른 도구는 테이블의 규칙 하나를 바꾼다. 도구는 {slots}개까지 들고, {when}. 고를 때까지 시계는 멈춰 있다.",
    ledeFull: "칸이 다 찼으니 고르면 하나를 내려놓는다",
    ledeRoom: "다 차면 하나를 내려놓고 바꾼다",
    drop: "내려놓기",
    // 12-d (display only): how many windows a held tool worked in this act (relicWork.js); "last" when a new act opens on the draft.
    work: { this: "이번 막 {count}번 일함", last: "지난 막 {count}번 일함" },
    rare: "해금",
    codexLabel: "도구 도감, {total}개 중 {count}개 해금",
    lockedTitle: "잠김 · {feat}",
    lockedSpoken: "잠김, {feat}",
    owned: ", 장착",
    codexCount: "도감 {count}/{total}",
    nextFeats: "{codex} · 다음 해금: {feat} · 나머지 {more}개 보기",
    nextFeat: " · 다음 해금: {feat}",
    allOpen: " · 모두 해금",
    back: "다른 도구 보기",
    // C-7's pass (relics.js `BREATHER`): what it gives, in the button.
    skip: "고르지 않고 {name} · {short}",
    // ... but a draft that paid for 「하나 더」 gets no breather on a pass (2026-11-05 decision): the button says only that.
    skipPaid: "고르지 않고 진행",
    // C9: the KD은행 계좌 pays at the draft (draftSpend.js). `{cost}` is the
    // price, filled formatted; a button that is off says why in `off`.
    reroll: "다시 뽑기 · {cost}",
    extra: "하나 더 · {cost}",
    refine: "도구 다듬기 · {cost}",
    refineGroup: "다듬을 도구",
    refineOption: "{name} 다듬기, 조건 배수 {boost}배로",
    spendNote: "누르면 KD은행 계좌에서 바로 빠지고, 되돌릴 수 없다.",
    // Under the note (user decision 2026-11-05, (1)): buying every time dries the vault the ending reads (check:pressure, 11-05: -52% a case against never; only when a slot is open, -3.3%).
    spendHint: "하나 더는 칸이 빌 때만. 매번 사면 결말에 쓸 금고가 마른다.",
    // G4 (relicsNext.js): under the next rules one more is once a season and the reroll is cheap.
    spendHintNext: "하나 더는 시즌에 한 번. 다시 뽑기는 싸다: 셋이 약하면 다시 뽑아라. 한 판에 도구가 겹쳐도 판돈 배수는 합쳐 {cap}배까지다(혼자 더 큰 도구는 그 값).",
    secondTitle: "하나 더 고르기",
    secondLede: "산 도구 하나를 남은 두 개 중에서 고른다.",
    off: {
      practice: "다시 하는 사건에서는 쓸 수 없음",
      story: "스토리 모드에서는 쓸 수 없음",
      record: "이 저장의 드래프트에서는 쓸 수 없음",
      used: "이번 사건에 사용함",
      picked: "이미 골랐음",
      few: "남은 도구가 하나뿐",
      short: "잔액 부족",
      season: "이번 시즌에 이미 샀음",
      none: "다듬을 도구가 없음",
    },
  },
  // By the tool's id: its name, what it does, what it says when it fires, the
  // line on the rule it softens, and the feat that unlocks it.
  relics: {
    metronome: {
      name: "메트로놈",
      text: "열기가 오른 다음 장면까지, 방향을 바꿔도 전환으로 인정된다.",
      proc: "전환을 붙잡았다",
      // G4: the condition that pays under the next rules (relicsNext.js).
      next: "방향을 바꾼 판(전환), 또는 같은 방향 6연속 뒤 첫 판에서 확정하면 판돈 +{pct}%.",
    },
    coldBlood: {
      name: "냉혈",
      text: "벽에 닿은 뒤의 AFTERSHOCK가 열기 {start}{particle} 아니라 {cold}에서 시작한다.",
      proc: "여진을 절반으로 식혔다",
      // G4: what it does under the next rules, in place of the line above.
      nextText: "BUST 다음 판은 AFTERSHOCK 없이 열기 0에서 시작하고 벽이 {wall} 물러서며, 그 판에서 확정하면 판돈 +{pct}%.",
      nextSoftens: "냉혈: AFTERSHOCK 면제",
      softens: "냉혈: 열기 {cold}에서 시작",
    },
    heatSink: {
      name: "방열판",
      text: "HEAT DEBT가 열기의 {share}분의 1만 남기고, 시간은 {seconds}초만 가져간다.",
      proc: "열 빚을 절반으로 줄였다",
      // G4: the condition that pays under the next rules (relicsNext.js).
      next: "열기 {hot} 이상에서 확정하면 판돈 +{pct}%.",
      softens: "방열판: 열기 {share}분의 1, {seconds}초",
    },
    auditContact: {
      name: "감사실 연줄",
      text: "감사팀 반재욱이 한 칸은 눈감아 준다. 감사는 {limit}칸이 차야 적발된다.",
      proc: "반재욱이 한 칸을 눈감았다",
      // G4: the condition that pays under the next rules (relicsNext.js).
      next: "한 번 이상 밀고 열기 {low} 밑에서 확정하면 판돈 +{pct}%, 눈에 띔에도 잡히지 않는다.",
    },
    carbonCopy: {
      name: "임경수의 사본",
      text: "임경수가 태우지 않은 사본이 있다. BLACKOUT이 당기는 벽을 {hold} 덜 당긴다.",
      proc: "사본이 벽을 붙잡았다",
      // G4: the condition that pays under the next rules (relicsNext.js).
      next: "BLACKOUT 판에서 확정하면 판돈 +{pct}%.",
      softens: "사본: 벽 {hold} 덜 당김",
      // 21-b (RULES_MARK 39): from 2막 it holds back 2, 1막 still 3.
      textThirtyNine: "임경수가 태우지 않은 사본이 있다. BLACKOUT이 당기는 벽을 {hold} 덜 당긴다(1막은 {firstHold}).",
      softensThirtyNine: "사본: 벽 {hold} 덜 당김(1막 {firstHold})",
    },
    testimony: {
      name: "오진우의 진술",
      text: "결정 제한시간은 설정값이었다. 시간이 다 돼 BUST해도 판돈의 {share}분의 1은 남는다.",
      proc: "시간이 다 돼도 판돈 {share}분의 1을 지켰다",
      // G4: the condition that pays under the next rules (relicsNext.js).
      next: "시간이 절반 넘게 남았을 때 확정하면 판돈 +{pct}%.",
    },
    frontPage: {
      name: "차지원의 1면",
      text: "특종이 이어져도 손이 떨리지 않는다. OVERCLOCK 판에서 밀 때 늘어나는 열기가 절반이다.",
      proc: "1면 마감 앞에서도 손이 고요했다",
      // G4: the condition that pays under the next rules (relicsNext.js).
      next: "OVERCLOCK 판에서 확정하면 판돈 +{pct}%.",
      softens: "1면: 밀기 폭 절반만 커짐",
      // 9-g (RULES_MARK 18): it takes back 1~2 of OVERCLOCK's +4~6, not half (relics.js reads these then).
      textEighteen: "특종이 이어져도 손이 떨리지 않는다. OVERCLOCK 판에서 밀 때 더 붙는 열기(+{overMin}~{overMax})가 {backMin}~{backMax} 줄어든다.",
      softensEighteen: "1면: 밀기 폭 {backMin}~{backMax} 덜 커짐",
    },
    fieldNote: {
      name: "도윤하의 현장 메모",
      text: "현장에선 두 번이면 흐름이 선다. 같은 유형 {hold}번째부터 논리 콤보가 오른다.",
      proc: "현장 메모로 콤보를 일찍 세웠다",
      // G4: the condition that pays under the next rules (relicsNext.js).
      next: "같은 쪽 논리 콤보 {side} 이상에서 확정하면 판돈 +{pct}%.",
    },
    encore: {
      name: "앙코르",
      text: "벽에 닿아 판돈을 잃어도 논리 콤보는 남는다.",
      proc: "벽에 닿고도 콤보가 살아남았다",
      // G4: the condition that pays under the next rules (relicsNext.js).
      next: "논리 콤보 {long} 이상에서 확정하면 판돈 +{pct}%.",
      unlock: "논리 콤보 {combo} 달성",
    },
    insurance: {
      name: "보험",
      text: "사건마다 한 번, 벽에 닿아도 판돈의 {share}분의 1은 남는다.",
      proc: "판돈 {share}분의 1을 지켰다",
      unlock: "판돈 {loss} 이상을 벽에 잃기",
    },
    stethoscope: {
      name: "청진기",
      text: "SILENCE가 와도 심박이 계속 벽을 가리킨다. 시간은 여전히 {seconds}초다.",
      proc: "침묵 속에서 심장을 들었다",
      // G4: the condition that pays under the next rules (relicsNext.js).
      next: "SILENCE 판에서 확정하면 판돈 +{pct}%.",
      softens: "청진기: 심박 유지",
      unlock: "SILENCE를 한 번 겪기",
    },
    kineticGrip: {
      name: "악력",
      text: "STRIKE MASTERY가 밀 때마다 얹던 열기 1을 걷어 내고, STRIKE WAKE로 깨어난 판의 칩이 {chips}배 더 두꺼워진다.",
      proc: "STRIKE 숙련이 손에 붙었다",
      // G4: the condition that pays under the next rules (relicsNext.js).
      next: "STRIKE를 끝까지 충전하고 확정하면 판돈 +{pct}%.",
      softens: "악력: 밀 때 오르는 열기 그대로",
      unlock: "STRIKE 숙련 {count}회",
    },
  },
  // 「숨 고르기」 (C-7): what passing on a draft gives (relics.js `BREATHER`).
  breather: {
    name: "숨 고르기",
    short: "+{seconds}초",
    text: "고르지 않으면 이 사건 첫 판의 시간이 {seconds}초 늘고, 벽이 {wall} 멀어진다.",
  },
};
export default relicsCopy;

localizeTables("screens", { relics: relicsCopy });
