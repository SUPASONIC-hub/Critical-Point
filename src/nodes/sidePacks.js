/**
 * The stories between the season's cases (side01-side11; E-11, until 12-01
 * 「번외 사건」).
 *
 * 2026-12-01 (phone test: 「번외로 두지 말고 전체 이야기에 넣어줘. 50편이
 * 넘어도 괜찮아」, plan ..\cp-archive\메모-20261201\side-into-story\계획.md,
 * all (1)): each is a link of the story now, played between the season case
 * it follows (`unlockAfter`, whose in-world date comes just before its own) and
 * the next one, and named after it: 「사건 17-1」. The report of 사건 17 leads
 * into it and its ending leads on to 사건 18 (src/sideCases.js
 * `storyLinkAfter`, components/StoryLinkPanel.jsx, screens/SideCaseScreen.jsx);
 * one closed on this device is passed over in a later run (Q4 (1)).
 *
 * What stays as it was (Q1 (1), Q3 (1)): the id `sideNN` (never `caseNN`,
 * which the server reads as a season case), its own short shape -- 8 to 12
 * scenes, one table, three endings (state/sidePackCheck.js) -- and its own
 * record, `SIDE_CASES_KEY`. It is not in `CASE_SEQUENCE` or `CASE_PACKS`, so
 * the season's numbers -- the score's ceiling, the goals, the titles, the
 * ranking and its tables, check:pressure and check:endings -- are unchanged.
 *
 * In story order: 05-1 (side10, 2025-09-13), 14-1 (side03, 11-08), 16-1
 * (side04, 12-11), 17-1 (side01, 12-20), 18-1 (side02, 2026-01-09), 21-1
 * (side05, 02-12), 27-1 (side06, 05-08), 31-1 (side07, 06-12), 34-1 (side08,
 * 07-10), 40-1 (side09, 08-13), 42-1 (side11, 09-05);
 * tests/unit/side-cases.test.mjs holds the order.
 *
 * `side00` is the framework's placeholder, not a case: listed only in a debug
 * build visited with `?side-fixture=1`; a release drops the entry and its chunk.
 *
 * A page in another language reads the label and title from its dictionary
 * (`copy.sidePacks`) and the scenes and endings from
 * src/locales/<lang>/nodes/sideNN.js (`localizeSidePack`, src/locale.js).
 */
import { localizeSidePack } from "../locale.js";

const sideFixtureListed =
  typeof __CP_DEBUG_BUILD__ !== "undefined" &&
  __CP_DEBUG_BUILD__ &&
  new URLSearchParams(globalThis.location?.search ?? "").get("side-fixture") === "1";

export const SIDE_CASES = Object.freeze([
  { id: "side01", label: "사건 17-1", title: "아직 찾아가지 못한 일곱 명", unlockAfter: "case17", load: () => import("./side01.js").then(({ side01 }) => localizeSidePack(side01)) },
  { id: "side02", label: "사건 18-1", title: "돌려줄 것", unlockAfter: "case18", load: () => import("./side02.js").then(({ side02 }) => localizeSidePack(side02)) },
  { id: "side03", label: "사건 14-1", title: "보통의 밤", unlockAfter: "case14", load: () => import("./side03.js").then(({ side03 }) => localizeSidePack(side03)) },
  { id: "side04", label: "사건 16-1", title: "연말 정산", unlockAfter: "case16", load: () => import("./side04.js").then(({ side04 }) => localizeSidePack(side04)) },
  { id: "side05", label: "사건 21-1", title: "상장 전야", unlockAfter: "case21", load: () => import("./side05.js").then(({ side05 }) => localizeSidePack(side05)) },
  { id: "side06", label: "사건 27-1", title: "보증금", unlockAfter: "case27", load: () => import("./side06.js").then(({ side06 }) => localizeSidePack(side06)) },
  { id: "side07", label: "사건 31-1", title: "금요일 17시 58분", unlockAfter: "case31", load: () => import("./side07.js").then(({ side07 }) => localizeSidePack(side07)) },
  { id: "side08", label: "사건 34-1", title: "정상화", unlockAfter: "case34", load: () => import("./side08.js").then(({ side08 }) => localizeSidePack(side08)) },
  { id: "side09", label: "사건 40-1", title: "92일", unlockAfter: "case40", load: () => import("./side09.js").then(({ side09 }) => localizeSidePack(side09)) },
  { id: "side10", label: "사건 05-1", title: "인사 없이", unlockAfter: "case05", load: () => import("./side10.js").then(({ side10 }) => localizeSidePack(side10)) },
  { id: "side11", label: "사건 42-1", title: "부표까지", unlockAfter: "case42", load: () => import("./side11.js").then(({ side11 }) => localizeSidePack(side11)) },
  ...(sideFixtureListed
    ? [{ id: "side00", label: "사건 00-1", title: "틀 확인용 이야기", fixture: true, load: () => import("./side00.js").then(({ side00 }) => localizeSidePack(side00)) }]
    : []),
]);
