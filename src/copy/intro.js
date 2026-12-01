import { localizeTables } from "../locale.js";
import { DELETION_REQUEST_COPY } from "../appConfig.js";
import { OPERATOR_PROFILES, ORIGIN_PROLOGUES } from "../advancedSystems.js";
import { PLAYTEST_DATA_NOTICE } from "../privacyText.js";

/**
 * The start screen (IntroScreen.jsx, with the case status words of
 * introViewModel.js and the consent sentences of useConsentToggle.js): the
 * words it prints, read by key so another language can be laid over them
 * (src/locale.js, 다국어 틀). The Korean is the screen's own, moved here
 * unchanged. `subtitle` is appCopy's GAME_SUBTITLE, the same characters: a
 * string export cannot be written over in place.
 */
const introCopy = {
  // The page's title in the browser tab: index.html's <title> in Korean, and
  // the one the start page in another language carries (scripts/site-pages.mjs
  // START_PAGE reads it from each language's intro; src/locale.js puts it on
  // the tab of a page opened in that language).
  pageTitle: "임계점: CRITICAL POINT - 판단이 깊어지는 순간",
  subtitle: "45초마다 당신의 판단 기준이 기록된다",
  // appCopy's GAME_TITLE_READING, for the same reason: the reading under the wordmark and on the case chip (2026-11-04: the English and Japanese pages printed the Korean).
  titleReading: "임계점",
  premise:
    "3년 전 당신은 대출 승인 문서에 혼자 반대 의견을 올렸습니다. 대출은 그대로 나갔고, 당신은 미국계 자본이 최대주주인 KD금융그룹 지하의 트리거랩으로 내려왔습니다. 오늘 케이스데스크에 올라온 첫 파일에, 그때 그 대출번호가 그대로 남아 있습니다. 오래 붙잡은 조건은 다음 사건의 압력이 되어 돌아옵니다. 이야기는 그보다 조금 앞, 수습 마지막 과제에서 시작합니다.",
  startButton: "프롤로그 시작",
  briefingLink: "브리핑 먼저 보기",
  // N19: the second door, with 스토리 모드 on from the first case (편의 설정's own words: easier, not ranked).
  storyStart: { label: "이야기로 시작", hint: "쉬움 · 랭킹 밖" },
  ranking: "랭킹",
  board: "게시판",
  heroAlt: "해 질 녘 고층 옥상에서 도시를 내려다보는 두 분석관의 뒷모습",
  heroCaption: "선택지는 사건을 끝내지 않는다. 다음 압박의 모양을 바꾼다.",
  confirm: {
    startOver: "저장된 진행을 지우고 첫 사건부터 새로 시작할까요? 복구 지점은 남습니다.",
    newGamePlus: "저장된 진행을 지우고 NEW GAME+로 새로 시작할까요? 복구 지점은 남습니다.",
    replaceCase: "진행 중인 사건의 선택 기록을 지우고 이 사건을 열까요? 완료한 사건의 기록은 남습니다.",
    restartCase: "이 사건을 처음부터 다시 시작할까요? 지금 판의 선택 기록은 지워집니다.",
  },
  consentLine: {
    before: "플레이 기록은 플레이테스트용으로 익명 전송됩니다. 아래 ",
    link: "데이터 저장 안내",
    after: "에서 끌 수 있습니다.",
  },
  resume: {
    saved: "저장된 진행",
    title: " · 기록 칭호 {title}",
    currentCase: "현재 사건",
    savedAt: "{time} 저장 · {count}개 판단 기록",
    progress: " · 진행률 {progress}%",
    recap: "지난 이야기",
    continue: "이어하기",
  },
  // A season number from the second on, after the resume card's title and the memory panel's name.
  round: " · {round}회차",
  stats: { cases: "사건", oneCase: "한 사건", minutes: "분 안팎", answers: "정답" },
  previousMessage: "이전 참가자가 남긴 말: “{message}”",
  // N10: from 11-16 (11-11 by rankingResetNoticeAt since the move) to the end of 11-25.
  rankingReset: "랭킹 안내: 11월 25일(수) 규칙 개편과 함께 공개 랭킹을 한 번 비웁니다. 명예의 전당 표는 그대로 남습니다.",
  // From 11-13 to the end of 12-13 (castNoticeAt); {names} is castAliasLine.
  castRenamed: "등장인물 안내: 몇몇 인물이 새 이름과 얼굴로 바뀌었습니다. 이전 기록의 옛 이름은 새 이름으로 보입니다({names}).",
  setup: {
    label: "게임 시작 준비",
    title: "기록 진입 설정",
    note: "이름과 판단 프로토콜은 시작 전 언제든 바꿀 수 있습니다.",
    identity: "분석관 호출명",
    nameLabel: "분석관 이름",
    namePlaceholder: "이름을 입력하세요",
    // The record title under the name (analystTitle.js), the resume card's words without its dot.
    rankTitle: "기록 칭호 {title}",
    // {game} is the English name, drawn in an element of its own.
    newGamePlus: "{game} 시작",
  },
  pastRunLabel: "NEW GAME+ 이전 기록",
  briefing: {
    title: "시작 전에 알아둘 것",
    label: "시작 전 브리핑",
    note: "첫 사건의 상황과 판단 흐름을 먼저 확인한 뒤 플레이 조건을 고릅니다.",
    firstCase: "첫 사건",
    watch: "관찰 목표",
    watchTitle: "멈추지 못하는 지점",
    next: "다음 압박",
    nextTitle: "기록은 다음 사건으로 이동한다",
    nextText: "프롤로그에서 남긴 것이 3년 뒤 사건 01의 첫 장면을 정합니다.",
  },
  playStyle: {
    title: "어떤 방식으로 판단할까요?",
    label: "플레이 스타일 선택",
    note: "고른 방식은 내 다짐으로 기록됩니다. 판의 규칙을 바꾸는 스토리 모드는 편의 설정에 있습니다.",
    current: "현재 선택: {label} · {title}",
  },
  origin: {
    title: "당신은 무엇을 가장 오래 기억합니까?",
    label: "분석관의 기억 선택",
    note: "무엇을 가장 오래 기억하는지에 따라 프롤로그 01의 시작 수치가 조금 달라집니다.",
    current: "현재 선택: {title} · 프롤로그 01 시작 {start}",
    // The three memories and their prologues, kept in advancedSystems.js and named here.
    profiles: OPERATOR_PROFILES,
    prologues: ORIGIN_PROLOGUES,
  },
  comfortTitle: "편의 설정",
  season: {
    title: "생각을 깨우는 조건은 조종 가능한 조건이기도 하다.",
    text: "처음에는 내 판단이 깊어지는 순간을 찾습니다. 마지막에는 누군가 그 순간을 설계할 수 있다면, 나는 여전히 자유로운지 묻게 됩니다.",
  },
  goalsTitle: "시즌 목표",
  guide: { title: "처음 플레이 가이드", heading: "처음 플레이할 때 보는 기준" },
  data: {
    title: "데이터 저장 안내",
    consent: "플레이테스트 데이터 제공 동의",
    noRemote: "현재 배포 환경에는 원격 저장이 설정되어 있지 않습니다.",
    offline: "오프라인",
    ready: "원격 저장 준비됨",
    local: "로컬 저장",
    status: "저장 상태",
    sessionCode: "세션 코드 ",
    notice: "데이터 안내",
    privacy:
      "이름은 원격 저장하지 않습니다. 피드백에는 실명, 연락처, 회사명처럼 개인이나 조직을 식별할 수 있는 정보는 쓰지 마세요. 다른 기기에서 이어하기를 위한 온라인 저장은 이 동의와 별개로, 직접 켤 때만 진행 기록을 올리며 이름과 피드백 내용은 올리지 않습니다. ",
    more: "자세한 내용은 ",
    and: "과 ",
    end: "에 있습니다.",
    // The consent box's sentence and the deletion request, which the policy
    // pages and the support-contact test read from where they are kept
    // (privacyText.js, appConfig.js): named here, not copied.
    playtestNotice: PLAYTEST_DATA_NOTICE,
    // D2 hall of fame: printed right after the consent sentence while remote save is on (its own leading space; Japanese has none).
    hallOfFameNotice: " 검사를 통과한 상위 시즌은 실행 번호와 점수로 명예의 전당에 오래 남을 수 있습니다.",
    deletion: DELETION_REQUEST_COPY,
  },
  // The consent box's sentences (src/state/useConsentToggle.js).
  consent: {
    revokeNotSaved: "동의 해제 내용을 브라우저 저장본에 반영하지 못했습니다. 저장소 권한을 확인한 뒤 다시 시도하세요.",
    grantNotSaved: "데이터 제공 동의를 브라우저 저장본에 반영하지 못했습니다.",
    revoked: "데이터 제공 동의를 해제했습니다. 미전송 원격 대기열도 삭제했습니다.",
    granted: "데이터 제공에 동의했습니다. 지금부터 마치는 사건에 적용됩니다.",
  },
  seasonLog: {
    title: "완료한 사건에서 반복적으로 활성화된 조건",
    result: "RANK {rank} · {seconds}초 · 판 다시 짜기 {count}",
    journeyLabel: "사건 간 결말 연결",
    carryover: "다음 사건 전달: {list}",
  },
  roadmap: {
    title: "사건은 완료한 판단 로그를 다음 압박으로 넘기며 순서대로 열립니다.",
    locked: "앞선 사건의 판단 로그가 필요합니다.",
    // After the card's English RANK.
    result: " · {thinking} · {seconds}초 · 판 다시 짜기 {count}",
    // 10-e: the case's stamps on this device (src/caseStamps.js), its names from result.stamps.
    stamps: "도장 {count}/3 · {list}",
    stampNames: { people: "사람 피해 0", clean: "BUST 없이", bold: "×32 이상" },
  },
  // A case card's status chip (introViewModel.js, getCaseStatusText).
  status: { playing: "진행 중", open: "시작 가능", complete: "완료됨", locked: "이전 사건 필요" },
  // The reading section under the start screen (HomeReading.jsx, scripts/static-shell.mjs):
  // what the game is, every kind of page on the site, and the newest notes. AdSense
  // 2차 분석 (2026-11-20): the start page showed nothing a reader could read.
  reading: {
    title: "읽을거리",
    intro: [
      "임계점은 브라우저에서 바로 하는 무료 금융 미스터리 게임입니다. 당신은 3년 전 대출 한 건에 혼자 반대 의견을 썼다가 지하 분석실로 밀려난 분석관이 되어, 그 대출에서 시작된 쉰다섯 개의 사건을 차례로 맡습니다.",
      "사건마다 장면을 읽고, 시간이 줄어드는 테이블에서 얼마나 걸지 정합니다. 걸수록 보상이 커지지만 보이지 않는 선을 넘으면 그 판을 잃고, 오래 붙든 조건은 다음 사건의 압박으로 돌아옵니다. 어려운 금융 용어는 처음 나올 때마다 괄호로 풀었고, 출퇴근길 같은 짧은 틈에 끊어서 하다가 다른 기기에서 이어 할 수 있습니다.",
      "아래에서 게임 방법과 사건 파일, 인물 소개, 그리고 우리 두 사람이 직접 쓰는 노트를 읽을 수 있습니다.",
    ],
    menuLabel: "사이트 메뉴",
    menuTitle: "사이트 안내",
    items: {
      guide: { label: "게임 방법", text: "테이블 규칙과 자원, 판돈과 BUST까지 한 쪽에" },
      "cases/index": { label: "사건 파일", text: "프롤로그부터 최종 사건까지, 사건마다 첫 장면과 질문" },
      characters: { label: "인물", text: "각자 처음 등장할 때의 모습으로 만나는 사람들" },
      making: { label: "만든 이야기", text: "질문 하나가 쉰다섯 사건의 게임이 되기까지" },
      "notes/index": { label: "노트", text: "금융 이야기와 설계 기록, 우리가 직접 쓰는 글" },
      about: { label: "게임 소개", text: "어떤 게임인지 한눈에" },
      faq: { label: "자주 묻는 질문", text: "저장, 랭킹, 언어, 데이터에 대한 질문" },
      contact: { label: "문의", text: "버그 제보와 의견 보내기" },
      policies: { label: "방침·약관", text: "개인정보 처리와 이용 조건" },
    },
    notesTitle: "최근 노트",
    notesAll: "노트 전체 보기",
    notesEmpty: "첫 노트를 준비하고 있습니다.",
    // 오늘의 1면: one article of the world's newspaper, fixed by the day in Seoul (src/news/newsIndex.js).
    frontTitle: "오늘의 1면",
    frontNote: "게임 속 가상 기사입니다 — 실제 사건·인물·회사와 관계없습니다",
    frontAll: "세계관 신문 전체 보기",
    // The article's date is the story's (1997~2026), not today's: said so on the dateline.
    frontDated: "작중 날짜",
    // An English or Japanese page links the Korean article page as the original (src/news/newsLocale.js); unused in Korean.
    frontOriginal: "한국어 원문",
  },
  legal: { about: "게임 소개", faq: "자주 묻는 질문", contact: "문의", privacy: "개인정보처리방침", terms: "이용약관" },
  opening: {
    firstCase: "첫 사건",
    entering: "{case} 진입 중",
    first: "첫 판단 조건 동기화 중",
    syncing: "{case} 판단 조건 동기화 중",
  },
  // E-11 번외 사건: the start screen's side slot (sideCases.getSideSlot), hidden
  // until a side case is open on this device (11-18: at its place in the story).
  sideSlot: {
    label: "번외 사건",
    heading: "번외 사건 · 랭킹 밖 · {book}",
    text: "시즌과 따로 하는 짧은 사건입니다. 시즌 저장과 랭킹은 그대로입니다.",
    // How many side cases this device has closed, of those written.
    book: "번외 {closed}/{total}",
    // After a side case's label and title.
    resumable: " · 이어하기",
    closed: " · 끝냄",
  },
};
export default introCopy;

/**
 * The NEW GAME+ button's text on either side of the blank its English name
 * fills ("{game} 시작" -> ["", " 시작"]). A function, read at render: a split
 * kept from when the module was read held the Korean on an English page.
 */
export function newGamePlusLabel() {
  return introCopy.setup.newGamePlus.split("{game}");
}

localizeTables("screens", { intro: introCopy });
