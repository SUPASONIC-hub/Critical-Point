import { localizeTables } from "../locale.js";

/**
 * The stories between the season's cases (E-11 side cases; 「번외 사건」 until
 * 2026-12-01): the screen that plays one (SideCaseScreen.jsx) and the door to
 * it on the report of the case it follows (components/StoryLinkPanel.jsx).
 * Read by key so another language can be laid over them (src/locale.js). A
 * story's own words (its label, title, scenes and endings) are its pack's
 * (src/nodes/sidePacks.js).
 *
 * `links` are the two lines that sew each one into the story (12-01, plan
 * 계획.md): `before` on the report of the case it follows, why the analyst
 * goes there next; `after` on its ending, the step into the next case, whose
 * opening scene it leads to. Neither names an ending of either case, so both
 * read the same whatever was chosen.
 */
const sideCaseCopy = {
  name: "이어지는 이야기",
  leave: "시작 화면으로",
  // Q3 (1): the story's table is its own; the season's score is not touched.
  outOfRanking: "이 이야기의 판단은 시즌 점수와 랭킹에 더하지 않습니다.",
  failed: {
    title: "이야기를 불러오지 못했습니다.",
    text: "연결을 확인한 뒤 다시 열어 주세요. 시즌 저장은 그대로입니다.",
  },
  loading: "이야기를 여는 중입니다.",
  // The ending's chip, after the story's label ("사건 17-1 · 결말").
  endingChip: "{label} · 결말",
  exit: "나가기",
  exitTitle: "저장 후 나가기",
  statusLabel: "이야기 진행 상태",
  // The report's door into it, in place of the next case's.
  eyebrow: "{label} · 이어지는 이야기",
  open: "이어서 보기",
  resume: "이어서 하기",
  // The ending's door on to the next case.
  next: "다음: {label} 「{title}」",
  links: {
    side10: {
      before: "원인 회의 회의록에는 서명 칸 일곱 개가 비어 있고, 오진우의 자리는 인사도 없이 비었습니다. 토요일 밤, 도윤하가 그가 간 곳을 찾았다고 연락합니다.",
      after: "월요일 아침, 오진우가 낸 한 장이 위원회 서류 맨 아래에 끼워집니다. 당신은 트리거랩으로 돌아갑니다. 이번에 들여다볼 자리는 통로 끝, 여덟 걸음 거리입니다.",
    },
    side03: {
      before: "펀드 보고서를 덮은 주말, 플로우온 물류센터의 강태민이 연락합니다. 오늘 밤 야간조 전원의 시간당 처리량을 잰다고, 숫자 읽는 사람이 와서 봐 달라고 합니다.",
      after: "아침 6시, 시트는 저절로 본사로 갑니다. 화이트보드 사진 한 장을 휴대폰에 넣은 채 4층으로 돌아오자, 귤 냄새와 함께 인사부 사람이 들어옵니다.",
    },
    side04: {
      before: "리스 승인위원회가 끝나고 여드레, KD은행 고객센터 야간조 팀장 한기호가 트리거랩에 사람을 청합니다. 만기 연장을 거절당한 312곳에 아침 9시 전까지 전화를 돌려야 한다고 합니다.",
      after: "09시 보고가 본사로 올라가고, 문정택의 분식집 철판에 불이 들어옵니다. 사흘 뒤 월요일, 법원에서 두 번째 봉투가 오고 반재욱이 평소보다 일찍 나와 있습니다.",
    },
    side01: {
      before: "인사위원회가 끝난 다음 날 아침, 반재욱이 권도현의 화이트보드 사진을 들고 주차장에서 기다립니다. 「아직 찾아가지 못한 사람 7명」.",
      after: "송년회가 지나고 월요일, 반재욱의 새 수첩은 그의 안주머니에 있습니다. 탕비실에는 누군가 크리스마스트리 대신 컵라면 탑을 쌓아 두었습니다.",
    },
    side02: {
      before: "섣달그믐에 문자를 보냈던 임소율이 1월 둘째 주 금요일 밤에 전화합니다. 병원에 있는 할아버지가 2층의 상자 하나를 주인에게 돌려주라고 했다고 합니다.",
      after: "공책이 갈 곳이 정해진 밤입니다. 열흘 남짓 뒤, 헌책방 셔터의 철거 예고문 위에 새 종이가 덧붙습니다. 날짜가 당겨졌습니다.",
    },
    side05: {
      before: "설을 나흘 앞둔 목요일 밤, KD은행 자금세탁방지팀의 이민서가 연락합니다. 내일 아침 거래소 카노바에 새 코인이 오르고, 이상거래 경보 1,900건이 쌓여 있다고 합니다. 다음 주 인턴십을 앞둔 문하준도 그 자리에 있습니다.",
      after: "09시 회의에 올라갈 폴더가 정해졌습니다. 열흘 뒤 2월 넷째 주 월요일, 문하준의 인턴십 첫날 아침입니다.",
    },
    side06: {
      before: "어버이날 금요일 저녁, 송하율이 전화합니다. 아래층 세입자 레 티 호아가 4월 30일에 나가기로 했는데 보증금을 아직 못 받았다고 합니다. 다음 주부터 콜센터로 가는 도윤하의 마지막 근무일입니다.",
      after: "금요일 밤의 일은 금요일 밤에 남았습니다. 월요일, 도윤하가 KD생명 구로 콜센터 첫 출근을 마치고 야간조만 남은 7층으로 당신을 부릅니다.",
    },
    side07: {
      before: "검사가 끝나는 금요일 17시 58분, KD캐피탈에서 해외 송금 네 건, 84억 원이 빠져나갑니다. 첫 승인자는 3월에 퇴사한 사람입니다. 마지막 날을 보내던 한지우가 당신을 부릅니다.",
      after: "월요일 09시 보고서의 첫 줄이 정해졌습니다. 하루 뒤 화요일 아침, 12층 엘리베이터 앞에 접힌 빈 상자 60개가 쌓여 있습니다.",
    },
    side08: {
      before: "사건이 닫히고 한 주, 당신은 KD캐피탈 위험관리부 채이안의 옆자리에 있습니다. 월요일 회수심의에 안산의 작은 사출 공장 하나가 올라와 있습니다.",
      after: "부서 의견서의 첫 줄이 올라갔습니다. 다음 날 밤부터 비가 그치지 않고, 재해 상황판이 처음으로 아는 이름들을 붉게 칠합니다.",
    },
    side09: {
      before: "광복절을 이틀 앞둔 목요일, 위험관리부에 고객채권부의 「유족 배려 안내」 87통이 올라옵니다. 그 가운데 한 통에는 아직 하루가 남아 있습니다.",
      after: "남은 편지 86통이 나갔습니다. 열흘 뒤 증인 명단이 공개되고, 대표이사실 앞 복도에서 윤상혁이 목례만 하고 지나갑니다.",
    },
    side11: {
      before: "불꽃이 끝난 밤, 한서윤이 부표를 먼저 짚었고 오진우가 「재경기」를 외쳤습니다. 이튿날 새벽, 물결스테이 앞 바닷가에 두 사람이 먼저 나와 있습니다.",
      after: "방명록에 한 줄이 남았습니다. 서울로 돌아온 첫 출근, 여덟 층 위 대표이사실의 불은 아침부터 꺼져 있습니다.",
    },
  },
};
export default sideCaseCopy;

localizeTables("screens", { sideCase: sideCaseCopy });
