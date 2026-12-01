/**
 * CASE 12 -- the authored scenes of the people the loan landed on.
 *
 * Eleven cases are told from inside institutions: the lab, the bank, a client,
 * a regulator's hearing. The 1,740 people the loan hurt have been a number the
 * whole season -- counted by 도윤하, cited in a hearing, split into a relay
 * table -- and never once a room the analyst walks into.
 *
 * With 추석 coming, the group announces a voluntary compensation
 * fund of 300억, on one condition: whoever takes it signs away the right to sue
 * again. The case goes to the people the fund is for. 문가을 runs a rice-cake
 * shop in 망원시장 and leads the victims' group; her husband ran 가온정밀, a
 * supplier that went under with 플로우온, and died the year after. She does not
 * thank the analyst for the dissent. She asks why a person who saw it coming
 * did not stop it.
 *
 * The emotional range is the widest in the season on purpose: the anger of a
 * room of victims, the comedy of a 추석 rush at a rice-cake shop where the whole
 * team is drafted onto the steamers, the grief of an anniversary at a columbarium
 * and a letter addressed to "the reviewer who wrote the dissent", and the plain
 * joy of the first payment landing. The case closes on whose names the
 * compensation standard includes -- the 212 from 사건 10 come due again -- and
 * the 33rd floor is waiting after it.
 */
const case12Nodes = {
  c12_start: {
    phase: "CASE 12 BRIEFING",
    title: "300억의 조건",
    speaker: "도윤하",
    text:
      "그룹이 2023-0412 대출 피해자에게 300억을 주는 '자율 배상안'을 발표했습니다. 조건은 부제소 합의(앞으로 이 일로 소송하지 않겠다는 약속)에 서명하는 것입니다. 도윤하가 공지문을 들고 옵니다. '피해자 모임 대표가 분석관님을 만나고 싶대요. 망원시장에서 떡집을 하시는 분이에요. 고맙다는 말 들으러 가는 자리는 아닐 거예요.'",
    memo: [
      "자율 배상안 총액 300억 -- 1인당 평균 1,700만 원",
      "수령 조건: 부제소 합의서 서명",
      "피해자 모임 등록 1,021명, 대표 문가을",
      "금융감독원 분쟁조정 신청 마감까지 10일",
    ],
    triggers: ["injustice", "responsibility", "affection"],
    choices: [
      {
        id: "c12_start_visit",
        label: "피해자 모임 대표부터 직접 찾아간다",
        effect: { trust: 12, humanCost: -5, time: -6, capital: -3, fatigue: 5 },
        voice: "서류보다 사람이 먼저라며, 피해자 모임 대표부터 직접 찾아간다.",
        echo: "찾아가자 떡집 셔터에 쪽지가 붙어 있습니다. '할 말은 설명회에서 합시다.' 문가을은 반길 생각이 없습니다.",
        next: "c12_mediation",
        cognition: { persistence: 2 },
      },
      {
        id: "c12_start_clause",
        label: "합의서의 부제소 조항부터 한 줄씩 읽는다",
        effect: { legitimacy: 11, time: -5, trust: -3, humanCost: 3, fatigue: 3 },
        voice: "서명하기 전에 알아야 한다며, 부제소 조항부터 한 줄씩 읽는다.",
        echo: "조항을 읽으니 '그 임직원'이라는 단어가 눈에 걸립니다. 그 단어를 설명하는 데 하루가 듭니다.",
        next: "c12_mediation",
        cognition: { inference: 2 },
      },
      {
        id: "c12_start_fast",
        label: "일단 빨리 받게 하는 것이 먼저라며 접수를 돕는다",
        effect: { capital: 9, time: 6, legitimacy: -7, trust: -4, humanCost: 3, fatigue: 1 },
        voice: "따지는 사이에도 사람들은 기다린다며, 일단 빨리 받게 접수부터 돕는다.",
        echo: "접수는 빨라집니다. 서명한 사람의 부제소 합의도 그만큼 빨리 효력을 얻습니다.",
        next: "c12_mediation",
        cognition: { risk: 2 },
      },
      {
        id: "reframe",
        label: "같은 조건이 붙은 배상안을 전부 불러온다",
        type: "reframe",
        next: "c12_mediation",
      },
    ],
  },
  c12_mediation: {
    phase: "PUBLIC PRESSURE",
    title: "왜 안 막았어요",
    speaker: "문가을",
    text:
      "분쟁조정(금융회사와 고객 사이의 다툼을 법원 대신 중재하는 절차) 설명회장, 의자 200개가 모자라 백 명 넘게 서 있습니다. 당신이 소개되자 웅성거림이 번지고, 맨 앞줄의 문가을이 일어섭니다. '반대 의견 쓰셨다면서요. 그럼 왜 안 막았어요? 쓰고 나서 지하로 내려가서, 3년 동안 뭐 하셨어요?' 누군가 '그만해요' 하고, 다른 누군가 '아니, 들어야죠' 합니다.",
    memo: [
      "설명회 참석 340명 -- 좌석 200석",
      "문가을: 남편은 협력사 가온정밀 대표, 작년 가을 부도 직후 사망",
      "참석자 다수가 자율 배상안 수령을 고민 중",
      "질문의 대상: 당신의 3년",
    ],
    triggers: ["injustice", "selfAwareness", "fear"],
    choices: [
      {
        id: "c12_mediation_own",
        label: "변명 없이 막지 못한 3년을 인정하고 사과한다",
        effect: { trust: 13, legitimacy: -3, humanCost: -5, time: -4, fatigue: 6 },
        voice: "쓰고 나서 막지 못한 건 사실이라서, 변명 없이 막지 못한 3년을 인정하고 사과한다.",
        echo: "사과를 들은 방이 조용해집니다. 문가을은 받아들이지도 거절하지도 않고 자리에 앉습니다.",
        cognition: { persistence: 2 },
      },
      {
        id: "c12_mediation_explain",
        label: "반대 의견이 어떻게 지워졌는지 기록으로 설명한다",
        effect: { legitimacy: 12, trust: -4, time: -6, humanCost: 3, fatigue: 4 },
        voice: "왜 안 막았느냐는 물음에는 사실로 답해야 해서, 반대 의견이 어떻게 지워졌는지 기록으로 설명한다.",
        echo: "기록은 정확합니다. 정확한 설명은 '그래서 당신은 뭘 했냐'는 질문에 답하지 못합니다.",
        cognition: { inference: 2 },
      },
      {
        id: "c12_mediation_ask",
        label: "대답 대신 지금 무엇이 필요한지부터 묻는다",
        effect: { trust: 10, humanCost: -6, legitimacy: 4, capital: -5, time: -7, fatigue: 5 },
        voice: "내 3년보다 이 사람들의 오늘이 급하다며, 대답 대신 지금 무엇이 필요한지부터 묻는다.",
        echo: "묻자 대답이 쏟아집니다. 서류, 병원비, 문 닫은 가게. 받아 적는 데 두 시간이 걸립니다.",
        cognition: { reframing: 2 },
      },
      {
        id: "reframe",
        label: "같은 조건이 붙은 배상안을 전부 불러온다",
        type: "reframe",
      },
    ],
  },
  c12_market: {
    phase: "THE MARKET",
    title: "추석 대목",
    speaker: "강태민",
    text:
      "'말로 하지 말고 와서 떡이나 쪄요.' 문가을의 문자에 추석 사흘 전, 모두 왔습니다. 나준혁은 30년 도장 솜씨로 송편을 찍어 칭찬을 독차지합니다. 권도현은 '이 가격이면 적자입니다'를 외치다 포장으로 쫓겨나고, 오진우는 할머니들에게 '은행 총각'으로 불려 얼굴이 빨개집니다. 문가을이 처음 웃더니, 떡을 썰다 말고 묻습니다. '배상 기준에 212명도 들어가요? 서류 없는 사람들요. 우리 모임에 그런 사람이 30명이 넘어요.'",
    memo: [
      "추석 대목 사흘 매출 -- 평소 한 달치",
      "피해자 모임 중 서류 없는 사람 31명",
      "자율 배상안 기준: 대출 서류가 있는 사람만",
      "212명 명단은 도윤하가 쓰러진 뒤로 아직 어느 기준에도 없음",
    ],
    triggers: ["affection", "trust", "injustice"],
    choices: [
      {
        id: "c12_market_include",
        label: "212명을 배상 기준에 넣어야 조정에 응하겠다고 한다",
        effect: { trust: 12, legitimacy: 6, capital: -9, time: -7, fatigue: 5 },
        voice: "빠진 사람을 두고 받는 돈은 합의가 아니라며, 212명을 배상 기준에 넣지 않으면 조정에 응하지 않겠다고 한다.",
        echo: "버티자 조정은 길어집니다. 추석 전에 받을 수 있었던 1,528명이 당신을 봅니다.",
        cognition: { persistence: 2, reframing: 1 },
      },
      {
        id: "c12_market_prove",
        label: "서류 없는 31명의 피해 증거부터 함께 모은다",
        effect: { legitimacy: 11, trust: 7, time: -8, humanCost: -4, fatigue: 6 },
        voice: "기준을 탓하기 전에 낼 것을 만들자며, 서류 없는 31명의 피해를 증명할 자료부터 함께 모은다.",
        echo: "자료를 모으자 31명이 하나씩 이름을 갖습니다. 시장 할머니 한 분은 30년치 가계부를 들고 옵니다.",
        cognition: { inference: 2 },
      },
      {
        id: "c12_market_split",
        label: "서류 있는 사람부터 받게 하고 나머지는 따로 싸운다",
        effect: { capital: 8, time: 5, trust: -6, humanCost: 5, legitimacy: -3, fatigue: 2 },
        voice: "추석이 사흘 앞이라, 서류가 있는 사람부터 먼저 받게 하고 나머지는 따로 싸운다.",
        echo: "먼저 받는 사람은 추석을 쇱니다. 서류 없는 사람들은 이번에도 다음 차례가 됩니다.",
        cognition: { risk: 2 },
      },
      {
        id: "reframe",
        label: "같은 조건이 붙은 배상안을 전부 불러온다",
        type: "reframe",
      },
    ],
  },
  c12_memorial: {
    phase: "MEMORIAL",
    title: "1주기",
    speaker: "문가을",
    text:
      "가온정밀 문성호 대표의 1주기, 문가을이 송편 세 개와 소주 한 잔을 놓습니다. 고등학생 아들 문하준이 불쑥 말합니다. '저 은행원 될 거예요. 아빠 같은 사람한테 대출 안 해 주는 은행원이요. 아니, 해 주는데 제대로 해 주는 은행원이요.' 문가을이 고개를 돌리고, 누렇게 바랜 봉투를 꺼냅니다. 겉봉에 남편의 글씨가 있습니다. '반대 의견을 쓰신 심사역님께.'",
    memo: [
      "문성호: 가온정밀 대표, 작년 가을 공장 부도 한 달 뒤 사망",
      "봉투 발견: 남편의 공장 서랍, 부치지 않음",
      "수신: '반대 의견을 쓰신 심사역님께'",
      "아들 문하준, 경영학과 진학 희망",
    ],
    triggers: ["affection", "helplessness", "selfAwareness"],
    choices: [
      {
        id: "c12_memorial_read",
        label: "그 자리에서 가족과 함께 편지를 읽는다",
        effect: { trust: 13, humanCost: -6, time: -4, legitimacy: -2, fatigue: 7 },
        voice: "혼자 읽을 편지가 아니라며, 그 자리에서 가족과 함께 편지를 읽는다.",
        echo: "함께 읽자고 하니 문가을이 벤치를 가리킵니다. 문하준이 먼저 걸어 나가 자리를 잡습니다.",
        cognition: { persistence: 2 },
      },
      {
        id: "c12_memorial_keep",
        label: "열지 않고 받아 들어 벤치에 나가 읽는다",
        effect: { legitimacy: 4, time: -2, trust: -5, humanCost: 3, fatigue: 2 },
        voice: "반대 의견을 쓰고도 막지 못한 사람이라, 그 자리에서는 열지 않고 벤치로 나가 읽겠다며 받아 든다.",
        echo: "받아 든 편지는 당신 손에 있습니다. 문하준은 유리문 앞에 남고, 문가을이 한 걸음 뒤에서 벤치까지 따라 나옵니다.",
        cognition: { risk: 1, inference: 1 },
      },
      {
        id: "c12_memorial_son",
        label: "문하준에게 은행의 판단법을 가르쳐 주기로 약속한다",
        effect: { trust: 11, humanCost: -4, capital: -5, time: -7, fatigue: 5 },
        voice: "그 다짐을 흘려듣지 않겠다며, 문하준에게 은행이 어떻게 판단하는지 직접 가르쳐 주겠다고 약속한다.",
        echo: "약속하자 문하준이 휴대폰에 당신 번호를 저장합니다. 이름 칸에 '반대 의견'이라고 적습니다.",
        cognition: { reframing: 2 },
      },
      {
        id: "reframe",
        label: "같은 조건이 붙은 배상안을 전부 불러온다",
        type: "reframe",
      },
    ],
  },
  c12_final: {
    phase: "FINAL DECISION",
    title: "1,740번째 사람",
    speaker: "문가을",
    text:
      "마지막 회의의 조정안은 자율 배상안 그대로입니다. 부제소 합의(앞으로 이 일로 소송하지 않겠다는 약속)를 포함하고, 서류 있는 1,528명만 대상이며, 오늘 서명하면 추석 전에 입금됩니다. 문가을이 한 줄에 손가락을 멈춥니다. '여기 빠진 사람들, 우리 모임에도 있어요. 남편 편지에 그렇게 쓰여 있었어요. 반대해 줘서 고맙다고, 근데 다음엔 끝까지 해 달라고. 이번이 그 다음이에요.'",
    memo: [
      "조정안 대상 1,528명 -- 212명 제외",
      "부제소 합의 포함, 오늘 서명 시 추석 전 입금",
      "거부하면 집단소송(피해자 여럿이 함께 내는 소송)으로 2~3년 예상",
      "이 선택은 33층의 빈 서명란으로 이어짐",
    ],
    triggers: ["choice", "injustice", "affection"],
    choices: [
      {
        id: "c12_final_accept",
        label: "추석 전 입금을 위해 조정안에 서명하게 돕는다",
        effect: { capital: 12, humanCost: -6, trust: 4, legitimacy: -9, time: 6, fatigue: 3 },
        voice: "추석 전에 받아야 한다며, 조정안에 서명하도록 돕는다.",
        echo: "서명하자 추석 전에 돈이 들어옵니다. 212명은 조정안의 어느 칸에도 없고, 윤상혁의 이름은 다시 불리지 않습니다.",
        cognition: { risk: 2 },
      },
      {
        id: "c12_final_amend",
        label: "212명을 넣고 부제소 조항을 빼야 서명한다고 버틴다",
        effect: { legitimacy: 13, trust: 9, capital: -10, time: -9, humanCost: 3, fatigue: 6 },
        voice: "이번이 끝까지 해 달라던 그 다음이라서, 212명을 넣고 부제소 조항을 빼야 서명한다고 버틴다.",
        echo: "버티자 그룹 측 변호사가 휴회를 요청합니다. 먼저 서명한 사람들 몫만 추석 전에 들어가고, 212명과 부제소 조항은 날짜 없는 다음 회의로 넘어갑니다.",
        cognition: { persistence: 2, reframing: 1 },
      },
      {
        id: "c12_final_both",
        label: "서류 있는 이는 지금 받고 212명은 집단소송으로 간다",
        effect: { trust: 10, legitimacy: 7, capital: -6, time: -7, humanCost: -3, fatigue: 7 },
        voice: "오늘 서명해야 추석 전에 입금되니, 서류 있는 사람은 지금 받게 하고 212명은 집단소송으로 따로 간다.",
        echo: "둘로 나누자 1,528명은 추석을 쇠고 212명은 소송을 시작합니다. 두 싸움을 동시에 하는 사람은 당신입니다.",
        cognition: { reframing: 3 },
      },
      {
        id: "reframe",
        label: "마지막으로 판을 바꿔 제안한다",
        type: "reframe",
      },
    ],
  },
};

/**
 * Everything else case 12 adds to the season, in one place. `src/nodes/casePacks.js`
 * lists the packs and `gameData.js`, `gameLogic.js` and `sceneContext.js` merge
 * each field into the table of the same job; see the field comments there.
 *
 * The voice lines. The people the loan landed on. Every line is spoken to
 * someone who paid for it, so none of them is allowed to sound like a
 * statement.
 */
export const case12 = {
  id: "case12",
  nodes: case12Nodes,
  aftermath: {
    c12_aftershock: {
      phase: "AFTERMATH",
      title: "떡 돌리는 날",
      speaker: "문가을",
      text: "첫 배상금이 들어온 날, 가게 앞에 줄이 섭니다. 문가을이 떡을 한 상자씩 돌리고, 나준혁은 '추석 잘 쇠세요'를 30번째 반복합니다. 교복 차림의 문하준이 권도현에게 '이거 왜 이렇게 적어요?'를 20번 묻고, 권도현은 20번 다 대답합니다. 해 질 무렵 문가을이 마지막 상자를 내밉니다. '이건 남편 몫이에요. 당신이 대신 받아요.' 그때 휴대폰이 울립니다. 33층의 윤상혁이, 이번에는 서명란 얘기를 하자고 합니다.",
      memo: ["첫 배상 입금 확인", "떡 상자 1,021개 -- 모임 전원", "문하준, 영수증 정리 자원봉사", "33층 호출: 이번에는 서명란에 대해"],
      triggers: ["affection", "trust", "choice"],
      choices: [
        {
          id: "c12_after_feast",
          label: "오늘은 떡집 셔터를 내릴 때까지 같이 떡을 돌린다",
          effect: { trust: 13, humanCost: -6, time: -3, capital: -2, fatigue: -8 },
          voice: "33층은 내일도 그 자리에 있다며, 오늘은 떡집 셔터를 내릴 때까지 같이 떡을 돌린다.",
          echo: "셔터가 내려갈 때 가게 안에 여섯 명과 문가을 가족이 남습니다. 33층의 호출은 내일 아침까지 기다립니다.",
          next: "case12_result",
          cognition: { reframing: 2 },
        },
        {
          id: "c12_after_fund",
          label: "212명이 들어갈 배상 기준 개정안부터 문서로 남긴다",
          effect: { legitimacy: 15, trust: 4, time: -5, capital: -3, fatigue: 5 },
          voice: "오늘의 입금에 묻히기 전에, 212명이 들어갈 배상 기준 개정안부터 문서로 남긴다.",
          echo: "문서가 된 기준은 사람이 바뀌어도 남습니다. 문가을은 그 문서에 서명하며 '이번엔 끝까지네요'라고 합니다.",
          next: "case12_result",
          cognition: { inference: 2, persistence: 1 },
        },
        {
          id: "c12_after_meet",
          label: "마지막 상자를 들고 곧장 33층으로 간다",
          effect: { capital: 8, legitimacy: 6, trust: -7, humanCost: 5, fatigue: 6 },
          voice: "서명란 얘기를 미룰 이유가 없다며, 마지막 상자를 들고 곧장 33층으로 간다.",
          echo: "상자를 든 채 33층에 가자 로비 보안요원이 상자를 검사합니다. 떡입니다. 그가 하나 달라고 합니다.",
          next: "case12_result",
          cognition: { risk: 2 },
        },
      ],
    },
  },
  aftermathRoute: ["c12_final", "c12_aftershock"],
  connectiveScenes: [
    {
      id: "c12_line",
      after: "c12_mediation",
      next: "c12_market",
      title: "번호표 38번",
      speaker: "이민서",
      text: "설명회 다음 날, 접수 창구를 돕던 이민서가 번호표 38번 할머니의 신청서를 대신 읽습니다. 칸이 스물네 개입니다. '대출 약정 번호'(대출 계약서에 붙은 번호)에서 이민서가 멈춥니다. 아들 이름으로 받은 대출이었고, 아들은 연락이 끊겼습니다. 할머니가 웃습니다. '그럼 나는 피해자가 아닌가 봐요.'",
      memo: ["접수 창구 대기 186명", "38번: 아들 명의 대출, 본인 서류 없음", "신청서 칸 24개 중 본인이 채울 수 있는 칸 9개"],
      choices: [
        {
          label: "서류 없는 사람도 낼 진술서 양식을 따로 만든다",
          effect: { trust: 12, legitimacy: 5, humanCost: -5, time: -6, capital: -3, fatigue: 5 },
          voice: "번호가 없다고 피해자가 아닌 건 아니라며, 서류 없는 사람도 낼 수 있는 진술서 양식을 따로 만든다.",
          echo: "양식이 생기자 38번 할머니는 피해자가 됩니다. 그 양식을 위원회가 받아 줄지는 아직 모릅니다.",
        },
        {
          label: "할머니의 아들을 찾아 서류부터 받아 온다",
          effect: { legitimacy: 6, trust: 3, time: -7, humanCost: 4, fatigue: 4 },
          voice: "약정 번호는 아들 이름으로 나온 것이라, 할머니의 아들을 찾아 서류부터 받아 온다.",
          echo: "아들을 찾자 서류는 생깁니다. 할머니가 알고 싶지 않았던 소식도 함께 올 수 있습니다.",
        },
        {
          label: "오늘은 서류 있는 사람부터 접수를 끝낸다",
          effect: { time: 6, capital: 5, trust: -7, humanCost: 5, fatigue: -3 },
          voice: "창구 앞에 186명이 기다리고 있어서, 오늘은 서류 있는 사람부터 접수를 끝낸다.",
          echo: "줄은 줄어듭니다. 38번 할머니는 번호표를 쥔 채 집으로 돌아갑니다.",
        },
      ],
    },
    {
      id: "c12_rival",
      after: "c12_market",
      next: "c12_memorial",
      title: "떡값",
      speaker: "권도현",
      text: "밤 열 시, 권도현이 허락을 받았다며 문가을의 장부를 봅니다. '사장님, 매달 80만 원이 비는데요.' 문가을은 대답 없이 떡을 썹니다. 장부 뒷장에는 가게 문을 닫은 모임 사람 23명의 이름이 있고, 그들 몫의 떡은 한 번도 계산된 적이 없습니다. 권도현이 그 장에 세로줄을 긋습니다. '이건 적자가 아니라 지출로 적읍시다. 칸 이름은 제가 정할게요.'",
      memo: ["매달 80만 원 공짜 떡", "장부 뒷장 이름 23개 -- 문 닫은 가게 사장들", "권도현: 칸 이름을 붙이면 비용이 된다"],
      choices: [
        {
          label: "그 칸에 '연대비'라는 이름을 붙여 모임 회비로 나눈다",
          effect: { trust: 11, legitimacy: 4, humanCost: -5, capital: -4, time: -4, fatigue: 4 },
          voice: "문가을 혼자 매달 80만 원을 떠안지 않게, 그 칸에 '연대비'라는 이름을 붙여 모임 회비로 나눈다.",
          echo: "이름이 붙자 23명은 빚진 사람이 아니라 회원이 됩니다. 문가을은 그 이름이 조금 쑥스럽다고 합니다.",
        },
        {
          label: "배상금이 나오면 그 80만 원부터 메우자고 한다",
          effect: { humanCost: -4, trust: 4, capital: -7, time: -2, fatigue: 2 },
          voice: "혼자 메워 온 사람이 먼저 쓰러지지 않게, 배상금이 나오면 그 80만 원부터 메우자고 한다.",
          echo: "메우자는 말에 문가을이 웃습니다. '그 돈은 남편 몫이에요. 떡값으로 쓰면 그 사람이 좋아할 거예요.'",
        },
        {
          label: "사장님의 방식이니 장부에는 손대지 않는다",
          effect: { time: 5, capital: 5, trust: -6, humanCost: 4, fatigue: -4 },
          voice: "한 번도 계산하지 않은 떡에는 뜻이 있을 것이라, 사장님의 방식이니 장부에는 손대지 않는다.",
          echo: "장부는 그대로 남습니다. 80만 원은 다음 달에도 조용히 빕니다.",
        },
      ],
    },
    {
      id: "c12_letter",
      after: "c12_memorial",
      next: "c12_final",
      title: "부치지 못한 편지",
      speaker: "문가을",
      text: "편지는 3년 전, 플로우온 대출이 실행된 다음 달에 쓰였습니다. '심사역님께. 창구에서 반대 의견이 한 건 있었다고 들었습니다. 고맙습니다. 그 한 건 덕분에 저는 적어도 제가 미친 게 아니라는 걸 알았습니다. 다만 다음에는 끝까지 해 주십시오. 저 같은 사람은 끝까지 할 힘이 없습니다.' 문가을이 편지를 접습니다. '이걸 보낼까 말까 1년을 고민하다 쓰러졌어요.'",
      memo: ["편지 날짜: 대출 실행 다음 달", "수신인: 반대 의견 작성자", "부탁: '다음에는 끝까지'"],
      choices: [
        {
          label: "편지를 조정위원회에 참고 자료로 낸다",
          effect: { legitimacy: 10, trust: 5, humanCost: 3, time: -5, fatigue: 4 },
          voice: "끝까지 해 달라는 부탁은 위원들도 읽어야 한다며, 편지를 조정위원회에 참고 자료로 낸다.",
          echo: "자료가 된 편지는 위원들이 읽습니다. 그룹 측 변호사도 읽습니다.",
        },
        {
          label: "편지는 가족의 것이라며 돌려준다",
          effect: { trust: 9, humanCost: -5, legitimacy: -3, time: -2, fatigue: 3 },
          voice: "부치지 못하고 1년을 품고 있던 글이라, 편지는 가족의 것이라며 문가을에게 돌려준다.",
          echo: "돌려받은 편지를 문가을이 가방 제일 안쪽에 넣습니다. 그 편지는 이제 아무 절차에도 쓰이지 않습니다.",
        },
        {
          label: "편지의 마지막 줄을 조정 발언의 첫 문장으로 쓴다",
          effect: { trust: 8, legitimacy: 7, capital: -5, time: -6, fatigue: 5 },
          voice: "끝까지 해 달라는 부탁을 받은 사람이 나라서, 편지의 마지막 줄을 조정 발언의 첫 문장으로 쓴다.",
          echo: "첫 문장이 '다음에는 끝까지'가 되면 회의실이 조용해집니다. 그 조용함이 누구에게 유리할지는 모릅니다.",
        },
      ],
    },
  ],
  // 「반전」 (N26, gameData.js `turnScenes`): the night before the committee,
  // the line that left the 212 out turns out to be the team's own. 사건 10's
  // list became the group's agenda by being fitted to its form, and the 212
  // were the names that did not fit (c10_final); the compensation roster was
  // built on that agenda. Nothing later is changed by it: the final scene's
  // 212 are the same 212, only who drew the line is new.
  turnScene: {
    id: "c12_turn",
    after: "c12_letter_reaction",
    next: "c12_final",
    title: "우리 명단",
    speaker: "도윤하",
    text: "조정 전날 자정 무렵, 도윤하가 조정안 대상 명단의 원본 파일을 엽니다. 작성자 칸에 트리거랩 4층, 그 아래 자기 이름이 있습니다. 지난번 그룹 안건으로 올린 그 명단이 배상 기준의 뼈대가 된 것입니다. 안건 서식에 맞추느라 212명이 빠진 그 판 그대로. '212명을 뺀 건 그룹이 아니었어요. 우리 명단이 먼저 뺐고, 그룹은 그걸 받아 적었어요.' 도윤하가 수첩 첫 장의 212를 손끝으로 누릅니다.",
    memo: ["조정안 명단 원본 작성자: 트리거랩 4층", "212명이 처음 빠진 곳: 그룹 안건 서식에 맞춘 4층의 명단", "조정위원회 마지막 회의: 내일"],
    choices: [
      {
        label: "명단을 만든 4층의 이름으로 위원회에 정정서를 낸다",
        effect: { legitimacy: 11, trust: 4, capital: -5, time: -5, fatigue: 5 },
        cognition: { inference: 1 },
        voice: "212명을 처음 뺀 게 우리 명단이라서, 명단을 만든 4층의 이름으로 조정위원회에 정정서를 낸다.",
        echo: "정정서를 내면 4층의 이름이 위원회 기록에 남습니다. 212명을 뺀 쪽으로도, 다시 넣자는 쪽으로도.",
      },
      {
        label: "도윤하와 함께 문가을에게 이 사실부터 털어놓는다",
        effect: { trust: 12, humanCost: -5, legitimacy: -3, time: -6, fatigue: 6 },
        cognition: { persistence: 1 },
        voice: "모르는 채로 내일 회의에 앉게 할 수는 없어서, 도윤하와 함께 문가을에게 이 사실부터 털어놓는다.",
        echo: "털어놓자 문가을이 한참 말이 없다가 묻습니다. '그럼 내일은 어느 쪽 줄에 앉으실 거예요?'",
      },
      {
        label: "명단 얘기는 조정 뒤로 미루고 내일 회의를 지킨다",
        effect: { time: 6, capital: 5, trust: -6, legitimacy: -4, humanCost: 4, fatigue: -4 },
        cognition: { risk: 1 },
        voice: "오늘 밤 판을 흔들면 추석 전 입금이 늦어져서, 명단 얘기는 조정 뒤로 미루고 내일 회의를 지킨다.",
        echo: "미루자 도윤하가 파일을 닫습니다. 수첩 첫 장의 212 옆에 오늘 날짜가 하나 더 붙습니다.",
      },
    ],
  },
  reactionScenes: [
    {
      id: "c12_line_reaction",
      after: "c12_line",
      next: "c12_market",
      title: "부제소 조항",
      speaker: "에코",
      text: "합의서 제7조는 부제소 합의(앞으로 이 일로 소송하지 않겠다는 약속)입니다. 하필 제7조입니다. 서명하면 그룹과 계열사(같은 그룹에 속한 다른 회사), '그 임직원'을 상대로 소송할 수 없습니다. 에코가 마지막 말에 밑줄을 긋습니다. '여기에 윤상혁이 들어갑니다. 1,528명이 서명하면, 국정감사(국회가 공개적으로 따져 묻는 자리)에서 불린 그 이름은 민사로는 다시 불리지 않습니다.'",
      memo: ["'그 임직원'이라는 한 단어", "서명하면 다시 불리지 않는 이름"],
      choices: [
        {
          label: "'그 임직원'을 조항에서 빼라고 요구한다",
          effect: { legitimacy: 10, trust: 5, capital: -6, time: -4, fatigue: 5 },
          cognition: { reframing: 2 },
          voice: "한 단어가 윤상혁을 덮게 둘 수는 없다며, '그 임직원'을 조항에서 빼라고 요구한다.",
          echo: "한 단어를 빼자고 하니 그룹 측 변호사가 처음으로 목소리를 높입니다. 그 단어가 가장 비싼 단어였다는 뜻입니다.",
        },
        {
          label: "조항의 뜻을 모임 전원에게 먼저 설명한다",
          effect: { trust: 8, humanCost: -5, time: -7, fatigue: 5 },
          voice: "'그 임직원'에 누가 들어가는지 알고 서명해야 하니, 조항의 뜻을 모임 전원에게 먼저 설명한다.",
          echo: "설명을 들은 1,021명 중 몇 명은 서명을 망설입니다. 망설이는 동안 추석은 다가옵니다.",
        },
        {
          label: "배상이 급하니 조항은 문제 삼지 않는다",
          effect: { time: 5, capital: 5, trust: -6, humanCost: 5, fatigue: -3 },
          voice: "창구 앞에 줄 선 사람들이 먼저라서, 배상이 급하니 조항은 문제 삼지 않는다.",
          echo: "조항은 그대로 통과합니다. 국정감사에서 불린 이름은 법정에서는 다시 불리지 않습니다.",
        },
      ],
    },
    {
      id: "c12_rival_reaction",
      after: "c12_rival",
      next: "c12_memorial",
      title: "공짜 떡",
      speaker: "문가을",
      text: "문가을이 장부를 덮고 웃습니다. '공짜 떡은 제 복수예요. 은행은 우리한테 이자를 받았잖아요. 저는 이 사람들한테 아무것도 안 받을 거예요. 그게 제가 이기는 방법이에요.' 떡을 한참 씹던 권도현이 말합니다. '이건 제 장부에 적을 칸이 없네요. 처음 있는 일입니다.'",
      memo: ["아무것도 받지 않는 복수", "장부에 적을 칸이 없는 떡"],
      choices: [
        {
          label: "그 복수에 나도 한 칸 끼워 달라고 한다",
          effect: { trust: 10, humanCost: -5, time: -4, fatigue: 4 },
          voice: "혼자 이기게 두기엔 아까운 싸움이라, 그 복수에 나도 한 칸 끼워 달라고 한다.",
          echo: "끼워 주니 당신 몫의 칸이 생깁니다. 문가을이 칸 이름을 '반대 의견'이라고 적습니다.",
        },
        {
          label: "복수 말고 제도로 갚게 하자고 설득한다",
          effect: { legitimacy: 6, trust: 3, capital: -4, time: -2, fatigue: 2 },
          voice: "매달 80만 원이 사장님 장부에서만 비어서, 복수 말고 제도로 갚게 하자고 문가을을 설득한다.",
          echo: "제도는 오래 갑니다. 문가을은 제도가 자기 남편에게 한 일을 기억합니다.",
        },
        {
          label: "오늘은 떡이나 먹자며 아무 말도 보태지 않는다",
          effect: { time: 4, capital: 3, trust: -4, humanCost: 3, fatigue: -3 },
          voice: "장부에 칸이 없는 일에는 말도 필요 없다며, 오늘은 떡이나 먹고 아무 말도 보태지 않는다.",
          echo: "떡은 맛있습니다. 권도현이 두 개째를 집습니다.",
        },
      ],
    },
    {
      id: "c12_letter_reaction",
      after: "c12_letter",
      next: "c12_final",
      title: "그다음 달",
      speaker: "한서윤",
      text: "편지 사진을 받은 한서윤이 밤늦게, 보고하듯 맺던 말끝이 풀린 목소리로 전화합니다. '편지 날짜요. 제가 당신 반대 의견을 반려한 그다음 달이에요. 이분은 반대 의견이 있었다는 것만 들었고, 반려된 건 몰랐어요.' 한참 침묵이 흐릅니다. '제가 조정위원회에 같이 가도 될까요. 거기서 이분 가족한테 제 이름을 말하고 싶어요.'",
      memo: ["반려 다음 달에 쓴 편지", "가족 앞에서 말할 이름"],
      choices: [
        {
          label: "한서윤과 함께 조정위원회에 간다",
          effect: { legitimacy: 11, trust: 5, capital: -6, time: -3, fatigue: 5 },
          voice: "반려됐다는 사실까지 가족이 알아야 한다며, 한서윤과 함께 조정위원회에 간다.",
          echo: "함께 가니 반대한 사람과 반려한 사람이 유족 앞에 나란히 섭니다. 문가을은 둘 중 누구를 먼저 볼지 정해야 합니다. 한서윤은 회의가 끝날 때까지 복도 의자에서 차례를 기다립니다.",
        },
        {
          label: "가족이 원하는지 먼저 묻고 정한다",
          effect: { trust: 7, humanCost: -4, legitimacy: 2, time: -5, fatigue: 3 },
          voice: "유족 앞에서 반려한 사람이 이름을 밝히는 일이라, 가족이 원하는지 먼저 묻고 정한다.",
          echo: "묻자 문가을이 하루를 생각합니다. 그리고 '그 사람 얼굴을 보고 싶어요'라고 답합니다.",
        },
        {
          label: "오늘은 한서윤을 말리고 혼자 간다",
          effect: { time: 5, capital: 5, trust: 4, legitimacy: -7, humanCost: 3, fatigue: -3 },
          voice: "가족의 자리지 고백할 자리가 아니라며, 오늘은 한서윤을 말리고 혼자 간다.",
          echo: "혼자 가자 회의는 조용합니다. 한서윤은 그날 밤 편지 사진을 오래 봅니다.",
        },
      ],
    },
  ],
  branchPlan: ["c12_mediation", 2, "c12_branch_factory", "c12_branch_factory_follow"],
  branchScenes: {
    // CASE 12's detour is the factory. The case argues over a compensation
    // standard; the side door is the machine floor the standard is about, where
    // nothing has moved in a year.
    c12_branch_factory: {
      phase: "SIDE DOOR",
      title: "멈춘 공장",
      speaker: "강태민",
      text: "1년째 닫힌 공장에 선반 여섯 대가 비닐을 쓰고 서 있습니다. 문가을은 '저는 못 들어가겠어요'라며 열쇠만 건넸습니다. 달력은 부도(빚을 갚지 못해 회사가 쓰러지는 일)가 난 달에 멈춰 있고, 작업대에는 '납품 D-3'이라고 적힌 쪽지가 그대로입니다. 강태민이 비닐을 걷습니다. '이거 아직 살아 있어요. 기름만 치면 돼요.' 밖에는 기술자 일곱 명 중 셋이 와 있습니다.",
      memo: ["선반 6대 -- 보존 상태 양호", "전 직원 7명 중 3명이 재가동을 원함", "공장 명의: 문가을, 담보로 잡혀 있음", "배상금으로 재가동 초기 비용 충당 가능"],
      triggers: ["affection", "trust", "responsibility"],
      choices: [
        {
          id: "c12_branch_factory_a",
          label: "기술자 세 명과 재가동 계획부터 같이 세운다",
          effect: { trust: 12, legitimacy: 5, capital: -7, time: -6, fatigue: 5 },
          voice: "선반이 아직 살아 있고 셋이 밖에서 기다려서, 기술자 세 명과 재가동 계획부터 같이 세운다.",
          echo: "계획을 세우자 선반이 다시 돌 날짜가 생깁니다. 그 날짜까지 누가 돈을 댈지는 아직 빈칸입니다.",
          next: "c12_branch_factory_follow",
          cognition: { reframing: 2 },
        },
        {
          id: "c12_branch_factory_b",
          label: "공장은 정리하고 배상금은 가족 생활비로 쓰자고 한다",
          effect: { capital: 9, time: 5, trust: -6, humanCost: 4, fatigue: -3 },
          voice: "남은 식구가 먼저 살아야 한다며, 공장은 정리하고 배상금은 가족 생활비로 쓰자고 한다.",
          echo: "정리하자 가족의 겨울은 따뜻해집니다. 기술자 셋은 비닐을 다시 덮고 돌아갑니다.",
          next: "c12_branch_factory_follow",
          cognition: { risk: 1 },
        },
        {
          id: "c12_branch_factory_c",
          label: "담보가 어떻게 잡혔는지 대출 서류부터 확인한다",
          effect: { legitimacy: 11, time: -6, humanCost: 3, trust: 3, fatigue: 4 },
          voice: "돌려도 되는 공장인지부터 알아야 한다며, 담보가 어떻게 잡혔는지 대출 서류부터 확인한다.",
          echo: "서류를 보니 담보가 부도 두 달 전에 추가됐다는 게 드러납니다. 누가 그걸 권했는지도 적혀 있습니다.",
          next: "c12_branch_factory_follow",
          cognition: { inference: 2 },
        },
      ],
    },
    c12_branch_factory_follow: {
      phase: "SIDE DOOR",
      title: "다시 켜는 선반",
      speaker: "강태민",
      text: "기름을 치고 전원을 올리자, 선반이 1년 만에 낮고 고른 소리를 냅니다. 문간에서 듣던 기술자 가운데 가장 나이 많은 김 반장이 말합니다. '사장님 없이 돌리려면 협동조합(일하는 사람들이 함께 소유하고 운영하는 회사)밖에 없어요. 근데 우리 셋은 대출이 안 나와요. 신용이 다 깨져서.' 강태민이 장갑을 벗습니다. '대출은 원래 이런 사람들 쓰라고 있는 거 아니에요?'",
      memo: ["선반 1대 정상 가동 확인", "협동조합 설립 최소 인원 5명", "기술자 3명 모두 신용등급 하락", "문하준이 공장 이름을 지어 오겠다고 함"],
      triggers: ["trust", "responsibility", "injustice"],
      choices: [
        {
          id: "c12_branch_factory_follow_a",
          label: "협동조합 설립을 돕고 강태민을 넷째 조합원으로 부른다",
          effect: { trust: 13, legitimacy: 5, capital: -8, time: -6, fatigue: 5 },
          voice: "선반을 살려 낸 손도 주인이어야 한다며, 협동조합 설립을 돕고 강태민을 네 번째 조합원으로 부른다.",
          echo: "강태민이 조합원 가입서에 이름을 씁니다. 야간조를 그만두지 않고 주말에만 오겠다고 합니다.",
          next: "c12_line",
          cognition: { reframing: 3 },
        },
        {
          id: "c12_branch_factory_follow_b",
          label: "신용이 깨진 사람도 받는 대출 조건을 은행에 제안한다",
          effect: { legitimacy: 12, trust: 5, time: -7, humanCost: 3, fatigue: 5 },
          voice: "셋의 사정이 셋만의 사정은 아니라며, 신용이 깨진 사람도 받을 수 있는 대출 조건을 은행에 제안한다.",
          echo: "제안은 심사에 올라갑니다. 신용이 깨진 사람에게 대출을 해 주자는 제안서를, 은행은 처음 받아 봅니다.",
          next: "c12_line",
          cognition: { inference: 2 },
        },
        {
          id: "c12_branch_factory_follow_c",
          label: "재가동은 조정이 끝난 뒤로 미루고 전원을 내린다",
          effect: { time: 6, capital: 6, trust: -7, humanCost: 4, fatigue: -3 },
          voice: "셋 다 신용이 깨져 대출이 나오지 않으니, 재가동은 조정이 끝난 뒤로 미루고 전원을 내린다.",
          echo: "전원을 내리자 공장은 다시 조용해집니다. 김 반장이 '1년 더 기다리죠 뭐'라고 웃습니다.",
          next: "c12_line",
          cognition: { risk: 1 },
        },
      ],
    },
  },
  routePlan: {
    start: "c12_start",
    result: "c12_aftershock",
    defaultFree: "c12_route_system",
    // One standard, many people. Like 사건 10 and 11 the case is a single line;
    // the split is whose names the standard ends up holding.
    choices: {},
    system: {
      route: "c12_route_system",
      final: "c12_final_system_route",
      title: "합의서의 문장",
      speaker: "에코",
      text: "같은 조건이 붙은 배상안을 불러 달라고 하자, 에코가 지난 10년의 자율 배상안 47건을 엽니다. 43건에 부제소 합의(앞으로 이 일로 소송하지 않겠다는 약속)가 붙어 있었습니다. 서명 뒤 더 큰 피해가 드러난 11건에서도 다시 소송한 사람은 없었습니다. '배상금은 사과가 아니라 조용함을 사는 값으로 학습되어 있습니다. 가격표가 붙은 적은 없습니다.'",
      memo: ["자율 배상안 47건 중 부제소 합의 43건", "추가 피해가 드러난 11건 -- 재소송 0건", "이 통계는 어떤 조정 자료에도 인용된 적 없음"],
      finalTitle: "조용함의 값",
      finalText: "조정위원회 날 새벽, 화면에 합의서 마흔세 부의 마지막 조항이 포개져 있습니다. 글자는 달라도 뜻은 하나입니다. 다시는 묻지 않는다. 오늘 오후 문가을 앞에 놓일 조정안에도 그 조항이 있습니다. 에코가 말합니다. '이 조항에는 값이 매겨진 적이 없습니다. 값이 없는 것은 깎을 수도, 돌려받을 수도 없습니다.'",
      finalMemo: ["부제소 합의가 붙은 배상안 43건 -- 조항에 매긴 값 0원", "추가 피해가 드러난 뒤 다시 소송한 사람 0명", "조정위원회 마지막 회의: 오늘"],
      routeChoices: [
        {
          id: "c12_route_system_publish",
          label: "통계를 조정위원회와 모임에 동시에 공개한다",
          effect: { legitimacy: 11, trust: 6, capital: -6, time: -8, fatigue: 5 },
          voice: "알고 하는 서명과 모르고 하는 서명은 다르다며, 통계를 조정위원회와 모임에 동시에 공개한다.",
          echo: "공개하자 모임 단체방에 같은 질문이 줄을 잇습니다. '그럼 서명하면 끝이에요?' 조정위원회는 그 통계를 참고 자료 맨 뒤에 붙입니다.",
          cognition: { inference: 2, persistence: 1 },
        },
        {
          id: "c12_route_system_price",
          label: "부제소 조항의 값을 배상금에 더하라고 요구한다",
          effect: { capital: 6, legitimacy: 8, trust: 3, time: -7, humanCost: 3, fatigue: 6 },
          voice: "조용함을 공짜로 넘기지 않게, 부제소 조항에 따로 값을 매겨 배상금에 더하라고 요구한다.",
          echo: "값을 매기라고 하니 그룹 변호사는 그 조항이 관례라고 답합니다. 관례에 가격표를 붙여 달라는 요구는 처음 받아 본다고 합니다.",
          cognition: { reframing: 2 },
        },
        {
          id: "c12_route_system_drop",
          label: "통계는 덮고 조정 일정대로 간다",
          effect: { time: 8, capital: 7, trust: -7, legitimacy: -7, humanCost: 4, fatigue: -5 },
          voice: "판을 흔들면 입금이 늦어진다며, 통계는 덮고 조정 일정대로 간다.",
          echo: "일정대로 가자 추석 전에 돈이 들어갑니다. 44번째 합의서에도 같은 조항이 같은 자리에 실립니다.",
          cognition: { risk: 2 },
        },
      ],
    },
    finalChoices: [
      {
        id: "a",
        label: "부제소 조항에 기한을 두어 5년 뒤 효력이 끝나게 한다",
        effect: { legitimacy: 13, trust: 7, capital: -8, humanCost: -5, fatigue: 7 },
        voice: "나중에 드러날 피해까지 막히지 않게, 부제소 조항에 기한을 두어 5년 뒤에는 효력이 끝나게 한다.",
        echo: "기한이 생기자 서명한 사람도 5년 뒤에는 다시 물을 수 있습니다. 그룹은 그 5년 안에 무엇을 치워야 하는지 계산하기 시작합니다.",
        cognition: { reframing: 3 },
      },
      {
        id: "b",
        label: "조항은 그대로 두고 배상금만 올린다",
        effect: { capital: 9, time: 7, trust: -6, legitimacy: -8, humanCost: 5, fatigue: -5 },
        voice: "오늘 받아 낼 수 있는 건 돈이라며, 조항은 그대로 두고 배상금만 올린다.",
        echo: "배상금이 오르자 서명은 빨라집니다. 조용함에 처음으로 값이 매겨졌고, 그 값을 정한 쪽은 사는 쪽입니다.",
        cognition: { risk: 2 },
      },
      {
        id: "c",
        label: "서명하지 않은 사람들을 위한 소송 기금을 따로 만든다",
        effect: { legitimacy: 8, trust: 9, capital: -7, time: -7, humanCost: 3, fatigue: 8 },
        voice: "서명을 거부해도 싸울 길은 있어야 한다며, 서명하지 않은 사람들을 위한 소송 기금을 따로 만든다.",
        echo: "기금이 생기자 서명하지 않은 사람에게도 길이 남습니다. 그 길은 2년에서 3년이 걸리고, 기금이 그때까지 버틸지는 아무도 장담하지 못합니다.",
        cognition: { persistence: 2 },
      },
    ],
  },
  evidencePlan: {
    node: "c12_evidence_turn",
    result: "c12_aftershock",
    sourceRoutes: ["c12_mediation", "c12_market", "c12_memorial", "c12_route_system"],
    requiredAuthority: "FIELD ACCESS",
    entryVoice: "그룹이 발표한 배상금 출처를 단서와 한 줄씩 견주어, 300억이 어느 계정에서 나오는지 가려낸다.",
    entryEcho: "계정을 하나씩 견주면 배상금이 누구 주머니에서 나오는지, 누구 주머니에서는 안 나오는지 갈립니다.",
    entryLabel: "장부에서 배상금 300억의 계정을 찾는다",
    title: "배상금의 주소",
    speaker: "반재욱",
    text: "단서를 계정과 맞대자 배상금의 출처가 열립니다. 300억 중 210억은 올해 직원 성과급 삭감분, 90억은 '브랜드 신뢰 회복 광고비'입니다. 해온파트너스를 거쳐 갤러리로 간 자문료(조언값이라며 내보낸 돈)에서 받아 낸 돈은 0원입니다. 반재욱이 수첩을 덮습니다. '돈을 가져간 사람은 한 푼도 안 내고, 안 가져간 직원들이 배상을 합니다. 그 배상에는 광고비라는 이름이 붙어 있고요.'",
    memo: ["210억의 출처: 직원 성과급 삭감", "90억의 출처: 광고비 계정", "해온파트너스 자문료 환수: 0원", "최대주주 킹스데일 파트너스(뉴욕, 지분 약 30%) 분기 배당: 예정대로 지급"],
    triggers: ["injustice", "system", "order"],
    entryEffect: { legitimacy: 5, trust: 3, time: -4, fatigue: 4 },
    choices: [
      {
        id: "c12_evidence_turn_reclaim",
        label: "자문료를 배상금에 보태기 전엔 조정에 응하지 않는다",
        effect: { legitimacy: 13, trust: 6, capital: -8, time: -7, fatigue: 6 },
        voice: "가져간 쪽이 한 푼도 안 내는 배상은 받을 수 없다며, 자문료를 받아 내 배상금에 보태기 전에는 조정에 응하지 않는다.",
        echo: "조건을 걸자 조정은 멈춥니다. 조정과 따로 먼저 서명한 사람들 몫만 예정대로 나가고, 나머지 사람들의 전화가 그날 저녁 가을떡방으로 몰립니다.",
        cognition: { inference: 2, persistence: 1 },
      },
      {
        id: "c12_evidence_turn_hold",
        label: "회계 처리는 알아 두고 조정위원회 마지막 날 꺼낸다",
        effect: { capital: 9, time: 6, trust: -6, legitimacy: -6, humanCost: 5, fatigue: -4 },
        voice: "고칠 틈을 주지 않으려고, 회계 처리는 알아 두고 조정위원회 마지막 날 꺼낸다.",
        echo: "마지막 날 꺼내자 회의실이 조용해집니다. 그때까지 서명한 사람들은 자기 배상금이 누구 월급에서 나왔는지 모릅니다.",
        cognition: { risk: 2 },
      },
      {
        id: "c12_evidence_turn_share",
        label: "성과급이 깎인 직원들에게 먼저 이 사실을 알린다",
        effect: { trust: 12, legitimacy: 7, capital: -7, humanCost: -7, fatigue: 8 },
        voice: "제 돈이 어디로 갔는지는 당사자가 알아야 한다며, 성과급이 깎인 직원들에게 먼저 이 사실을 알린다.",
        echo: "알리자 성과급이 깎인 직원 몇이 피해자 모임에 먼저 연락합니다. 두 쪽이 같은 돈 이야기를 하고 있었다는 것을 서로 확인합니다.",
        cognition: { reframing: 2 },
      },
    ],
  },
  memoryPlan: {
    systemNext: "c12_route_system",
    evidenceNext: "c12_evidence_turn",
    systemLabel: "참고인석 전에 짠 판이 배상안 보도자료에 실렸는지 본다",
    evidenceLabel: "폐기 기록을 들고 배상금이 어디서 났는지 장부를 넘긴다",
    systemEcho: "읽어 보면 보도자료는 당신의 판에서 기한과 날짜를 뺀 나머지만 실었습니다. 에코가 그 옆에 같은 조건이 붙었던 배상안들을 띄웁니다.",
    evidenceEcho: "폐기 시각이 적힌 기록을 배상금 장부에 대면 돈이 나온 계정이 읽힙니다. 지운 사람 쪽 계정은 그 목록에 없습니다.",
  },
  openingRoutes: {
    c11_after_toast: "c12_start_toast",
    c11_after_record: "c12_start_record",
    c11_after_summon: "c12_start_summon",
  },
  openingCopy: {
    c12_start_toast: ["같이 먹은 사람들의 배상안", "도윤하", "추석을 앞두고, 그룹이 300억 자율 배상안을 발표합니다. 받는 사람은 다시는 소송하지 않겠다고 서명해야 합니다. 여섯 사람이 동시에 같은 줄을 가리킵니다.", ["자율 배상안 300억 -- 부제소 합의 조건", "피해자 모임 대표 문가을이 면담 요청", "여섯 명 전원 이번 주 일정 비움"]],
    c12_start_record: ["속기록을 연 사람의 배상안", "에코", "추석을 앞두고 발표된 300억 자율 배상안 보도자료는 당신의 국정감사(국회가 공개적으로 따져 묻는 자리) 발언을 '진정성 있는 문제 제기'라며 인용합니다. 도윤하가 공지문 귀퉁이에 적어 둡니다. '피해자 모임 대표 문가을, 망원시장 가을떡방. 모레 금융감독원 설명회에서 보자고 함.'", ["자율 배상안 300억 -- 부제소 합의 조건", "보도자료에 당신의 발언 인용", "피해자 모임이 속기록 전문을 공유함", "피해자 모임 대표 문가을이 면담 요청"]],
    c12_start_summon: ["33층에 다녀온 사람의 배상안", "반재욱", "33층 면담은 12분 만에 끝났습니다. 윤상혁은 아무것도 묻지 않았고 서명란 얘기도 없었습니다. 그런데 그룹의 300억 자율 배상안에 그날 그가 한 말이 몇 문장 그대로 있습니다. 도윤하가 공지문 귀퉁이에 적어 둡니다. '피해자 모임 대표 문가을, 망원시장 가을떡방. 모레 금융감독원 설명회에서 보자고 함.'", ["33층 면담 12분 -- 질문 0개", "자율 배상안 300억 -- 부제소 합의 조건", "발표문과 면담 발언의 문장이 일치", "피해자 모임 대표 문가을이 면담 요청"]],
  },
  openingSignatures: {
    c12_start_toast: {
      label: "여섯 명이 가리킨 줄을 들고 다 같이 모임에 간다",
      effect: { trust: 11, humanCost: -5, capital: -4, time: -6, fatigue: 3 },
      cognition: { reframing: 2 },
      voice: "서명할 사람들이 먼저 봐야 할 줄이라며, 여섯 명이 가리킨 그 줄을 들고 다 같이 피해자 모임에 간다.",
      echo: "여섯 명이 한꺼번에 오자 모임 사람들은 긴장합니다. 은행 사람 여섯이 피해자 쪽 줄에 앉는 건 처음 보는 장면입니다.",
    },
    c12_start_record: {
      label: "보도자료에 인용된 내 발언을 빼 달라고 공식 요청한다",
      effect: { legitimacy: 12, trust: -3, capital: -5, time: -5, fatigue: 4 },
      cognition: { inference: 2 },
      voice: "내 문장이 배상안의 홍보 문구로 쓰이게 둘 수 없다며, 보도자료에 인용된 내 발언을 빼 달라고 공식 요청한다.",
      echo: "요청은 기록으로 남습니다. 그룹은 인용을 빼고, 그 자리에 '일부 참고인'이라는 말을 넣습니다.",
    },
    c12_start_summon: {
      label: "발표문과 면담 발언이 같은 문장임을 모임에 먼저 알린다",
      effect: { trust: 12, legitimacy: 5, humanCost: 3, time: -5, fatigue: 4 },
      cognition: { persistence: 2 },
      voice: "누가 쓴 배상안인지 알고 서명해야 한다며, 발표문과 면담 발언이 같은 문장이라는 걸 모임에 먼저 알린다.",
      echo: "알리자 모임은 배상안을 다시 읽습니다. 다시 읽은 사람 중 몇은 그래도 서명하겠다고 합니다. 추석이 코앞입니다.",
    },
  },
  characterProfiles: {
    문가을: {
      role: "피해자 모임 대표 · 망원시장 가을떡방 사장",
      stance: "분노 · 생계 · 끝까지",
      job: "숫자였던 1,740명을 얼굴로 되돌린다. 고맙다는 말 대신 왜 안 막았냐고 묻는다.",
      appearance: "벗지 않는 앞치마, 떡 칼에 베인 손가락의 밴드, 남편 공장 열쇠가 달린 열쇠고리.",
      thought: "사과는 필요 없다. 다음엔 끝까지 하라는 그 사람 부탁을, 누군가는 들어줘야 한다.",
      gesture: "문가을은 대답하기 전에 떡을 한 번 더 썬다. 칼질 소리가 대답의 박자다.",
      voice: "시장 사람의 속도로 말하고, 화가 날수록 존댓말이 또렷해진다.",
      line: "고맙다는 말 들으러 오셨으면 잘못 오셨어요. 떡이나 쪄요.",
    },
  },
  setting: { place: "트리거랩 4층 분석관실", clock: "분쟁조정 신청 마감까지 D-10" },
  sceneContext: {
    c12_start: {
      place: "트리거랩 4층 분석관실",
      clock: "분쟁조정 신청 마감까지 D-10",
      question: "300억 배상안에 '다시는 소송하지 않는다'는 조건이 붙었습니다. 무엇부터 하겠습니까?",
      lead: "국정감사(국회가 공개적으로 따져 묻는 자리)가 끝나고 추석을 앞둔 아침, 분석관실 프린터에서 그룹 공지문이 계속 나옵니다.",
    },
    c12_start_toast: {
      place: "트리거랩 4층 분석관실",
      clock: "분쟁조정 신청 마감까지 D-10",
      question: "여섯 명이 같은 조항을 가리킵니다. 그 줄을 들고 어디부터 가겠습니까?",
      lead: "포장마차의 그 밤 이후 여섯 명은 매일 점심을 같이 먹었습니다.",
    },
    c12_start_record: {
      place: "트리거랩 4층 분석관실",
      clock: "분쟁조정 신청 마감까지 D-10",
      question: "당신의 국정감사 발언이 배상안의 홍보 문구가 됐습니다. 그 문장을 어떻게 되찾겠습니까?",
      lead: "그룹 보도자료 세 번째 문단에서 당신이 한 말을 발견했습니다.",
    },
    c12_start_summon: {
      place: "트리거랩 4층 분석관실",
      clock: "분쟁조정 신청 마감까지 D-10",
      question: "12분 면담의 말들이 배상안 발표문에 그대로 있습니다. 이 사실을 누구에게 먼저 말하겠습니까?",
      lead: "33층에서 내려온 뒤 2주, 발표문을 읽다가 익숙한 문장에서 멈췄습니다.",
    },
    c12_mediation: {
      place: "여의도 금융감독원 · 분쟁조정 설명회장",
      clock: "분쟁조정 신청 마감까지 D-8",
      question: "왜 안 막았냐는 질문이 340명 앞에서 나왔습니다. 어떻게 답하겠습니까?",
      lead: "소개 순서를 기다리는 동안, 앞치마를 두른 사람 하나가 맨 앞줄에서 당신을 보고 있습니다.",
    },
    c12_branch_factory: {
      place: "인천 남동공단 가온정밀 · 공장",
      clock: "분쟁조정 신청 마감까지 D-8 · 저녁",
      question: "1년 멈춘 선반이 아직 살아 있습니다. 이 공장을 어떻게 하겠습니까?",
    },
    c12_branch_factory_follow: {
      place: "인천 남동공단 가온정밀 · 공장",
      clock: "분쟁조정 신청 마감까지 D-8 · 저녁",
      question: "신용이 깨진 기술자들은 대출을 받을 수 없습니다. 다시 켠 선반을 어떻게 하겠습니까?",
    },
    c12_line: {
      place: "여의도 금융감독원 · 접수 창구",
      clock: "분쟁조정 신청 마감까지 D-7",
      question: "번호표 38번 할머니는 채울 수 있는 칸이 아홉 개뿐입니다. 어떻게 하겠습니까?",
    },
    c12_line_reaction: {
      place: "여의도 금융감독원 1층 로비",
      clock: "분쟁조정 신청 마감까지 D-7",
      question: "'그 임직원'이라는 한 단어에 윤상혁이 들어갑니다. 이 조항을 어떻게 하겠습니까?",
    },
    c12_market: {
      place: "망원시장 가을떡방",
      clock: "추석 사흘 전",
      question: "김 서린 가게에서 서류 없는 212명도 배상에 들어가냐는 질문이 나왔습니다. 무엇이라 하겠습니까?",
      lead: "가게 문을 열자마자 김이 얼굴을 덮습니다. 앞치마가 이미 여섯 장 걸려 있습니다.",
    },
    c12_rival: {
      place: "망원시장 가을떡방 · 계산대",
      clock: "추석 사흘 전 · 22시",
      question: "장부 뒷장에 한 번도 계산되지 않은 떡값 23칸이 있습니다. 어떻게 하겠습니까?",
    },
    c12_rival_reaction: {
      place: "망원시장 가을떡방 · 셔터 앞",
      clock: "추석 사흘 전 · 22시",
      question: "공짜 떡은 자기 복수라고 문가을이 말합니다. 그 복수에 어떻게 답하겠습니까?",
    },
    c12_memorial: {
      place: "인천 추모공원 · 봉안당",
      clock: "추석 이틀 전 · 1주기",
      question: "남편이 '반대 의견을 쓰신 심사역님께' 남긴 봉투가 나왔습니다. 어떻게 하겠습니까?",
      lead: "추석 연휴를 앞둔 봉안당은 조용합니다. 복도 끝에서 교복 입은 뒷모습이 먼저 보입니다.",
    },
    c12_letter: {
      place: "인천 추모공원 · 벤치",
      clock: "추석 이틀 전 · 1주기",
      question: "다음에는 끝까지 해 달라는 부탁이 편지에 있습니다. 이 편지를 어떻게 하겠습니까?",
    },
    c12_letter_reaction: {
      place: "트리거랩 4층 분석관실 · 야간",
      clock: "조정 전날 · 23:10",
      question: "반려한 사람이 유족 앞에서 자기 이름을 말하고 싶어 합니다. 어떻게 하겠습니까?",
    },
    c12_turn: {
      place: "트리거랩 4층 분석관실 · 야간",
      clock: "조정 전날 · 23:50",
      question: "212명을 처음 뺀 줄이 4층의 명단이었습니다. 이 사실을 어떻게 하겠습니까?",
    },
    c12_route_system: {
      place: "트리거랩 4층 분석관실 · 실험 단말",
      clock: "조정 전날",
      question: "자율 배상안 47건 중 43건이 조용함을 함께 샀습니다. 이 통계를 어떻게 하겠습니까?",
    },
    c12_final_system_route: {
      place: "트리거랩 4층 분석관실 · 실험 단말",
      clock: "조정 당일 · 새벽",
      question: "값이 매겨진 적 없는 조항이 오늘 조정안에도 들어 있습니다. 그 조항을 어떻게 하겠습니까?",
    },
    c12_evidence_turn: {
      place: "트리거랩 기록 보관소 B2 · 회계 원장",
      clock: "조정 당일 · 07시",
      question: "배상금은 돈을 가져간 쪽이 아니라 직원 성과급에서 나왔습니다. 이 기록을 어떻게 쓰겠습니까?",
    },
    c12_final: {
      place: "여의도 금융감독원 · 분쟁조정위원회 회의실",
      clock: "추석 전 입금 마감 · 오늘 18시",
      question: "212명이 빠진 조정안에 오늘 서명하면 추석 전에 입금됩니다. 어떻게 하겠습니까?",
      lead: "문가을이 앞치마 대신 검은 재킷을 입고 왔습니다. 가방 안쪽에 편지가 들어 있습니다.",
    },
    c12_aftershock: {
      place: "망원시장 가을떡방 · 가게 앞",
      clock: "첫 배상 입금일 · 저녁",
      question: "떡 상자가 다 돌 무렵 33층이 서명란 얘기를 하자고 합니다. 이 저녁을 어떻게 닫겠습니까?",
    },
  },
  clue: {
    id: "c12-fund-source",
    title: "배상금의 주소",
    text: "300억 중 210억은 직원 성과급 삭감분, 90억은 광고비 계정이었습니다. 돈을 가져간 쪽에서 되찾아 온 돈은 0원이었습니다.",
  },
  outcomes: {
    c12_after_feast: { tag: "떡을 돌린 결말", title: "셔터가 내려갈 때까지 1,021개의 상자를 돌렸다", text: "첫 배상금이 들어온 날, 피해자 모임 전원이 떡 한 상자씩을 받았습니다. 마지막 상자는 문성호 대표 몫으로 당신이 받았습니다." },
    c12_after_fund: { tag: "기준을 고친 결말", title: "212명이 들어갈 칸이 문서로 생겼다", text: "배상 기준 개정안이 접수됐습니다. 서류가 없어서 피해자가 아니었던 사람들이, 처음으로 칸을 가졌습니다." },
    c12_after_meet: { tag: "먼저 올라간 결말", title: "마지막 떡 상자를 들고 33층에 먼저 갔다", text: "당신은 떡집 앞 줄을 두고 33층으로 향했습니다. 로비 보안요원만 떡을 하나 얻어 먹었습니다." },
  },
  carryovers: {
    c12_after_feast: { trust: 9, humanCost: -5, fatigue: -8 },
    c12_after_fund: { legitimacy: 12, trust: 2, fatigue: 5 },
    c12_after_meet: { capital: 6, legitimacy: 4, trust: -8 },
  },
  continuityChallenges: {
    c11_after_toast: { id: "protect-trust", title: "같이 먹은 사람들과 같이 가기", text: "여섯 명은 흩어지지 않았습니다. 피해자들 앞에 혼자가 아니라 여섯이 함께 서는 쪽이 믿음을 잃지 않는 길입니다." },
    c11_after_record: { id: "use-reframe", title: "홍보 문구가 된 내 문장 되찾기", text: "당신의 발언이 배상안 보도자료에 인용됐습니다. 그 발언이 누구를 위한 말이었는지는 새 판 위에서 다시 읽힙니다." },
    c11_after_summon: { id: "repair-legitimacy", title: "12분 면담에서 남긴 것 채우기", text: "먼저 올라간 면담은 아무것도 남기지 않았습니다. 그 12분에 무슨 말이 오갔는지 피해자들 앞에서 밝히는 쪽이 공정함을 세웁니다." },
  },
};
