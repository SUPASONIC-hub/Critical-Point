import { localizeTables } from "../locale.js";

/**
 * The table (판; GauntletStage.jsx with the hand, the notices, the stance row
 * and the ledger beside it, and the readouts of tableReadout.js): the words it
 * prints, read by key so another language can be laid over them
 * (src/locale.js, 다국어 틀). The Korean is the screen's own, moved here
 * unchanged. `{blank}`s are filled with `fill`; a `{particle}` is the Korean
 * particle its word takes, which another language leaves out.
 */
const tableCopy = {
  // The 현재 위험 cell's line (tableMeters.js describeDanger).
  danger: {
    inBand: "벽 구간 안",
    inReach: "밀면 벽 사정권",
    distance: "벽까지 최소 {distance}",
  },
  stage: {
    label: "임계점 테이블",
    pot: "이번 판",
    // A marked board's label in pot's place (GauntletStage `getBoardMark`): C-10's act end, C-7's pass.
    markPeak: "고점 판",
    markBreather: "숨 고른 판",
    // G1·G2·G3·G6·G7 (the next rules, nextTableRules.js): 눈에 띔, LOCK 닫힘, 결재 판, 숨 고르기.
    markSign: "결재 판",
    // 11-e (caseSteps.js, 1안): the tables left before the case's 결재 판, and on it, that its chips are 1.5 times thicker. Display only.
    toSign: "결재까지 {left}판",
    signApplied: "판돈 ×{chips} 적용됨",
    exposure: "눈에 띔 {points}",
    exposureChance: "열기 {heat} 밑 확정은 적발 위험 {risk}/{most}",
    exposureSpoken: "눈에 띔 {points}/{most}: 열기 {heat} 밑에서 확정하면 적발될 수 있고, 적발되면 이번 판돈을 잃고 연속이 반으로 준다. 쌓일수록 잘 걸린다. 방향을 바꾸면 풀린다.",
    exposureCleared: "이 카드로 방향을 바꾸면 눈에 띔이 풀리고, 연속은 반으로 준다.",
    exposureShield: "EXPOSE 충전으로 이번 확정은 적발되지 않는다.",
    caught: "눈에 띄어 적발: 이번 판돈 없음, 연속이 반으로.",
    lockShut: "LOCK 닫힘",
    lockShutReason: "지금은 못 누름 — 들고 온 연속이 이미 LOCK 상한 ×{cap}을 채워 더할 것이 없다.",
    lockStrikeHot: " STRIKE로 열기 {heat} 이상에서 확정하면 상한이 ×{cap}.",
    signOpen: "결재 판, 판돈 {chips}배, 벽 한 칸 보임: 벽은 {cell} 이상.",
    signCell: "벽 {cell}부터",
    breath: "숨 고르기",
    // G15: beside 숨 고르기, where the BUST before this board went.
    breathBust: "지난 판 {heat}에서 터짐",
    breathHotWall: " · 이번 판 벽 +{wall}",
    chargeLeak: "충전이 새기 시작했다. 지금 확정하거나 다시 눌러라.",
    breathLabel: "숨 고르기: 시계 {seconds}초를 쓰고 열기를 {gauge} 내리고 벽을 {wall} 뒤로. 첫 밀기 전 한 번.",
    breathDone: "숨을 골랐다. 열기 {gauge} 내려 {to}, 벽이 {wall} 뒤로 갔다.",
    combo: "콤보",
    runPot: "판돈",
    vault: "금고",
    // The KD은행 계좌 (moneyFeedback.js, MoneyBurst.jsx): the case pot and the
    // vault together, the last hand's change after 방금 (read with its sign;
    // the arrow is not read) and, a tap away, the season's won and lost
    // columns, filled signed. docs/canon.md names the account; check:canon
    // holds the three languages to it.
    purse: "KD은행 계좌",
    purseJust: "방금",
    purseChange: "방금 판 {change}",
    purseSeason: "시즌 누적 획득 {gained} · 손실 {lost}",
    streak: "연속",
    best: "최고",
    audit: "감사",
    // G17: beside the count, one cash under the line from its limit.
    auditWarn: "낮게 끊으면 감사",
    links: "연결",
    lockCap: "상한",
    lockMultiplier: "배율",
    lockResource: "자원",
    clock: "남은 시간 {seconds}초",
    rulesLabel: "현재 적용 중인 변형 규칙",
    rulesHead: "적용 중인 규칙",
    gaugeLabel: "열기 게이지",
    gaugeText: "열기 {gauge}, {scouted}벽은 {min}에서 {max} 사이 어딘가",
    gaugeScouted: "조회한 ",
    heat: "열기",
    safe: "안전선 ×{count}",
    safeLabel: "안전선 ×{count}, 안전선까지 밀기 {count}번, 열기 {gauge}까지",
    clockHeat: "시계 열기",
    // 9-a (RULES_MARK 17): the heat this window's own start added, said before the first push.
    startHeat: "시작 열기 +{heat}",
    startHeatLabel: "이 판은 시작 때 열기 +{start}, 지금 {heat}",
    bpm: "심박",
    sedated: "교란",
    caseFile: "사건 파일",
    briefChallenge: "이 장면의 챌린지: {challenge}.",
    briefPot: "현재 판돈: {pot}. 벽에 닿으면 금고 밖 판돈은 사라진다.",
    briefRules: "이번 판 규칙: {rules}.",
    briefNext: "다음 밀기 예고: 열기 {gauge} → {low}–{high}{clock}.",
    // B5 (11-18): what the stake clock takes if the next push crosses a tier, said before the push (stakeClock.js).
    nextClock: " · 시계 최대 −{cut}초",
    // B5 seen (N43, 3rd step): the seconds the stake clock just took, beside the clock for a moment, a push's cut or the creep's.
    clockCut: "−{cut}초",
    situationLabel: "현재 상황판",
    risk: "현재 위험",
    wallRange: "벽 {min}–{max}",
    ifCommit: "확정하면",
    pickFirst: "카드를 먼저",
    nextRules: "다음: {rules}",
    ifPush: "밀어붙이면",
    multiplierOnly: "배율만 상승",
    fail: "실패",
    handCount: "카드 {count}장",
    push: "밀어붙인다",
    pushDetail: "열기 {gauge}, 다음 열기 {low}에서 {high}{clock}",
    lockCapped: "상한 도달",
    lockPrice: "−{seconds}초",
    steadyCold: "열기가 없어 지금은 식힐 것이 없다. 한 번 민 뒤에 충전하라",
    lockDetail: "지금 충전 {charge}. 누를 때마다 자원 배율이 오르고 시간이 {seconds}초 줄어든다.",
    lockAtCap: "칩 배율이 {cap}배에 닿아 이번 판에는 더하지 않는다.",
    lockUnderCap: "칩 배율은 LOCK으로 {cap}배까지만 오른다.",
    lockStance: " {charge} 이상 충전해 확정하면 다음 판에서 치른다.",
    sealed: "봉인됨",
    pickCard: "카드를 고른다",
    commit: "확정",
    oneMore: "한 번 더",
    holdToCommit: "꾹 눌러 확정",
    holdHint: "길게 눌러야 확정",
    holdHelp: "길게 눌러 확정",
    // The heart's button (I): drawn as the icon alone, named for the one line it asks the voice for.
    listen: "지금 상황 듣기",
  },
  // The key line over the hand: each word after its key.
  keys: {
    stake: "걸기",
    push: "밀기",
    stance: "자세",
    scout: "조회",
    commit: "확정",
    save: "저장",
    // The rest of the table's keys (PC audit 11-30): the read-out, the safe pushes, save and leave, and 확정 held on the closing scene.
    status: "상황",
    safe: "안전선",
    leave: "나가기",
    held: "길게",
  },
  notices: {
    lostKicker: "이 판은 다른 탭에서 잡혔다",
    lostText: "한 판은 한 테이블에서만 걸 수 있다. 이 탭의 판은 멈췄다.",
    reload: "다시 불러오기",
    heldKicker: "이 판은 다른 탭에서 걸려 있다",
    heldText: "다른 탭(또는 이전 세션)에서 카드를 걸어 둔 판이다. 여기서 이어가면 그 판은 떠난 판이 되어 벽에 닿은 것으로 끝난다. 아직 그 탭에서 하는 중이면 그대로 둔다.",
    claim: "여기서 이어가기 · 그 판은 잃음",
    leave: "그 탭에 두기",
    slamTimeout: "시간이 먼저 끝났다",
    slamAbandon: "테이블을 떠났다",
    slamWall: "벽은 {wall}에 있었다",
    slamPot: "판돈",
    slamStill: "심장이 멈춘 자리에서 벽이 드러났다.",
    slamCombo: " · 논리 콤보 {streak}",
    // G30 (RULES_MARK 9): a cash this close under the real wall, paid ×{bonus}.
    slamEdge: "아슬아슬 ×{bonus} · 벽까지 {gap}",
    equipped: "장착",
    dropped: "· {name} 내려놓음",
    logicWord: "논리 ",
    comboWord: "콤보",
    firstCard: "첫 카드부터",
    relicsLabel: "장착한 도구",
    scout: "조회",
    scouted: "조회함",
    // 10-b (RULES_MARK 19): the case's first look after it opened a record costs no 믿음.
    scoutFree: "조회 무료",
    scoutFreeLabel: "조회 무료: 이 사건 기록 덕분 · 벽 {min}–{max} · 시간 {seconds}초",
    // G13: {trust} climbs within a case (2, 3, ...), so no particle rides on the number.
    scoutLabel: "벽 {min}–{max} · 조회, 믿음 {trust} · 시간 {seconds}초",
    // 14-a (RULES_MARK 27): a case sells six paid looks (SCOUT_CASE_CAP); {left} of them are left (the record's free look is outside them), said in the button's name.
    scoutLeftLabel: "이 사건 조회 {left}번 남음",
    narrow: "좁히기",
    narrowLabel: "벽 {min}–{max} · 좁히기, {width}칸으로 · 믿음 {trust} · 시간 {seconds}초",
    glossaryCard: "카드 {number}: {label} ({type})",
    glossaryMastery: "시즌 숙련: LOCK을 충전한 채로 확정한 판의 수. 자세마다 {goal}판을 채우면 새 판의 규칙이 바뀐다 (STRIKE {strike} · STEADY {steady} · EXPOSE {expose}).",
  },
  hand: {
    label: "카드",
    type: "방향 ",
    faceDown: "칩과 소모가 가려진 카드",
    noBurn: "소모 없음",
    // The tag on a card whose cash makes a link (B2, GauntletHand.jsx).
    link: "연결",
    fractureTax: "균열 청구 ",
    overclock: "오버클럭 칩 ",
    preview: "선택한 카드의 상세 영향: ",
    crack: "균열 후보",
    more: "외 {count}",
    // G47 (RULES_MARK 13): on a staked card that brings 사람 피해 (nextTableRules.js SKILL_HARM_MULTIPLIER).
    halfHarm: "×{at} 이상 확정하면 사람 피해 절반",
    // G48 (RULES_MARK 15): the same, with the share at ×{quarter} (nextTableRules.js SKILL_HARM_QUARTER); story mode keeps halfHarm. {share} is the season's (17-d: 4 before RULES_MARK 35, 8 from it).
    quarterHarm: "×{at} 이상 확정하면 사람 피해 절반, ×{quarter} 이상이면 1/{share}",
    seal: "최고 칩 봉인",
    locked: "잠김 · {reason}",
  },
  // 9-b 마지막 답 미리보기 (게임성 9차, 3안; src/finalePreview.js): the line on each last answer's card.
  finalePreview: {
    weight: { witness: "{label} +{weight}", control: "{label} +{weight}", burn: "기록 봉인" },
    toward: "이 답이면 → {ending} 쪽",
    towardShaky: "이 답이면 → {ending} 쪽 · 판에 따라 바뀔 수 있음",
    // What a screen reader is told first.
    srLabel: "이 답의 결말 미리보기: ",
  },
  stance: {
    // The engine's profiles are written for the engine; the row prints these.
    modes: {
      strike: "배율 빠르게 · LOCK 1.5배까지",
      steady: "배율 작게 · 민 뒤 LOCK마다 냉각",
      expose: "카드의 자원 효과 증폭",
    },
    label: "자세 · {stance} 숙련 {count}/{goal}",
    mastery: "시즌 숙련 ",
    mastered: "완성",
    blocked: "판이 열려 있을 때만 자세를 바꿀 수 있다.",
    // G5 6막 진술 고정: the recorded stance's line, and why the row is shut.
    fixed: "조서에 남은 자세 · 사건 끝까지",
    fixedBlocked: "이번 사건은 첫 확정의 자세가 조서에 남아, 사건이 끝날 때까지 바꿀 수 없다.",
    detail: "시즌 숙련: 충전한 채로 확정한 판",
  },
  ledger: {
    lost: "벽에 {busts}번 닿아 판돈 {pot}{particle} 잃었다. 금고에 들어간 것만 남는다.",
    clean: "한 번도 벽에 닿지 않았다. 더 밀 수 있었는지는 벽만 안다.",
    unplayed: "아직 테이블에 앉지 않았다.",
    title: "테이블 장부",
    subtitle: "금고로 들어간 것과, 벽이 가져간 것",
    vault: "금고",
    season: "시즌 누적",
    best: "최고 배율",
    cashes: "확정 {count}회",
    pushes: "밀어붙임 {count}회",
    combo: "논리 콤보",
    caseBest: "이 사건 최고",
    comboPot: "콤보 판돈",
    comboShare: "콤보가 얹은 몫",
    potLost: "잃은 판돈",
    potBanked: "번 판돈 {pot}",
    relics: "장착한 도구",
    // G6 결재 판 (the next rules): the case's last board, drawn larger than the rest.
    sign: "결재 판",
    signCash: "{multiplier}에 확정 · +{pot}",
    signBust: "BUST · 판돈 {pot} 잃음",
    signNote: "사건의 마지막 판, 판돈 {chips}배",
  },
  // tableReadout.js: the readouts the table, the reveal and the archive print.
  readout: {
    clockHeat: "시계가 올리는 열기 {value}배",
    // MARKET SHOCK (weeklyRules.js), on the case's result: what the shock did to the case's stacked pot, signed.
    caseShock: "시장 충격 {change}",
    nextBusted: "다음 판은 벽에 닿은 대가로 바뀐 규칙으로 시작한다.",
    nextColdFeet: "한 번도 밀지 않고 멈춘 대가로 다음 판의 가장 비싼 카드가 봉인된다.",
    nextRecalculated: "이번 열기와 소모가 다음 판의 환경을 다시 계산한다.",
    causes: {
      cash: "직접 확정했다",
      push: "한 번 더 밀었다",
      creep: "시계가 올린 열기가 벽에 닿았다",
      timeout: "시계를 방치했다",
      abandon: "걸어 둔 판을 떠났다",
      focus: "LOCK이 올린 열기가 벽에 닿았다",
    },
    causeBust: "열기가 벽에 닿았다",
    // The logic streak's two directions and a card that leans neither way (C-3, getDirectionParts):
    // the tag prints the name and a phone clips `directionAfter`; `side` is the name in a sentence.
    directions: { people: "사람", position: "자리", even: "중립" },
    directionAfter: " 쪽",
    side: "{direction} 쪽",
    logicPaid: "논리 콤보 {streak}, 배율 {bonus}.",
    logicGrow: "{side}{particle} 이어 갔다. {paid}",
    logicBuild: "{side} {held}/{hold}. 같은 방향 세 번째부터 콤보가 오른다. {paid}",
    // The same with FIELD NOTES (C-7), whose hold is one window shorter.
    logicBuildShort: "{side} {held}/{hold}. 같은 방향 두 번째부터 콤보가 오른다. {paid}",
    logicSwitch: "열기가 오른 판에서 {side}{particle} 바꿨다. 전환으로 콤보가 올랐다. {paid}",
    logicKeep: "지키던 방향의 카드가 이 장면에 없었다. 콤보는 그대로다. {paid}",
    logicKeepEven: "어느 쪽으로도 기울지 않은 카드였다. 콤보는 그대로다. {paid}",
    logicBreak: "열기가 오르지 않았는데 {side}{particle} 바꿨다. 논리 콤보는 0, 다시 1/{hold}부터 센다.",
    logicBustKept: "벽에 닿았지만 논리 콤보 {streak}{particle} 남았다.",
    logicBustLost: "벽에 닿아 논리 콤보가 끊겼다.",
    logicLog: "논리 콤보 {streak} · 배율 {bonus} · +{pot}",
    moves: { grow: "이어 감", build: "쌓는 중", switch: "전환", keep: "유지", break: "끊김" },
    firstCard: "첫 카드부터 센다",
    canSwitch: "전환 가능",
    combo: "논리 콤보 {streak}",
    spoken: "논리 콤보 {streak}, 배율 {bonus}배. {hold}.",
    spokenMove: " 이 카드로 {move}.",
    spokenOpen: " 열기가 올라 방향을 바꿔도 콤보가 오른다.",
    // 11-a (RULES_MARK 20): a combo built only by holding one side stops at ×{held}; a change of side when the heat rose lets it go to ×{full}.
    heldCap: "같은 방향만 ×{held}까지",
    canSwitchFull: "전환 가능 · 바꾸면 ×{full}까지",
    spokenHeldCap: " 같은 방향만 지킨 콤보는 배율 {held}배에서 멈춘다. 열기가 오른 판에서 방향을 바꾸면 {full}배까지 오른다.",
    cardMove: "(콤보 {move})",
    reframeName: "판을 다시 짠다",
    clockOpened: "읽는 시간이 끝나 판이 열렸다. 시계가 흐른다",
    clockFive: "5초 남았다",
    clockTen: "10초 남았다",
    clues: "단서 {count}개",
    baseRules: "기본 규칙",
    rulesStable: "규칙 안정. 지금은 판돈과 벽만 읽으면 된다.",
    rulesLift: "{rules} 해제 조건: 사건 결과까지 살아남아 판돈을 금고로 넘겨라.",
    overdrive: {
      ready: { label: "오버클럭 준비", text: "지금 확정하면 다음 판은 칩 2배, 밀기 폭 증가", short: "다음 판 칩 2배" },
      live: { label: "이어짐", text: "한 번 더 ×{multiplier}+ 확정하면 오버클럭", short: "한 번 더 ×{multiplier}+ → 오버클럭" },
      held: { label: "유지", text: "이번 판도 ×{multiplier} 이상으로 확정해야 이어진다", short: "이번 판도 ×{multiplier}+ 확정" },
      ignition: { label: "점화", text: "확정하면 오버클럭 연속 1단계", short: "확정하면 연속 1단계" },
      dormant: { label: "꺼짐", text: "×{multiplier} 이상 확정부터 연속이 켜진다", short: "×{multiplier}+ 확정부터 연속" },
    },
    // G46 (RULES_MARK 12): the chain counts cashes made with the heartbeat at {bpm} or over (nextTableRules.js HOT_CASH_BPM).
    overdriveBpm: {
      live: { label: "이어짐", text: "한 번 더 심박 {bpm}+에서 확정하면 오버클럭", short: "한 번 더 심박 {bpm}+ → 오버클럭" },
      held: { label: "유지", text: "이번 판도 심박 {bpm} 이상에서 확정해야 이어진다", short: "이번 판도 심박 {bpm}+ 확정" },
      dormant: { label: "꺼짐", text: "심박 {bpm} 넘게 두 번 끊으면 오버클럭", short: "심박 {bpm}+ 두 번 → 오버클럭" },
    },
    rulesOn: "{rules} 적용 중",
    rulesHidden: "숨은 규칙 적용 중",
    rulesQuiet: "규칙 안정",
  },
  // tableVoice.js: what the table says aloud in its one polite region.
  voice: {
    holdArmed: "한 번 더 누르면 확정된다",
    holdHint: "길게 눌러야 확정된다",
    push: "열기 {gauge} · {danger}",
    wall: "지금 열기 {gauge} · {danger}",
    stance: "충전 {focus} · 확정하면 다음 판 {label} · {title}",
    scout: "조회했다(믿음 −{trust}). 벽은 {min}에서 {max} 사이 어딘가",
    // 10-b (RULES_MARK 19): the look the case's record made free.
    scoutFree: "기록 덕분에 무료로 조회했다. 벽은 {min}에서 {max} 사이 어딘가",
    scoutNarrow: "더 좁혔다(믿음 −{trust}). 벽은 {min}에서 {max} 사이 어딘가",
    // {hand} is the last hand's ±N, signed by the code (formatChange).
    bank: "이번 판 {hand} · 판돈 {pot} · 금고 {vault}",
    act: "{act}막 시작 · 사건 {case}",
    // The stake clock (B5): the heat crossed a tier and the clock moved by {cut} seconds.
    stakeClockCut: "열기 {gauge} · 시계 {cut}초 줄었다 · 남은 {seconds}초",
    stakeClockBack: "열기 {gauge} · 시계 {cut}초 돌아왔다 · 남은 {seconds}초",
    // Asked for by key I or the heart's button (describeStatus): what the screen shows, never the wall.
    status: "열기 {gauge} · {danger} · 판돈 {pot} · 남은 {seconds}초 · 심박 {bpm}",
  },
  // tableAfterword.js: what a closed window still says about itself, and the
  // recap over the next scene's reaction.
  afterword: {
    // G30: put before nextPush on a cash close under the wall.
    edge: "아슬아슬 ×{bonus} · 벽까지 {gap}. ",
    nextPush: "한 번 더 밀었다면 +{step} → {gauge}, 벽 {wall}: {outcome}.",
    nextSafe: "갈 수 있었다",
    nextBust: "BUST였다",
    tell: "심박은 벽을 {heard}쯤으로 들었다(실제 {wall}).",
    // {share} is a whole percent with its sign, written by the code: what the case kept against a hand that saw the wall, never the odds of a push.
    caseRead: "이번 사건: 벽을 본 사람의 {share}만큼 벌었습니다.",
    wallTail: " (벽 {wall})",
    bustOnPush: "직전 판 · {pushes}번째 밀기에서 BUST{tail}",
    bustAfter: "직전 판 · {pushes}번 밀고 BUST{tail}",
    cashed: "직전 판 · {pushes}번 밀고 열기 {gauge}에서 확정{tail}",
    cashedNoPush: "직전 판 · 밀지 않고 확정{tail}",
    vaultPerCase: "사건당 금고 {vault}",
  },
  // 9-f 「다음 문턱」 (nextThreshold.js, NextThreshold.jsx): the flag under the heat bar's tick, and the pulse's line.
  threshold: {
    short: { chain: "연쇄", record: "기록", harmHalf: "피해 1/2", harmQuarter: "피해 1/{share}", audit: "감사" },
    long: { chain: "OVERCLOCK 연쇄", record: "기록 열림", harmHalf: "사람 피해 1/2", harmQuarter: "사람 피해 1/{share}", audit: "감사 1건", strike: "STRIKE 상한 올라감" },
    gap: "{gap} 남음",
    reach: "밀면 넘음",
    reachMaybe: "밀면 넘을 수 있음",
    spoken: "다음 문턱 열기 {heat}: {what}, {tail}",
    // Q-나 (12-04, listenLine.js): 사건 06's first board, once, for a season whose BUST rate stood near the third door at the mirror. No digit here: every number is a blank.
    listen: "내 BUST 비율 {rate}% / BUST 문 {gate}% · 심박이 빨라지면 확정 — 듣는 손은 약 {heard}%",
    listenSpoken: "사건 {code}까지 내 BUST 비율은 {rate}%, BUST 문은 {gate}%입니다. 심박을 듣는 손은 심박이 빨라지면 확정하고, 그 손의 BUST 비율은 약 {heard}%입니다.",
    // 10-c 지난 회차 흔적 (selfTrace.js): the run before's hand on this table, never this run's wall.
    past: { last: "지난번 {what}", before: "그전 {what}", cash: "{heat}에서 확정", bust: "{heat}에서 BUST", spoken: "지난 회차 당신의 손: {list}. 벽은 회차마다 새로 정해집니다." },
  },
};
export default tableCopy;

localizeTables("screens", { table: tableCopy });
