import { localizeTables } from "../locale.js";

/**
 * The comfort settings (AccessibilityPanel.jsx, on the intro and in the play
 * header's dialog): the words it prints, read by key so another language can
 * be laid over them (src/locale.js, 다국어 틀). The Korean is the panel's own,
 * moved here unchanged. `toggles` is keyed by the setting each switch writes.
 */
const comfortCopy = {
  label: "편의 설정",
  tableTime: {
    legend: "테이블 시간",
    text: "테이블의 제한 시간이 이만큼 느리게 흐릅니다. 1배가 아닌 기록은 랭킹에 표시됩니다.",
    scale: "{scale}배",
  },
  toggles: {
    storyMode: {
      label: "스토리 모드",
      text: "벽이 멀어지고, 벽에 닿은 판이 다음 판으로 넘어오지 않습니다. 벽에 닿아도 장면을 건너뛰지 않습니다. 시계는 2배 느립니다. 시작 전에 켜면 첫 사건부터, 사건 중에 켜면 다음 사건부터 적용되고, 공개 랭킹에는 오르지 않습니다.",
    },
    // G43: off, a story run plays only each case's 결재 판 by hand (storyAutoCash.js).
    playAllTables: {
      label: "판 모두 직접 치기",
      text: "켜면 위 모드에서도 모든 판을 직접 확정합니다. 끄면 사건마다 결재 판만 직접 치고, 나머지 판은 카드를 고르면 열기 70으로 자동 확정됩니다.",
    },
    holdReadingClock: {
      label: "읽기 시계 자동 넘김 끄기",
      text: "장면 설명이 저절로 넘어가지 않습니다. 다 읽고 직접 테이블을 엽니다.",
    },
    foldReadScenes: {
      label: "읽은 장면 접기",
      text: "NEW GAME+ 시즌에 지난 시즌에 읽은 장면의 본문을 접습니다. 질문은 그대로 보입니다.",
    },
    calmEffects: {
      label: "번쩍임·흔들림 줄이기",
      text: "붉은 가장자리, 판정 섬광, 화면 흔들림을 약하게 합니다.",
    },
    edgeNotices: {
      label: "가장자리 알림 띄우기",
      text: "밀어붙이면 화면 아래쪽에 메신저·메일 말풍선이 잠깐 뜹니다. 지난 메시지는 위의 받은 메시지에서 볼 수 있습니다.",
    },
    crisisEdge: {
      label: "위기 가장자리 알림",
      text: "판이 벽에 가까워지면 화면 가장자리가 은은하게 밝아집니다. 카드와 글은 가리지 않습니다.",
    },
    letterKeys: {
      label: "한 글자 단축키 쓰기",
      text: "1-9, W, E, Q, P, R, N. 끄면 Space, Enter, Esc만 남습니다.",
    },
    stillIntro: {
      label: "첫 화면 움직임 멈추기",
      text: "흐르는 문구, 움직이는 그림, 깜빡이는 제목을 멈춥니다.",
    },
  },
  storyScale: {
    legend: "이야기 글 크기",
    text: "장면 설명, 판정 뒤 이야기, 사건 결말과 막간의 글자를 키웁니다. 테이블은 그대로입니다.",
    // 이야기 글 크기 (D-5), by what a player sees rather than by the factor.
    labels: ["기본", "크게", "더 크게"],
  },
  textScale: {
    legend: "글자 크기",
    text: "모든 화면의 글자를 키웁니다. 판돈·시계·타이머 숫자는 그대로입니다. 기기마다 따로 저장됩니다.",
    // 글자 크기 (E5, 2026-11-05), the same three steps as the story size.
    labels: ["기본", "크게", "더 크게"],
  },
};
export default comfortCopy;

localizeTables("screens", { comfort: comfortCopy });
