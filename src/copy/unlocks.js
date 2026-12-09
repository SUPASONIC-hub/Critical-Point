import { localizeTables } from "../locale.js";

/**
 * What a prologue's (and, since C-4, 사건 01 to 03's) first briefing says about the rules it turns on
 * (gauntlet/tableUnlocks.js, shown by SceneBriefing.jsx): the line over them
 * and the lines, case by case, read by key so another language can be laid
 * over them (src/locale.js, 다국어 틀). The Korean is the ladder's own, moved
 * here unchanged; `{cap}` and `{charge}` are the engine's LOCK_CAP and
 * STANCE_CHARGE, filled in when the ladder is built. Why each line says what it
 * says is written beside the step in tableUnlocks.js.
 */
const unlocksCopy = {
  kicker: "NEW PROTOCOL · 이번 사건부터 규칙이 늘어납니다",
  // 「고점 판」 (C-10, tableUnlocks.js PEAK_CASES): an act's last case, over its first briefing.
  // `{wall}` and `{chips}` are tableRules.js PEAK_WALL and PEAK_CHIPS.
  peak: {
    kicker: "PEAK TABLE · 고점 판",
    intro: ["막의 마지막 사건입니다. 이 사건의 판은 모두 벽이 {wall} 가까워지고 칩이 {chips}배입니다."],
  },
  // 9-e (3안, RULES_MARK 17): a new choice as a card of its own (UnlockCards.jsx).
  // `{at}` and `{count}` are the card's place and the cards on the page.
  cards: {
    counter: "새 규칙 {at}/{count}",
    next: "다음 규칙",
    done: "알겠습니다",
    again: "다시 보기",
    seen: "새 규칙을 확인했습니다: {names}",
    practice: "연습 · 판에 영향 없음",
    titles: {
      stance: "자세",
      relics: "도구",
    },
    stance: {
      ask: "자세를 눌러 보세요. LOCK 한 번이 무엇을 키우는지 막대가 보여 줍니다.",
      bars: { chips: "칩 배율", cool: "식힘", resources: "자원" },
      // A bar's filled blocks, said (the blocks are drawn only).
      level: "3칸 중 {level}칸",
      modes: { strike: "배율이 먼저 큽니다", steady: "민 뒤에 열기를 식힙니다", expose: "자원 쪽이 큽니다" },
    },
    relics: {
      ask: "도구 하나를 골라 칸에 넣어 보세요. 진짜 고르기는 사건이 닫힐 때입니다.",
      offer: ["도구 A", "도구 B", "도구 C"],
      slots: "칸 {held}/{slots}",
    },
  },
  steps: {
    prologue01: {
      kicker: "FIRST TABLE · 이 판은 이렇게 합니다",
      intro: [
        "밀면 열기와 배율이 오릅니다. 벽에 닿기 전에 확정하십시오. 심박이 빨라지면 벽이 가깝습니다.",
        "벽에 닿으면 이 사건에 걸린 판돈 전부를 잃습니다. 금고에 넣은 것은 그대로입니다.",
      ],
    },
    prologue02: {
      intro: [
        "같은 방향(사람 쪽 또는 자리 쪽)의 카드를 세 번 잇달아 고르면 논리 콤보가 쌓이고 배율이 커집니다. 지난 판을 더 뜨겁게 닫았다면 방향을 바꿔도 콤보가 이어집니다. '관점 전환' 점수는 생각 유형을 고르게 쓸수록 오르니, 방향은 지키고 유형은 바꿔도 됩니다.",
        "벽에 닿으면 다음 판은 카드가 가려집니다.",
      ],
      // 12-a (RULES_MARK 23): the wall alone until 사건 04.
      introTwentyThree: [
        "같은 방향(사람 쪽 또는 자리 쪽)의 카드를 세 번 잇달아 고르면 논리 콤보가 쌓이고 배율이 커집니다. 지난 판을 더 뜨겁게 닫았다면 방향을 바꿔도 콤보가 이어집니다. '관점 전환' 점수는 생각 유형을 고르게 쓸수록 오르니, 방향은 지키고 유형은 바꿔도 됩니다.",
        "벽에 닿으면 다음 판은 벽이 3 가까워집니다. 사건 04부터는 카드도 가려집니다.",
      ],
    },
    prologue03: {
      intro: [
        "한 번도 밀지 않고 확정하면 다음 판에서 가장 비싼 카드가 봉인됩니다.",
        "열기 60 이상에서 확정하면 다음 판은 열기를 안고 시작하고 시간이 줄어듭니다.",
        "조회를 누르면 믿음 1과 시간 3초를 쓰고 벽 구간이 20칸 폭으로 좁혀집니다. 판마다 한 번이고, 벽이 그 한가운데 있다는 뜻은 아닙니다. 한 번 더 누르면 믿음 2를 더 쓰고 14칸으로 좁힙니다.",
      ],
    },
    prologue04: {
      intro: [
        "가장 크게 태운 자원은 다음 판에서 1.5배로 청구됩니다.",
        "카드를 건 뒤 LOCK을 누르면 자원 배율이 오르고, 칩 배율은 1.5배까지 오릅니다. 누를 때마다 시간이 줄어듭니다.",
      ],
    },
    prologue05: {
      intro: [
        "자세는 LOCK이 무엇을 키울지 정합니다. STRIKE는 배율(1.5배 상한에 가장 빨리), STEADY는 식힘(PUSH 뒤에만), EXPOSE는 자원입니다.",
        "사건이 닫힐 때마다 도구 3개 중 하나를 고릅니다. 도구는 5개까지 들고, 다 차면 하나를 내려놓고 바꿉니다.",
        "칩 배율이 {cap}배에 닿은 뒤의 LOCK은 이번 판 배율에 더하지 않고, {charge} 이상 충전해 확정하면 다음 판에서 치릅니다.",
      ],
    },
    // 사건 01 to 03 open one rule each since C-4 (RULES_MARK 4): OVERCLOCK,
    // the audit and the links, which 프롤로그 04 opened before.
    case01: {
      // G42 (RULES_MARK 10): the chain asks for ×32 (nextTableRules.js HOT_CASH_TEN), held to it by a unit test.
      introTen: ["×32 이상으로 두 번 잇달아 확정하면 다음 판의 칩이 2배가 되고, 밀 때 오르는 열기도 커집니다."],
      // G46 (RULES_MARK 12): the chain counts cashes at heartbeat 110 or over (nextTableRules.js HOT_CASH_BPM), held to it by a unit test.
      introTwelve: ["심박 110 이상에서 두 번 잇달아 확정하면 다음 판의 칩이 2배가 되고, 밀 때 오르는 열기도 커집니다."],
      intro: ["×4 이상으로 두 번 잇달아 확정하면 다음 판의 칩이 2배가 되고, 밀 때 오르는 열기도 커집니다."],
    },
    case02: {
      // G35 (RULES_MARK 9): SMOOTH_SPAN, SMOOTH_LIMIT and AUDIT_SHARE (auditRisk.js), held to them by a unit test.
      introNine: ["이번 사건부터 감사가 판에 붙습니다. 한 사건 안에서 한 번이라도 밀고 확정한 열기가 ±1 안의 같은 자리에 5번 모이면, 사건이 닫힐 때 금고로 갈 몫의 4분의 1을 잃습니다. 끊는 자리를 바꾸면 피합니다."],
      intro: ["이번 사건부터 감사가 판에 붙습니다. 한 번이라도 밀고 열기 40 아래에서 확정하면 한 칸 차고, 60 이상에서 확정하면 2칸 줄어듭니다. 사건이 닫힐 때 4칸이 차 있으면 금고로 갈 몫의 4분의 1을 잃습니다."],
    },
    case03: {
      intro: ["이번 사건부터 연결이 판에 붙습니다. 한 자원을 8 이상 태운 카드로 확정하면, 2~4판 뒤의 한 판에서 벽이 6 가까워집니다."],
      // G32 (RULES_MARK 9): LINK_TOP_WALL, only the band's far end.
      introNine: ["이번 사건부터 연결이 판에 붙습니다. 한 자원을 8 이상 태운 카드로 확정하면, 2~4판 뒤의 한 판에서 벽 띠의 먼 끝이 10 가까워집니다."],
    },
    // 사건 04 and 05 since N18: AFTERSHOCK and SILENCE, which 프롤로그 02 opened before.
    case04: {
      intro: ["이번 사건부터 벽에 닿으면 다음 판은 열기 22에서 시작합니다."],
      introTwentyThree: ["이번 사건부터 벽에 닿으면 다음 판은 카드가 가려지고 벽이 6 가까워지며, 열기 22에서 시작합니다."],
      // 20-a (RULES_MARK 37): from 2막 (사건 08) BLACKOUT's wall is 4.
      introThirtySeven: ["이번 사건부터 벽에 닿으면 다음 판은 카드가 가려지고 벽이 6 가까워지며(2막 사건 08부터는 4), 열기 22에서 시작합니다."],
      // 21-a (RULES_MARK 38): 8막 is 6 again.
      introThirtyEight: ["이번 사건부터 벽에 닿으면 다음 판은 카드가 가려지고 벽이 6 가까워지며(2막 사건 08부터 7막까지는 4), 열기 22에서 시작합니다."],
    },
    case05: {
      intro: ["이번 사건부터 시간을 다 흘려보내 판을 잃으면, 다음 판은 심박이 벽을 알려 주지 않고 결정 시간이 30초입니다."],
    },
  },
};
export default unlocksCopy;

localizeTables("screens", { unlocks: unlocksCopy });
