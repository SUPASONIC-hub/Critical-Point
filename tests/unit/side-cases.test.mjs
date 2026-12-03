import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";

import { createStorage } from "./helpers/browser.mjs";

/**
 * E-11 번외 사건 (E11-번외사건-설계안, all (1)): the side-case framework.
 *
 * A side case is outside the season: not in CASE_SEQUENCE, no server row, no
 * ranking row, no settled-window log, nothing in the season save, NEW GAME+,
 * the season record or the past picks -- a completion mark on this device and,
 * since 12-03, what it won or lost moved into the season's vault once
 * (gauntlet/sideCarry.js). These tests hold it to that (설계안 6절, tests 1-8).
 */

const {
  NEW_GAME_PLUS_KEY,
  NEW_GAME_PLUS_MEMORY_KEY,
  PAST_PICKS_KEY,
  SEASON_RECORD_KEY,
  SEEN_SCENES_KEY,
  SETTLED_WINDOWS_STORAGE_KEY,
  SIDE_CASES_KEY,
  STORAGE_KEY,
} = await import("../../src/appConfig.js");
const config = await import("../../src/appConfig.js");
const { LOCAL_RANKING_STORAGE_KEY, appendLocalRankingRowToRows, parseLocalRankingRows } = await import("../../src/state/useLocalRanking.js");

// The season's numbers, read before a side case is so much as imported.
const gameCases = await import("../../src/gameCases.js");
const { getAchievementProgress } = await import("../../src/featurePack.js");
const { ANALYST_TITLE_STEPS } = await import("../../src/analystTitle.js");
const engine = await import("../../src/gauntlet/gauntletEngine.js");
const fingerprint = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const ENGINE_CONSTANTS = () =>
  fingerprint({
    base: engine.BASE_SCHEMA,
    bust: engine.BUST_EFFECT,
    gauge: engine.GAUGE_MAX,
    rules: [engine.RULES_MARK_KEY, engine.RULES_MARK],
    initial: engine.RUN_INITIAL_STATE,
    mutations: Object.keys(engine.MUTATIONS),
    focus: [engine.FOCUS_MAX, engine.HAND_CAP, engine.LOCK_CAP, engine.STANCE_CHARGE, engine.STANCE_MASTERY_GOAL],
  });
// The season's ranking row and its telemetry row, as one fixed season makes them.
const seasonViews = await import("../../src/viewModels/seasonViewModels.js");
const SEASON_INPUT = {
  caseSummary: { score: 812, rank: "A", endingVariant: "open-question", completedAt: "2026-11-30T09:00:00.000Z" },
  title: "기록 분석관",
  completedCaseCount: 55,
  playerName: "테스터",
  runId: "season-1",
  sessionCode: "AB12",
  sessionId: "session-1",
  cognition: { inference: 3 },
  decisionLog: [],
  resources: { time: 40, capital: 60, trust: 55, legitimacy: 58, humanCost: 12, fatigue: 30 },
  triggers: { trust: 6 },
};
// The telemetry row's event id is new each time it is made; everything else is compared.
const seasonRows = () => {
  const { event_id: _eventId, ...telemetryRow } = seasonViews.createSeasonTelemetryPayload(SEASON_INPUT);
  return JSON.stringify([seasonViews.createSeasonLeaderboardRow(SEASON_INPUT), telemetryRow]);
};
const seasonNumbersBefore = {
  rows: seasonRows(),
  sequence: [...gameCases.CASE_SEQUENCE],
  goals: getAchievementProgress({}).map(({ id, goal }) => [id, goal]),
  titles: JSON.stringify(ANALYST_TITLE_STEPS),
  engine: ENGINE_CONSTANTS(),
};

const { side00 } = await import("../../src/nodes/side00.js");
const { side01 } = await import("../../src/nodes/side01.js");
const { side02 } = await import("../../src/nodes/side02.js");
const { side03 } = await import("../../src/nodes/side03.js");
const { side04 } = await import("../../src/nodes/side04.js");
const { side05 } = await import("../../src/nodes/side05.js");
const { side06 } = await import("../../src/nodes/side06.js");
const { side07 } = await import("../../src/nodes/side07.js");
const { side08 } = await import("../../src/nodes/side08.js");
const { side09 } = await import("../../src/nodes/side09.js");
const { side10 } = await import("../../src/nodes/side10.js");
const { side11 } = await import("../../src/nodes/side11.js");
const { SIDE_CASES } = await import("../../src/nodes/sidePacks.js");
const sideCases = await import("../../src/sideCases.js");
const sideMarks = await import("../../src/state/sideMarks.js");
const sideRun = await import("../../src/state/sideRun.js");
const { checkSidePack } = await import("../../src/state/sidePackCheck.js");
const { nodes } = await import("../../src/gameData.js");

const CASHED = { status: "cashed", cause: "cash", gauge: 42, wall: 90, pushes: 3, elapsed: 6 };
const BUST = { status: "bust", cause: "wall", gauge: 92, wall: 90, pushes: 5, elapsed: 9 };

/** Every scene to the end, first card, cashed (or bust on every second window); `vault` the season's it opens on. */
function playThrough(pack, { pick = 0, window = () => CASHED, save = false, vault = 0 } = {}) {
  let state = sideRun.createSideRun(pack, { runId: "side-test", vault });
  let index = 0;
  while (!state.outcomeChoiceId) {
    const card = pack.nodes[state.nodeId].choices[pick];
    if (save) sideRun.saveSideProgress(sideRun.touchSideRun(state, `${sideRun.sideWindowSeed(state)}|tab`, card.id));
    state = sideRun.advanceSideRun(pack, state, { choice: card, window: window(index) });
    if (save && !state.outcomeChoiceId) sideRun.saveSideProgress(state);
    index += 1;
    assert.ok(index < 50, "the side run never closed");
  }
  return state;
}

test("1: no side case is in the season: CASE_SEQUENCE is the 55 it was, and no case id is sideNN", () => {
  assert.equal(gameCases.CASE_SEQUENCE.length, 55);
  assert.deepEqual(gameCases.CASE_SEQUENCE, seasonNumbersBefore.sequence);
  assert.equal(gameCases.CASE_SEQUENCE.some(sideCases.isSideCaseId), false);
  assert.equal(gameCases.seasonCasesBase.some(({ id }) => sideCases.isSideCaseId(id)), false);
  assert.equal(Object.keys(nodes).some((nodeId) => /^s\d+_/.test(nodeId)), false, "a season scene uses a side prefix");
});

test("ids: sideNN, never caseNN -- the server's season pattern refuses it", () => {
  assert.equal(sideCases.isSideCaseId("side01"), true);
  assert.equal(sideCases.isSideCaseId("side00"), true);
  for (const id of ["case01", "final", "prologue01", "side1", "side001", "season-final", null]) assert.equal(sideCases.isSideCaseId(id), false, id);
  // is_season_case_id (supabase/migrations/20260928000000_trusted_telemetry_writes.sql).
  const seasonCaseId = /^case[0-9]{2}$/;
  assert.equal(seasonCaseId.test("side01"), false);
  assert.equal(seasonCaseId.test(side00.id), false);
});

test("2: the case helpers name a side case's scenes, code and aftershock", () => {
  assert.equal(gameCases.caseNodePrefix("side01"), "s1");
  assert.equal(gameCases.caseDisplayCode("side01"), "17-1");
  assert.equal(gameCases.caseDisplayCode("side10"), "05-1");
  assert.equal(gameCases.caseDisplayCode("side00"), "00-1");
  assert.equal(gameCases.caseAftermathNodeId("side01"), "s1_aftershock");
  assert.equal(gameCases.caseNodePrefix("side12"), "s12");
  assert.equal(sideRun.sideResultNodeId("side01"), "s1_result");
  // The season's own are as they were.
  assert.equal(gameCases.caseNodePrefix("case07"), "c7");
  assert.equal(gameCases.caseDisplayCode("case07"), "07");
  assert.equal(gameCases.caseDisplayCode("prologue02"), "P2");
});

// 11-18 「현재 준비된 번외 스토리 전부 공개해줘. 스토리 흐름 순서에 맞게 곳곳에.」
const STORY_PLACES = {
  side03: { date: "2025-11-08", unlockAfter: "case14" },
  side04: { date: "2025-12-11", unlockAfter: "case16" },
  side01: { date: "2025-12-20", unlockAfter: "case17" },
  side02: { date: "2026-01-09", unlockAfter: "case18" },
  side05: { date: "2026-02-12", unlockAfter: "case21" },
  side06: { date: "2026-05-08", unlockAfter: "case27" },
  side07: { date: "2026-06-12", unlockAfter: "case31" },
  side08: { date: "2026-07-10", unlockAfter: "case34" },
  side09: { date: "2026-08-13", unlockAfter: "case40" },
  side10: { date: "2025-09-13", unlockAfter: "case05" },
  side11: { date: "2026-09-05", unlockAfter: "case42" },
};

test("11-18: each side case opens after the season case it follows in the story, never before 프롤로그 01", () => {
  // The dates are each case file's header (and sidePacks.js's); the entry carries only `unlockAfter`.
  assert.deepEqual(Object.fromEntries(SIDE_CASES.map(({ id, unlockAfter }) => [id, unlockAfter])), Object.fromEntries(Object.entries(STORY_PLACES).map(([id, place]) => [id, place.unlockAfter])));
  assert.deepEqual(Object.keys(STORY_PLACES).sort(), SIDE_CASES.map(({ id }) => id).sort());
  const order = (caseId) => gameCases.CASE_SEQUENCE.indexOf(caseId);
  for (const { id, unlockAfter } of SIDE_CASES) {
    assert.ok(order(unlockAfter) >= order("prologue01"), `${id} opens after ${unlockAfter}, which is not a season case at or after 프롤로그 01`);
    assert.ok(order(unlockAfter) < order("final"), `${id} opens before the finale`);
  }
  // The story's order: a later date never opens earlier.
  const byDate = Object.entries(STORY_PLACES).map(([id, place]) => ({ id, ...place })).sort((a, b) => a.date.localeCompare(b.date));
  for (let i = 1; i < byDate.length; i += 1) {
    assert.ok(order(byDate[i].unlockAfter) >= order(byDate[i - 1].unlockAfter), `${byDate[i].id} (${byDate[i].date}) opens before ${byDate[i - 1].id} (${byDate[i - 1].date})`);
  }
});

// 12-01 「번외로 두지 말고 전체 이야기에 넣어줘」 (plan Q1-Q4 all (1)): each is a link of the story.
test("12-01: the report of each season case leads into the story that follows it, and that story's ending leads on to the next case", () => {
  for (const caseId of gameCases.CASE_SEQUENCE) {
    const expected = SIDE_CASES.find(({ unlockAfter }) => unlockAfter === caseId) ?? null;
    const link = sideCases.storyLinkAfter(caseId, { cases: SIDE_CASES, record: {} });
    assert.equal(link?.id ?? null, expected?.id ?? null, `${caseId} leads into ${expected?.id ?? "no story"}`);
    if (!link) continue;
    assert.equal(link.resumable, false);
    const next = sideCases.caseAfterStoryLink(link);
    assert.equal(next, gameCases.CASE_SEQUENCE[gameCases.CASE_SEQUENCE.indexOf(caseId) + 1]);
    assert.notEqual(next, null);
  }
  assert.equal(sideCases.storyLinkAfter("", { cases: SIDE_CASES, record: {} }), null);
  assert.equal(sideCases.caseAfterStoryLink({ id: "side00" }), null);
  assert.equal(sideCases.caseAfterStoryLink({ id: "side99", unlockAfter: "case99" }), null);
  // 사건 17-1 after 사건 17, then 사건 18.
  assert.equal(sideCases.storyLinkAfter("case17", { cases: SIDE_CASES, record: {} }).label, "사건 17-1");
  assert.equal(sideCases.caseAfterStoryLink(SIDE_CASES.find(({ id }) => id === "side01")), "case18");
});

test("12-01: a story closed on this device is passed over (Q4 (1)); one under way is picked up; a record from before 12-01 reads as it did", () => {
  // The record kept under the same key since E-11, as a device that played 번외 9 and started 번외 3 holds it.
  const before = {
    side09: { closedAt: "2026-11-18T00:00:00.000Z", outcomeChoiceId: "s9_after_warm", inProgress: null },
    side03: { closedAt: null, outcomeChoiceId: null, inProgress: { nodeId: "s3_floor" } },
  };
  assert.equal(sideCases.storyLinkAfter("case40", { cases: SIDE_CASES, record: before }), null);
  assert.equal(sideCases.storyLinkAfter("case14", { cases: SIDE_CASES, record: before }).resumable, true);
  assert.equal(sideCases.storyLinkAfter("case17", { cases: SIDE_CASES, record: before }).resumable, false);
  // Read from the device's own record when none is handed in.
  assert.equal(sideCases.storyLinkAfter("case05")?.id, "side10");
});

test("11-18: a report hands the start screen one side case to open, once", () => {
  sideCases.requestSideCase("case14");
  assert.equal(sideCases.peekRequestedSideCase(), null, "a season case is never handed over");
  sideCases.requestSideCase("side03");
  assert.equal(sideCases.peekRequestedSideCase(), "side03");
  sideCases.requestSideCase(null);
  assert.equal(sideCases.peekRequestedSideCase(), null);
});

test("the registry lists the eleven stories between cases in a release; the placeholder stays behind the debug build", async () => {
  // Node has no __CP_DEBUG_BUILD__, as a release has it false.
  assert.deepEqual(
    SIDE_CASES.map(({ id, label, title }) => ({ id, label, title })),
    [
      { id: "side01", label: "사건 17-1", title: "아직 찾아가지 못한 일곱 명" },
      { id: "side02", label: "사건 18-1", title: "돌려줄 것" },
      { id: "side03", label: "사건 14-1", title: "보통의 밤" },
      { id: "side04", label: "사건 16-1", title: "연말 정산" },
      { id: "side05", label: "사건 21-1", title: "상장 전야" },
      { id: "side06", label: "사건 27-1", title: "보증금" },
      { id: "side07", label: "사건 31-1", title: "금요일 17시 58분" },
      { id: "side08", label: "사건 34-1", title: "정상화" },
      { id: "side09", label: "사건 40-1", title: "92일" },
      { id: "side10", label: "사건 05-1", title: "인사 없이" },
      { id: "side11", label: "사건 42-1", title: "부표까지" },
    ],
  );
  assert.equal(side00.fixture, true);
  // Each entry loads the case file it names, and says what the file says.
  for (const [entry, pack] of [[SIDE_CASES[0], side01], [SIDE_CASES[1], side02], [SIDE_CASES[2], side03], [SIDE_CASES[3], side04], [SIDE_CASES[4], side05], [SIDE_CASES[5], side06], [SIDE_CASES[6], side07], [SIDE_CASES[7], side08], [SIDE_CASES[8], side09], [SIDE_CASES[9], side10], [SIDE_CASES[10], side11]]) {
    const loaded = await entry.load();
    assert.equal(loaded, pack);
    assert.equal(loaded.label, entry.label);
    assert.equal(loaded.title, entry.title);
    assert.equal(pack.fixture, undefined, `${entry.label} is a case, not the placeholder`);
  }
});

test("번외 1 is a sound side pack: 8 to 12 scenes, no season scene, every speaker profiled and painted", async () => {
  assert.deepEqual(checkSidePack(side01, { seasonNodeIds: Object.keys(nodes) }), []);
  const sceneIds = Object.keys(side01.nodes);
  assert.ok(sceneIds.length >= 8 && sceneIds.length <= 12, `${sceneIds.length} scenes`);
  assert.deepEqual(Object.keys(side01.outcomes).sort(), side01.nodes.s1_aftershock.choices.map(({ id }) => id).sort());
  const { getCharacterProfile } = await import("../../src/gameDialogue.js");
  const { getSpeakerPortrait } = await import("../../src/speakerPortraits.js");
  for (const [nodeId, scene] of Object.entries(side01.nodes)) {
    assert.ok(getCharacterProfile(scene.speaker, null), `${nodeId}: ${scene.speaker} has no profile`);
    assert.ok(getSpeakerPortrait(scene.speaker), `${nodeId}: ${scene.speaker} has no portrait (never a silhouette)`);
  }
});

test("번외 1's copy keeps the season's lengths: labels 30, scenes 420, a cognition on every card", () => {
  for (const [nodeId, scene] of Object.entries(side01.nodes)) {
    assert.ok([...scene.text].length <= 420, `${nodeId}: ${[...scene.text].length} characters`);
    assert.ok(Array.isArray(scene.memo) && scene.memo.length > 0, `${nodeId}: no memo`);
    assert.ok(scene.place && scene.clock, `${nodeId}: no place or clock`);
    for (const choice of scene.choices) {
      assert.ok([...choice.label].length <= 30, `${choice.id}: ${[...choice.label].length} characters`);
      assert.ok(Object.keys(choice.cognition ?? {}).length > 0, `${choice.id}: no cognition`);
    }
  }
  for (const [id, { text }] of Object.entries(side01.outcomes)) assert.ok([...text].length <= 420, `${id}: ${[...text].length} characters`);
});

test("번외 1 is the Saturday between 사건 17's committee and the 송년회, and it never says what became of the notebook", () => {
  // 2025-12-19 (금) committee, 12-21 (일) 송년회 (docs/canon.md): the 20th is a Saturday.
  assert.equal(new Date(Date.UTC(2025, 11, 20)).getUTCDay(), 6);
  assert.match(side01.nodes.s1_start.clock, /^12월 20일 \(토\)/);
  const copy = JSON.stringify(side01);
  // 사건 17 ends on court, owners, fire or its hidden route; a side case read after any of them holds.
  for (const fate of ["법원에 냈", "태웠", "태운 ", "뜯어", "돌려준 수첩"]) assert.equal(copy.includes(fate), false, fate);
  // 47명, of whom 7 not yet visited (case17.js c17_unreached).
  assert.match(side01.nodes.s1_start.text, /아직 찾아가지 못한 사람 7명/);
});

test("번외 1 plays to each of its three endings, on every route through its branches, without touching the engine", () => {
  const pack = sideRun.prepareSidePack(side01);
  const endings = new Set();
  const routes = new Set();
  // Every card of every scene, walked: each path through the case. The
  // shortest asks seven decisions (it skips the folding, the lunch and the
  // phone), the longest ten.
  const walk = (state, path) => {
    if (state.outcomeChoiceId) {
      endings.add(state.outcomeChoiceId);
      routes.add(path.join(">"));
      assert.ok(state.log.length >= 7 && state.log.length <= 10, `${path.join(">")}: ${state.log.length} decisions`);
      for (const value of Object.values(state.resources)) assert.ok(Number.isFinite(value));
      return;
    }
    const scene = pack.nodes[state.nodeId];
    for (const choice of scene.choices) walk(sideRun.advanceSideRun(pack, state, { choice, window: CASHED }), [...path, state.nodeId]);
  };
  walk(sideRun.createSideRun(pack, { runId: "side01-walk" }), []);
  assert.deepEqual([...endings].sort(), ["s1_after_blank", "s1_after_hers", "s1_after_order"]);
  // Every scene is on some route.
  const visited = new Set([...routes].flatMap((route) => route.split(">")));
  assert.deepEqual([...visited].sort(), Object.keys(side01.nodes).sort());
  // A bust on every second window still closes it.
  assert.ok(playThrough(pack, { pick: 2, window: (index) => (index % 2 ? BUST : CASHED) }).outcomeChoiceId);
  assert.equal(ENGINE_CONSTANTS(), seasonNumbersBefore.engine, "the engine's constants moved");
});

test("번외 2 is a sound side pack: 8 to 12 scenes, no season scene, every speaker profiled and painted", async () => {
  assert.deepEqual(checkSidePack(side02, { seasonNodeIds: Object.keys(nodes) }), []);
  const sceneIds = Object.keys(side02.nodes);
  assert.ok(sceneIds.length >= 8 && sceneIds.length <= 12, `${sceneIds.length} scenes`);
  assert.deepEqual(Object.keys(side02.outcomes).sort(), side02.nodes.s2_aftershock.choices.map(({ id }) => id).sort());
  const { getCharacterProfile } = await import("../../src/gameDialogue.js");
  const { getSpeakerPortrait } = await import("../../src/speakerPortraits.js");
  for (const [nodeId, scene] of Object.entries(side02.nodes)) {
    assert.ok(getCharacterProfile(scene.speaker, null), `${nodeId}: ${scene.speaker} has no profile`);
    assert.ok(getSpeakerPortrait(scene.speaker), `${nodeId}: ${scene.speaker} has no portrait (never a silhouette)`);
  }
  // No scene id or card id of 번외 1 is reused.
  const first = new Set([...Object.keys(side01.nodes), ...Object.values(side01.nodes).flatMap((scene) => scene.choices.map(({ id }) => id))]);
  for (const id of [...sceneIds, ...Object.values(side02.nodes).flatMap((scene) => scene.choices.map((choice) => choice.id))]) assert.equal(first.has(id), false, id);
});

test("번외 2's copy keeps the season's lengths: labels 30, scenes 420, a cognition on every card", () => {
  for (const [nodeId, scene] of Object.entries(side02.nodes)) {
    assert.ok([...scene.text].length <= 420, `${nodeId}: ${[...scene.text].length} characters`);
    assert.ok(Array.isArray(scene.memo) && scene.memo.length > 0, `${nodeId}: no memo`);
    assert.ok(scene.place && scene.clock, `${nodeId}: no place or clock`);
    for (const choice of scene.choices) {
      assert.ok([...choice.label].length <= 30, `${choice.id}: ${[...choice.label].length} characters`);
      assert.ok(Object.keys(choice.cognition ?? {}).length > 0, `${choice.id}: no cognition`);
    }
  }
  for (const [id, { text }] of Object.entries(side02.outcomes)) assert.ok([...text].length <= 420, `${id}: ${[...text].length} characters`);
});

test("번외 2 is the Friday ten days before 사건 19, and leaves 사건 19's night and 사건 45 alone", () => {
  // 2026-01-09 is a Friday; 사건 19's change notice is 1월 16일 (금) and it opens 1월 19일 (docs/canon.md).
  assert.equal(new Date(Date.UTC(2026, 0, 9)).getUTCDay(), 5);
  assert.match(side02.nodes.s2_start.clock, /^1월 9일 \(금\)/);
  // The notice on the shutter still says April: the 72 hours have not begun.
  assert.match(side02.nodes.s2_start.text, /4월 14일/);
  const copy = JSON.stringify(side02);
  for (const later of ["1월 22일", "72시간", "312상자", "굴착기", "KD리얼티"]) assert.equal(copy.includes(later), false, later);
  // 임소율 reads the margins of the boxes only in 사건 19 (c19_labels); her birthday is in a book, not a box.
  for (const margin of ["여백", "사람을 적어"]) assert.equal(copy.includes(margin), false, margin);
  assert.match(side02.nodes.s2_shelf.text, /그건 상자에 없어/);
  // Whether 임경수 ever went himself is not said: 사건 45.
  for (const fate of ["돌아가셨", "장례", "발인", "퇴원했"]) assert.equal(copy.includes(fate), false, fate);
});

test("번외 2 plays to each of its three endings, on every route through its branches, without touching the engine", () => {
  const pack = sideRun.prepareSidePack(side02);
  const endings = new Set();
  const routes = new Set();
  // The shortest asks eight decisions (it skips 1998's story, the drawing and
  // tonight's notebook), the longest eleven.
  const walk = (state, path) => {
    if (state.outcomeChoiceId) {
      endings.add(state.outcomeChoiceId);
      routes.add(path.join(">"));
      assert.ok(state.log.length >= 8 && state.log.length <= 11, `${path.join(">")}: ${state.log.length} decisions`);
      for (const value of Object.values(state.resources)) assert.ok(Number.isFinite(value));
      return;
    }
    const scene = pack.nodes[state.nodeId];
    for (const choice of scene.choices) walk(sideRun.advanceSideRun(pack, state, { choice, window: CASHED }), [...path, state.nodeId]);
  };
  walk(sideRun.createSideRun(pack, { runId: "side02-walk" }), []);
  assert.deepEqual([...endings].sort(), ["s2_after_hand", "s2_after_himself", "s2_after_opinion"]);
  const visited = new Set([...routes].flatMap((route) => route.split(">")));
  assert.deepEqual([...visited].sort(), Object.keys(side02.nodes).sort());
  assert.ok(playThrough(pack, { pick: 2, window: (index) => (index % 2 ? BUST : CASHED) }).outcomeChoiceId);
  assert.equal(ENGINE_CONSTANTS(), seasonNumbersBefore.engine, "the engine's constants moved");
});

test("번외 3 is a sound side pack: 8 to 12 scenes, no season scene, every speaker profiled and painted", async () => {
  assert.deepEqual(checkSidePack(side03, { seasonNodeIds: Object.keys(nodes) }), []);
  const sceneIds = Object.keys(side03.nodes);
  assert.ok(sceneIds.length >= 8 && sceneIds.length <= 12, `${sceneIds.length} scenes`);
  assert.deepEqual(Object.keys(side03.outcomes).sort(), side03.nodes.s3_aftershock.choices.map(({ id }) => id).sort());
  const { getCharacterProfile } = await import("../../src/gameDialogue.js");
  const { getSpeakerPortrait } = await import("../../src/speakerPortraits.js");
  for (const [nodeId, scene] of Object.entries(side03.nodes)) {
    assert.ok(getCharacterProfile(scene.speaker, null), `${nodeId}: ${scene.speaker} has no profile`);
    assert.ok(getSpeakerPortrait(scene.speaker), `${nodeId}: ${scene.speaker} has no portrait (never a silhouette)`);
  }
  // No scene id or card id of 번외 1 or 2 is reused.
  const earlier = new Set([side01, side02].flatMap((pack) => [...Object.keys(pack.nodes), ...Object.values(pack.nodes).flatMap((scene) => scene.choices.map(({ id }) => id))]));
  for (const id of [...sceneIds, ...Object.values(side03.nodes).flatMap((scene) => scene.choices.map((choice) => choice.id))]) assert.equal(earlier.has(id), false, id);
});

test("번외 3's copy keeps the season's lengths: labels 30, scenes 420, a cognition on every card", () => {
  for (const [nodeId, scene] of Object.entries(side03.nodes)) {
    assert.ok([...scene.text].length <= 420, `${nodeId}: ${[...scene.text].length} characters`);
    assert.ok(Array.isArray(scene.memo) && scene.memo.length > 0, `${nodeId}: no memo`);
    assert.ok(scene.place && scene.clock, `${nodeId}: no place or clock`);
    for (const choice of scene.choices) {
      assert.ok([...choice.label].length <= 30, `${choice.id}: ${[...choice.label].length} characters`);
      assert.ok(Object.keys(choice.cognition ?? {}).length > 0, `${choice.id}: no cognition`);
    }
  }
  for (const [id, { text }] of Object.entries(side03.outcomes)) assert.ok([...text].length <= 420, `${id}: ${[...text].length} characters`);
});

test("번외 3 is the Saturday before 수능, and leaves everything 사건 16 tells for 사건 16", () => {
  // 2025-11-08 is a Saturday: after 사건 15's opening day (수능 D-6, 11월 7일) and
  // five days before 수능 (11월 13일, docs/canon.md), whose evening brings the
  // first rumour of robots (c16_start_warm). The first snow is 11월 27일.
  assert.equal(new Date(Date.UTC(2025, 10, 8)).getUTCDay(), 6);
  assert.match(side03.nodes.s3_start.clock, /^11월 8일 \(토\)/);
  const copy = JSON.stringify(side03);
  // Nobody on the floor has heard of the robots, the lease or the text of 04:12.
  for (const later of ["로봇", "다람이", "리스", "KD캐피탈", "4시 12분", "12월 31일", "120대", "계약 종료", "최서진", "권도현"]) assert.equal(copy.includes(later), false, later);
  // Why 강태민 buys two cup noodles is c16_roof's to tell.
  for (const roof of ["정우", "산업재해", "쓰러"]) assert.equal(copy.includes(roof), false, roof);
  assert.match(side03.nodes.s3_break.text, /왜냐고 물어도 안 알려 줘/);
  // The endings never say the measurement changed anything.
  for (const effect of ["반영됐", "바뀌었", "갱신됐", "재계약"]) assert.equal(copy.includes(effect), false, effect);
});

test("번외 3 plays to each of its three endings, on every route through its branches, without touching the engine", () => {
  const pack = sideRun.prepareSidePack(side03);
  const endings = new Set();
  const routes = new Set();
  // The shortest asks seven decisions (it skips the conveyor, the tally and the
  // dock), the longest ten.
  const walk = (state, path) => {
    if (state.outcomeChoiceId) {
      endings.add(state.outcomeChoiceId);
      routes.add(path.join(">"));
      assert.ok(state.log.length >= 7 && state.log.length <= 10, `${path.join(">")}: ${state.log.length} decisions`);
      for (const value of Object.values(state.resources)) assert.ok(Number.isFinite(value));
      return;
    }
    const scene = pack.nodes[state.nodeId];
    for (const choice of scene.choices) walk(sideRun.advanceSideRun(pack, state, { choice, window: CASHED }), [...path, state.nodeId]);
  };
  walk(sideRun.createSideRun(pack, { runId: "side03-walk" }), []);
  assert.deepEqual([...endings].sort(), ["s3_after_board", "s3_after_memo", "s3_after_note"]);
  const visited = new Set([...routes].flatMap((route) => route.split(">")));
  assert.deepEqual([...visited].sort(), Object.keys(side03.nodes).sort());
  assert.ok(playThrough(pack, { pick: 2, window: (index) => (index % 2 ? BUST : CASHED) }).outcomeChoiceId);
  assert.equal(ENGINE_CONSTANTS(), seasonNumbersBefore.engine, "the engine's constants moved");
});

test("번외 4 is a sound side pack: 8 to 12 scenes, no season scene, every speaker profiled and painted", async () => {
  assert.deepEqual(checkSidePack(side04, { seasonNodeIds: Object.keys(nodes) }), []);
  const sceneIds = Object.keys(side04.nodes);
  assert.ok(sceneIds.length >= 8 && sceneIds.length <= 12, `${sceneIds.length} scenes`);
  assert.deepEqual(Object.keys(side04.outcomes).sort(), side04.nodes.s4_aftershock.choices.map(({ id }) => id).sort());
  const { getCharacterProfile } = await import("../../src/gameDialogue.js");
  const { getSpeakerPortrait } = await import("../../src/speakerPortraits.js");
  for (const [nodeId, scene] of Object.entries(side04.nodes)) {
    assert.ok(getCharacterProfile(scene.speaker, null), `${nodeId}: ${scene.speaker} has no profile`);
    assert.ok(getSpeakerPortrait(scene.speaker), `${nodeId}: ${scene.speaker} has no portrait (never a silhouette)`);
  }
  // No scene id or card id of 번외 1, 2 or 3 is reused.
  const earlier = new Set([side01, side02, side03].flatMap((pack) => [...Object.keys(pack.nodes), ...Object.values(pack.nodes).flatMap((scene) => scene.choices.map(({ id }) => id))]));
  for (const id of [...sceneIds, ...Object.values(side04.nodes).flatMap((scene) => scene.choices.map((choice) => choice.id))]) assert.equal(earlier.has(id), false, id);
});

test("번외 4's copy keeps the season's lengths: labels 30, scenes 420, a cognition on every card", () => {
  for (const [nodeId, scene] of Object.entries(side04.nodes)) {
    assert.ok([...scene.text].length <= 420, `${nodeId}: ${[...scene.text].length} characters`);
    assert.ok(Array.isArray(scene.memo) && scene.memo.length > 0, `${nodeId}: no memo`);
    assert.ok(scene.place && scene.clock, `${nodeId}: no place or clock`);
    for (const choice of scene.choices) {
      assert.ok([...choice.label].length <= 30, `${choice.id}: ${[...choice.label].length} characters`);
      assert.ok(Object.keys(choice.cognition ?? {}).length > 0, `${choice.id}: no cognition`);
    }
  }
  for (const [id, { text }] of Object.entries(side04.outcomes)) assert.ok([...text].length <= 420, `${id}: ${[...text].length} characters`);
});

test("번외 4 is the Thursday between 사건 16's committee and 사건 17, and says nothing either of them tells", () => {
  // 2025-12-11 is a Thursday: eight days after 사건 16's 리스 승인위원회 (12월 3일)
  // and four before 사건 17 opens (12월 15일, docs/canon.md).
  assert.equal(new Date(Date.UTC(2025, 11, 11)).getUTCDay(), 4);
  assert.match(side04.nodes.s4_start.clock, /^12월 11일 \(목\)/);
  assert.match(side04.nodes.s4_callback.clock, /^12월 12일 \(금\)/);
  const copy = JSON.stringify(side04);
  for (const later of ["로봇", "다람이", "리스", "KD캐피탈", "인사위원회", "송년회", "계약 종료", "강태민", "배수경", "유하온"]) assert.equal(copy.includes(later), false, later);
  // The detail line names the loan and nothing that happens to it.
  assert.match(side04.nodes.s4_bottom.text, /관련 대출 2023-0412 관리 대상/);
  assert.match(side04.nodes.s4_bottom.text, /열한 쪽짜리 반대 의견/);
  // The sales pass the re-review bar: (1,140 + 980 + 610) / 3 = 910 against 80% of 1,000.
  assert.equal((1140 + 980 + 610) / 3, 910);
  assert.match(side04.nodes.s4_receipt.text, /한 달 910만 원/);
  // The endings never say whether the extension was granted.
  for (const effect of ["연장됐", "연장되었", "승인됐", "승인되었", "통과됐", "받아들여"]) assert.equal(copy.includes(effect), false, effect);
});

test("번외 4 plays to each of its three endings, on every route through its branches, without touching the engine", () => {
  const pack = sideRun.prepareSidePack(side04);
  const endings = new Set();
  const routes = new Set();
  // The shortest asks nine decisions (it skips the queue), the longest ten.
  const walk = (state, path) => {
    if (state.outcomeChoiceId) {
      endings.add(state.outcomeChoiceId);
      routes.add(path.join(">"));
      assert.ok(state.log.length >= 9 && state.log.length <= 10, `${path.join(">")}: ${state.log.length} decisions`);
      for (const value of Object.values(state.resources)) assert.ok(Number.isFinite(value));
      return;
    }
    const scene = pack.nodes[state.nodeId];
    for (const choice of scene.choices) walk(sideRun.advanceSideRun(pack, state, { choice, window: CASHED }), [...path, state.nodeId]);
  };
  walk(sideRun.createSideRun(pack, { runId: "side04-walk" }), []);
  assert.deepEqual([...endings].sort(), ["s4_after_code", "s4_after_request", "s4_after_script"]);
  const visited = new Set([...routes].flatMap((route) => route.split(">")));
  assert.deepEqual([...visited].sort(), Object.keys(side04.nodes).sort());
  assert.ok(playThrough(pack, { pick: 2, window: (index) => (index % 2 ? BUST : CASHED) }).outcomeChoiceId);
  assert.equal(ENGINE_CONSTANTS(), seasonNumbersBefore.engine, "the engine's constants moved");
});

test("번외 5 is a sound side pack: 8 to 12 scenes, no season scene, every speaker profiled and painted", async () => {
  assert.deepEqual(checkSidePack(side05, { seasonNodeIds: Object.keys(nodes) }), []);
  const sceneIds = Object.keys(side05.nodes);
  assert.ok(sceneIds.length >= 8 && sceneIds.length <= 12, `${sceneIds.length} scenes`);
  assert.deepEqual(Object.keys(side05.outcomes).sort(), side05.nodes.s5_aftershock.choices.map(({ id }) => id).sort());
  const { getCharacterProfile } = await import("../../src/gameDialogue.js");
  const { getSpeakerPortrait } = await import("../../src/speakerPortraits.js");
  for (const [nodeId, scene] of Object.entries(side05.nodes)) {
    assert.ok(getCharacterProfile(scene.speaker, null), `${nodeId}: ${scene.speaker} has no profile`);
    assert.ok(getSpeakerPortrait(scene.speaker), `${nodeId}: ${scene.speaker} has no portrait (never a silhouette)`);
  }
  // No scene id or card id of 번외 1, 2 or 3 is reused.
  const earlier = new Set([side01, side02, side03].flatMap((pack) => [...Object.keys(pack.nodes), ...Object.values(pack.nodes).flatMap((scene) => scene.choices.map(({ id }) => id))]));
  for (const id of [...sceneIds, ...Object.values(side05.nodes).flatMap((scene) => scene.choices.map((choice) => choice.id))]) assert.equal(earlier.has(id), false, id);
});

test("번외 5's copy keeps the season's lengths: labels 30, scenes 420, a cognition on every card", () => {
  for (const [nodeId, scene] of Object.entries(side05.nodes)) {
    assert.ok([...scene.text].length <= 420, `${nodeId}: ${[...scene.text].length} characters`);
    assert.ok(Array.isArray(scene.memo) && scene.memo.length > 0, `${nodeId}: no memo`);
    assert.ok(scene.place && scene.clock, `${nodeId}: no place or clock`);
    for (const choice of scene.choices) {
      assert.ok([...choice.label].length <= 30, `${choice.id}: ${[...choice.label].length} characters`);
      assert.ok(Object.keys(choice.cognition ?? {}).length > 0, `${choice.id}: no cognition`);
    }
  }
  for (const [id, { text }] of Object.entries(side05.outcomes)) assert.ok([...text].length <= 420, `${id}: ${[...text].length} characters`);
});

test("번외 5 is the Thursday between 사건 21 and 22, and keeps the line its plan drew (Q5 (1))", () => {
  // 2026-02-12 is a Thursday: three days after 사건 21 (2월 9일) and eleven
  // before 사건 22 opens (2월 23일, docs/canon.md).
  assert.equal(new Date(Date.UTC(2026, 1, 12)).getUTCDay(), 4);
  assert.match(side05.nodes.s5_start.clock, /^2월 12일 \(목\)/);
  assert.match(side05.nodes.s5_overseas.clock, /^2월 13일 \(금\)/);
  const copy = JSON.stringify(side05);
  // Nothing of 사건 20-22 is told here.
  for (const later of ["노아", "에코", "끝까지정밀", "탁예린", "수료식", "핏스코어"]) assert.equal(copy.includes(later), false, later);
  // No price moves, nobody profits, nothing reads as buy or sell.
  for (const banned of ["사세요", "사라", "파세요", "팔라", "수익", "올랐", "급등", "떡상", "몇 배"]) assert.equal(copy.includes(banned), false, banned);
  // The one month's interest the banner promises: 12% a year on 3,800만 원.
  assert.equal((3800 * 12) / 100 / 12, 38);
  assert.match(side05.nodes.s5_call.text, /3,800만 원/);
  assert.match(side05.nodes.s5_call.text, /38만 원/);
  // The endings never say what the listing did or whether the money came back.
  for (const effect of ["가격", "시세", "돌려받", "회수"]) assert.equal(JSON.stringify(side05.outcomes).includes(effect), false, effect);
});

test("번외 5 plays to each of its three endings, on every route through its branches, without touching the engine", () => {
  const pack = sideRun.prepareSidePack(side05);
  const endings = new Set();
  const routes = new Set();
  // The shortest asks eight decisions (handing the rows over skips the fee), the longest nine.
  const walk = (state, path) => {
    if (state.outcomeChoiceId) {
      endings.add(state.outcomeChoiceId);
      routes.add(path.join(">"));
      assert.ok(state.log.length >= 8 && state.log.length <= 9, `${path.join(">")}: ${state.log.length} decisions`);
      for (const value of Object.values(state.resources)) assert.ok(Number.isFinite(value));
      return;
    }
    const scene = pack.nodes[state.nodeId];
    for (const choice of scene.choices) walk(sideRun.advanceSideRun(pack, state, { choice, window: CASHED }), [...path, state.nodeId]);
  };
  walk(sideRun.createSideRun(pack, { runId: "side05-walk" }), []);
  assert.deepEqual([...endings].sort(), ["s5_after_banner", "s5_after_folder", "s5_after_report"]);
  const visited = new Set([...routes].flatMap((route) => route.split(">")));
  assert.deepEqual([...visited].sort(), Object.keys(side05.nodes).sort());
  assert.ok(playThrough(pack, { pick: 2, window: (index) => (index % 2 ? BUST : CASHED) }).outcomeChoiceId);
  assert.equal(ENGINE_CONSTANTS(), seasonNumbersBefore.engine, "the engine's constants moved");
});

test("번외 6 is a sound side pack: 8 to 12 scenes, no season scene, every speaker profiled and painted", async () => {
  assert.deepEqual(checkSidePack(side06, { seasonNodeIds: Object.keys(nodes) }), []);
  const sceneIds = Object.keys(side06.nodes);
  assert.ok(sceneIds.length >= 8 && sceneIds.length <= 12, `${sceneIds.length} scenes`);
  assert.deepEqual(Object.keys(side06.outcomes).sort(), side06.nodes.s6_aftershock.choices.map(({ id }) => id).sort());
  const { getCharacterProfile } = await import("../../src/gameDialogue.js");
  const { getSpeakerPortrait } = await import("../../src/speakerPortraits.js");
  for (const [nodeId, scene] of Object.entries(side06.nodes)) {
    assert.ok(getCharacterProfile(scene.speaker, null), `${nodeId}: ${scene.speaker} has no profile`);
    assert.ok(getSpeakerPortrait(scene.speaker), `${nodeId}: ${scene.speaker} has no portrait (never a silhouette)`);
  }
  // No scene id or card id of 번외 1, 2 or 3 is reused.
  const earlier = new Set([side01, side02, side03].flatMap((pack) => [...Object.keys(pack.nodes), ...Object.values(pack.nodes).flatMap((scene) => scene.choices.map(({ id }) => id))]));
  for (const id of [...sceneIds, ...Object.values(side06.nodes).flatMap((scene) => scene.choices.map((choice) => choice.id))]) assert.equal(earlier.has(id), false, id);
});

test("번외 6's copy keeps the season's lengths: labels 30, scenes 420, a cognition on every card", () => {
  for (const [nodeId, scene] of Object.entries(side06.nodes)) {
    assert.ok([...scene.text].length <= 420, `${nodeId}: ${[...scene.text].length} characters`);
    assert.ok(Array.isArray(scene.memo) && scene.memo.length > 0, `${nodeId}: no memo`);
    assert.ok(scene.place && scene.clock, `${nodeId}: no place or clock`);
    for (const choice of scene.choices) {
      assert.ok([...choice.label].length <= 30, `${choice.id}: ${[...choice.label].length} characters`);
      assert.ok(Object.keys(choice.cognition ?? {}).length > 0, `${choice.id}: no cognition`);
    }
  }
  for (const [id, { text }] of Object.entries(side06.outcomes)) assert.ok([...text].length <= 420, `${id}: ${[...text].length} characters`);
});

test("번외 6 is the Friday between 사건 27 and 28, shows the row and never how it is made, and says no ending's result", () => {
  // 2026-05-08 is a Friday (어버이날): four days after 사건 27 opens (5월 4일 월),
  // the last working day before 도윤하's KD생명 posting (사건 28, 「다음 주부터」).
  assert.equal(new Date(Date.UTC(2026, 4, 8)).getUTCDay(), 5);
  assert.equal(new Date(Date.UTC(2026, 4, 11)).getUTCDay(), 1);
  assert.match(side06.nodes.s6_start.clock, /^5월 8일 \(금\)/);
  assert.match(side06.nodes.s6_branch.text, /5월 11일 \(월\) 09:30/);
  const copy = JSON.stringify(side06);
  // 사건 26 and 27 keep their own: the 평택 site is a line, no bank run, no 신협, no 채도훈.
  for (const theirs of ["새봄신협", "군산", "뱅크런", "번호표", "르하임", "620억", "채도훈", "대본 4번", "부지급"]) assert.equal(copy.includes(theirs), false, theirs);
  // The row is shown, not explained (금융 소재 기획 3절 6).
  assert.match(side06.nodes.s6_row.text, /2억 1천만 원, 2억 1천만 원, 2억 1천만 원/);
  for (const how of ["수법", "동시 진행", "동시진행", "깡통", "리베이트", "바지 사장"]) assert.equal(copy.includes(how), false, how);
  // 레 티 호아's speech is Korean: no Latin word in any scene but KD.
  for (const scene of Object.values(side06.nodes)) assert.equal(/[A-Za-z]{2,}/.test(scene.text.replace(/KD/g, "")), false, scene.title);
  // The endings never say a deposit came back or a loan was stopped.
  for (const effect of ["돌려받았", "보류됐", "보류되었", "받아들여졌", "승인됐", "막았"]) assert.equal(copy.includes(effect), false, effect);
});

test("번외 6 plays to each of its three endings, on every route through its branches, without touching the engine", () => {
  const pack = sideRun.prepareSidePack(side06);
  const endings = new Set();
  const routes = new Set();
  // The shortest asks eight decisions (it skips the next window), the longest nine.
  const walk = (state, path) => {
    if (state.outcomeChoiceId) {
      endings.add(state.outcomeChoiceId);
      routes.add(path.join(">"));
      assert.ok(state.log.length >= 8 && state.log.length <= 9, `${path.join(">")}: ${state.log.length} decisions`);
      for (const value of Object.values(state.resources)) assert.ok(Number.isFinite(value));
      return;
    }
    const scene = pack.nodes[state.nodeId];
    for (const choice of scene.choices) walk(sideRun.advanceSideRun(pack, state, { choice, window: CASHED }), [...path, state.nodeId]);
  };
  walk(sideRun.createSideRun(pack, { runId: "side06-walk" }), []);
  assert.deepEqual([...endings].sort(), ["s6_after_branch", "s6_after_hold", "s6_after_notice"]);
  const visited = new Set([...routes].flatMap((route) => route.split(">")));
  assert.deepEqual([...visited].sort(), Object.keys(side06.nodes).sort());
  assert.ok(playThrough(pack, { pick: 2, window: (index) => (index % 2 ? BUST : CASHED) }).outcomeChoiceId);
  assert.equal(ENGINE_CONSTANTS(), seasonNumbersBefore.engine, "the engine's constants moved");
});

test("번외 7 is a sound side pack: 8 to 12 scenes, no season scene, every speaker profiled and painted", async () => {
  assert.deepEqual(checkSidePack(side07, { seasonNodeIds: Object.keys(nodes) }), []);
  const sceneIds = Object.keys(side07.nodes);
  assert.ok(sceneIds.length >= 8 && sceneIds.length <= 12, `${sceneIds.length} scenes`);
  assert.deepEqual(Object.keys(side07.outcomes).sort(), side07.nodes.s7_aftershock.choices.map(({ id }) => id).sort());
  const { getCharacterProfile } = await import("../../src/gameDialogue.js");
  const { getSpeakerPortrait } = await import("../../src/speakerPortraits.js");
  for (const [nodeId, scene] of Object.entries(side07.nodes)) {
    assert.ok(getCharacterProfile(scene.speaker, null), `${nodeId}: ${scene.speaker} has no profile`);
    assert.ok(getSpeakerPortrait(scene.speaker), `${nodeId}: ${scene.speaker} has no portrait (never a silhouette)`);
  }
  // No scene id or card id of 번외 1 to 3 is reused.
  const earlier = new Set([side01, side02, side03].flatMap((pack) => [...Object.keys(pack.nodes), ...Object.values(pack.nodes).flatMap((scene) => scene.choices.map(({ id }) => id))]));
  for (const id of [...sceneIds, ...Object.values(side07.nodes).flatMap((scene) => scene.choices.map((choice) => choice.id))]) assert.equal(earlier.has(id), false, id);
});

test("번외 7's copy keeps the season's lengths: labels 30, scenes 420, a cognition on every card", () => {
  for (const [nodeId, scene] of Object.entries(side07.nodes)) {
    assert.ok([...scene.text].length <= 420, `${nodeId}: ${[...scene.text].length} characters`);
    assert.ok(Array.isArray(scene.memo) && scene.memo.length > 0, `${nodeId}: no memo`);
    assert.ok(scene.place && scene.clock, `${nodeId}: no place or clock`);
    for (const choice of scene.choices) {
      assert.ok([...choice.label].length <= 30, `${choice.id}: ${[...choice.label].length} characters`);
      assert.ok(Object.keys(choice.cognition ?? {}).length > 0, `${choice.id}: no cognition`);
    }
  }
  for (const [id, { text }] of Object.entries(side07.outcomes)) assert.ok([...text].length <= 420, `${id}: ${[...text].length} characters`);
});

test("번외 7 is the last Friday of 사건 31's inspection, leaves 사건 32-33 and 44 alone, and never says how anyone got in", () => {
  // 사건 31 opens 6월 8일 (월) for five days (docs/canon.md): 2026-06-12 is its Friday,
  // and the case runs to Monday the 15th, the day before 사건 32's search (6월 16일).
  assert.equal(new Date(Date.UTC(2026, 5, 12)).getUTCDay(), 5);
  assert.match(side07.nodes.s7_start.clock, /^6월 12일 \(금\)/);
  assert.match(side07.nodes.s7_monday.clock, /^6월 15일 \(월\)/);
  const copy = JSON.stringify(side07);
  // Nothing of the raid, 백아린's report or 사건 44's trial.
  for (const later of ["압수수색", "백아린", "공익신고", "징계", "나은호", "선고", "집행유예", "무죄", "윤상혁"]) assert.equal(copy.includes(later), false, later);
  // 기획 3절 6: accounts, times and approval lines only -- no method, no tool, no weakness.
  for (const method of ["비밀번호", "악성", "피싱", "해킹", "취약", "침입 경로", "백신", "랜선"]) assert.equal(copy.includes(method), false, method);
  assert.match(side07.nodes.s7_account.text, /어떻게 들어왔는지는 저도 몰라요/);
  // 사건 44's habit: the shared account stays, whatever the ending.
  assert.match(side07.outcomes.s7_after_cause.text, /공용 계정은 그대로입니다/);
  // 84억 = 31 + 9 + 18 + 26, and 11억 2천만 back leaves 72억 8천만.
  assert.equal(31 + 9 + 18 + 26, 84);
  assert.match(side07.outcomes.s7_after_money.text, /72억 8천만 원/);
});

test("번외 7 plays to each of its three endings, on every route through its branches, without touching the engine", () => {
  const pack = sideRun.prepareSidePack(side07);
  const endings = new Set();
  const routes = new Set();
  // The shortest asks seven decisions (it skips Hong Kong, the night call and
  // the statement), the longest ten.
  const walk = (state, path) => {
    if (state.outcomeChoiceId) {
      endings.add(state.outcomeChoiceId);
      routes.add(path.join(">"));
      assert.ok(state.log.length >= 7 && state.log.length <= 10, `${path.join(">")}: ${state.log.length} decisions`);
      for (const value of Object.values(state.resources)) assert.ok(Number.isFinite(value));
      return;
    }
    const scene = pack.nodes[state.nodeId];
    for (const choice of scene.choices) walk(sideRun.advanceSideRun(pack, state, { choice, window: CASHED }), [...path, state.nodeId]);
  };
  walk(sideRun.createSideRun(pack, { runId: "side07-walk" }), []);
  assert.deepEqual([...endings].sort(), ["s7_after_cause", "s7_after_line", "s7_after_money"]);
  const visited = new Set([...routes].flatMap((route) => route.split(">")));
  assert.deepEqual([...visited].sort(), Object.keys(side07.nodes).sort());
  assert.ok(playThrough(pack, { pick: 2, window: (index) => (index % 2 ? BUST : CASHED) }).outcomeChoiceId);
  assert.equal(ENGINE_CONSTANTS(), seasonNumbersBefore.engine, "the engine's constants moved");
});

test("번외 8 is a sound side pack: 8 to 12 scenes, no season scene, every speaker profiled and painted", async () => {
  assert.deepEqual(checkSidePack(side08, { seasonNodeIds: Object.keys(nodes) }), []);
  const sceneIds = Object.keys(side08.nodes);
  assert.ok(sceneIds.length >= 8 && sceneIds.length <= 12, `${sceneIds.length} scenes`);
  assert.deepEqual(Object.keys(side08.outcomes).sort(), side08.nodes.s8_aftershock.choices.map(({ id }) => id).sort());
  const { getCharacterProfile } = await import("../../src/gameDialogue.js");
  const { getSpeakerPortrait } = await import("../../src/speakerPortraits.js");
  for (const [nodeId, scene] of Object.entries(side08.nodes)) {
    assert.ok(getCharacterProfile(scene.speaker, null), `${nodeId}: ${scene.speaker} has no profile`);
    assert.ok(getSpeakerPortrait(scene.speaker), `${nodeId}: ${scene.speaker} has no portrait (never a silhouette)`);
  }
  // No scene id or card id of an earlier side case is reused.
  const earlier = new Set([side01, side02, side03, side04, side05, side06, side07].flatMap((pack) => [...Object.keys(pack.nodes), ...Object.values(pack.nodes).flatMap((scene) => scene.choices.map(({ id }) => id))]));
  for (const id of [...sceneIds, ...Object.values(side08.nodes).flatMap((scene) => scene.choices.map((choice) => choice.id))]) assert.equal(earlier.has(id), false, id);
});

test("번외 8's copy keeps the season's lengths: labels 30, scenes 420, a cognition on every card", () => {
  for (const [nodeId, scene] of Object.entries(side08.nodes)) {
    assert.ok([...scene.text].length <= 420, `${nodeId}: ${[...scene.text].length} characters`);
    assert.ok(Array.isArray(scene.memo) && scene.memo.length > 0, `${nodeId}: no memo`);
    assert.ok(scene.place && scene.clock, `${nodeId}: no place or clock`);
    for (const choice of scene.choices) {
      assert.ok([...choice.label].length <= 30, `${choice.id}: ${[...choice.label].length} characters`);
      assert.ok(Object.keys(choice.cognition ?? {}).length > 0, `${choice.id}: no cognition`);
    }
  }
  for (const [id, { text }] of Object.entries(side08.outcomes)) assert.ok([...text].length <= 420, `${id}: ${[...text].length} characters`);
});

test("번외 8 sits between 사건 34 and 35, writes its money in 원, and its sums hold", () => {
  // 사건 34 closes 7월 3일 and 사건 35's rain falls 7월 14일 (docs/canon.md):
  // 2026-07-10 is a Friday, the flight the Saturday, the review the Monday.
  assert.equal(new Date(Date.UTC(2026, 6, 10)).getUTCDay(), 5);
  assert.equal(new Date(Date.UTC(2026, 6, 13)).getUTCDay(), 1);
  assert.match(side08.nodes.s8_start.clock, /^7월 10일 \(금\)/);
  assert.match(side08.nodes.s8_saturday.clock, /^7월 11일 \(토\)/);
  assert.match(side08.nodes.s8_monday.clock, /^7월 13일 \(월\)/);
  const copy = JSON.stringify(side08);
  // The flood, the leak and the trial belong to 사건 35, 37 and 38-44; the board's money sign is not the story's.
  for (const later of ["폭우", "침수", "유출", "선고", "윤상혁", "$"]) assert.equal(copy.includes(later), false, later);
  // Six months of lease paid (1월~6월) inside seven months of pension unpaid (12월~6월).
  assert.match(side08.nodes.s8_ledger.text, /1월부터 6월까지 매달 5일, 2,100만 원/);
  // The shop's last money covers what its 23 are owed: 4,200만 > 3,640만.
  assert.ok(4200 > 3640);
  for (const outcome of Object.values(side08.outcomes)) assert.match(outcome.text, /3,640만 원/);
  // 비노드 타파 answers in Korean, said once in the narration (docs/canon.md, the people from abroad).
  assert.equal(copy.split("한국어로 답합니다").length - 1, 1);
});

test("번외 8 plays to each of its three endings, on every route through its branches, without touching the engine", () => {
  const pack = sideRun.prepareSidePack(side08);
  const endings = new Set();
  const routes = new Set();
  // The shortest asks seven decisions (it skips the office, the rule and the airport), the longest ten.
  const walk = (state, path) => {
    if (state.outcomeChoiceId) {
      endings.add(state.outcomeChoiceId);
      routes.add(path.join(">"));
      assert.ok(state.log.length >= 7 && state.log.length <= 10, `${path.join(">")}: ${state.log.length} decisions`);
      for (const value of Object.values(state.resources)) assert.ok(Number.isFinite(value));
      return;
    }
    const scene = pack.nodes[state.nodeId];
    for (const choice of scene.choices) walk(sideRun.advanceSideRun(pack, state, { choice, window: CASHED }), [...path, state.nodeId]);
  };
  walk(sideRun.createSideRun(pack, { runId: "side08-walk" }), []);
  assert.deepEqual([...endings].sort(), ["s8_after_cause", "s8_after_hold", "s8_after_none"]);
  const visited = new Set([...routes].flatMap((route) => route.split(">")));
  assert.deepEqual([...visited].sort(), Object.keys(side08.nodes).sort());
  assert.ok(playThrough(pack, { pick: 2, window: (index) => (index % 2 ? BUST : CASHED) }).outcomeChoiceId);
  assert.equal(ENGINE_CONSTANTS(), seasonNumbersBefore.engine, "the engine's constants moved");
});

test("번외 9 is a sound side pack: 8 to 12 scenes, no season scene, every speaker profiled and painted", async () => {
  assert.deepEqual(checkSidePack(side09, { seasonNodeIds: Object.keys(nodes) }), []);
  const sceneIds = Object.keys(side09.nodes);
  assert.ok(sceneIds.length >= 8 && sceneIds.length <= 12, `${sceneIds.length} scenes`);
  assert.deepEqual(Object.keys(side09.outcomes).sort(), side09.nodes.s9_aftershock.choices.map(({ id }) => id).sort());
  const { getCharacterProfile } = await import("../../src/gameDialogue.js");
  const { getSpeakerPortrait } = await import("../../src/speakerPortraits.js");
  for (const [nodeId, scene] of Object.entries(side09.nodes)) {
    assert.ok(getCharacterProfile(scene.speaker, null), `${nodeId}: ${scene.speaker} has no profile`);
    assert.ok(getSpeakerPortrait(scene.speaker), `${nodeId}: ${scene.speaker} has no portrait (never a silhouette)`);
  }
  // No scene id or card id of an earlier side case is reused.
  const earlier = new Set([side01, side02, side03, side04, side05, side06, side07, side08].flatMap((pack) => [...Object.keys(pack.nodes), ...Object.values(pack.nodes).flatMap((scene) => scene.choices.map(({ id }) => id))]));
  for (const id of [...sceneIds, ...Object.values(side09.nodes).flatMap((scene) => scene.choices.map((choice) => choice.id))]) assert.equal(earlier.has(id), false, id);
});

test("번외 9's copy keeps the season's lengths: labels 30, scenes 420, a cognition on every card", () => {
  for (const [nodeId, scene] of Object.entries(side09.nodes)) {
    assert.ok([...scene.text].length <= 420, `${nodeId}: ${[...scene.text].length} characters`);
    assert.ok(Array.isArray(scene.memo) && scene.memo.length > 0, `${nodeId}: no memo`);
    assert.ok(scene.place && scene.clock, `${nodeId}: no place or clock`);
    for (const choice of scene.choices) {
      assert.ok([...choice.label].length <= 30, `${choice.id}: ${[...choice.label].length} characters`);
      assert.ok(Object.keys(choice.cognition ?? {}).length > 0, `${choice.id}: no cognition`);
    }
  }
  for (const [id, { text }] of Object.entries(side09.outcomes)) assert.ok([...text].length <= 420, `${id}: ${[...text].length} characters`);
});

test("번외 9 sits between 사건 40's opening and its third week, writes its money in 원, and its days and sums hold", () => {
  // 사건 40 opens the Saturday after the broadcast (8월 8일) and picks up in the
  // third week (8월 17일); 사건 41's hearing is that week's Friday after (docs/canon.md).
  assert.equal(new Date(Date.UTC(2026, 7, 13)).getUTCDay(), 4);
  assert.equal(new Date(Date.UTC(2026, 7, 14)).getUTCDay(), 5);
  assert.equal(new Date(Date.UTC(2026, 7, 18)).getUTCDay(), 2);
  assert.equal(new Date(Date.UTC(2026, 4, 14)).getUTCDay(), 4);
  assert.match(side09.nodes.s9_start.clock, /^8월 13일 \(목\)/);
  assert.match(side09.nodes.s9_name.clock, /^8월 14일 \(금\)/);
  // The death on 5월 14일 is 92 days before 8월 14일, the last day of its three months.
  assert.equal((Date.UTC(2026, 7, 14) - Date.UTC(2026, 4, 14)) / 86_400_000, 92);
  const copy = JSON.stringify(side09);
  // 사건 40's score and 사건 41's hearing are theirs; the board's money sign is not the story's.
  for (const later of ["핏스코어", "청문회", "윤상혁", "선고", "다큐", "$"]) assert.equal(copy.includes(later), false, later);
  // The debt and the estate, and the shares if the months pass (3/5 and 2/5).
  assert.equal(3960 + 2410, 6370);
  assert.equal(1800 + 410, 2210);
  assert.equal((6370 * 3) / 5, 3822);
  assert.equal((6370 * 2) / 5, 2548);
  assert.match(side09.nodes.s9_list.text, /3,960만 원, 운영자금 대출 2,410만 원, 합쳐 6,370만 원/);
  assert.match(side09.nodes.s9_home.text, /아내 3,822만 원, 딸 2,548만 원/);
  // 87 letters, one house files, 86 left; her filing stands in every ending.
  for (const outcome of Object.values(side09.outcomes)) {
    assert.match(outcome.text, /86통/);
    assert.match(outcome.text, /8월 14일 16시 52분/);
  }
  // 아이굴 세리코바 answers in Korean, said once in the narration (docs/canon.md, the people from abroad).
  assert.equal(copy.split("한국어로 답합니다").length - 1, 1);
});

test("번외 9 plays to each of its three endings, on every route through its branches, without touching the engine", () => {
  const pack = sideRun.prepareSidePack(side09);
  const endings = new Set();
  const routes = new Set();
  // The shortest asks seven decisions (it skips the rule, the living room and the statement), the longest ten.
  const walk = (state, path) => {
    if (state.outcomeChoiceId) {
      endings.add(state.outcomeChoiceId);
      routes.add(path.join(">"));
      assert.ok(state.log.length >= 7 && state.log.length <= 10, `${path.join(">")}: ${state.log.length} decisions`);
      for (const value of Object.values(state.resources)) assert.ok(Number.isFinite(value));
      return;
    }
    const scene = pack.nodes[state.nodeId];
    for (const choice of scene.choices) walk(sideRun.advanceSideRun(pack, state, { choice, window: CASHED }), [...path, state.nodeId]);
  };
  walk(sideRun.createSideRun(pack, { runId: "side09-walk" }), []);
  assert.deepEqual([...endings].sort(), ["s9_after_cause", "s9_after_none", "s9_after_notice"]);
  const visited = new Set([...routes].flatMap((route) => route.split(">")));
  assert.deepEqual([...visited].sort(), Object.keys(side09.nodes).sort());
  assert.ok(playThrough(pack, { pick: 2, window: (index) => (index % 2 ? BUST : CASHED) }).outcomeChoiceId);
  assert.equal(ENGINE_CONSTANTS(), seasonNumbersBefore.engine, "the engine's constants moved");
});

// 번외 10 after 사건 05, 번외 11 after 사건 42 (written for a December Season, opened 11-25).
for (const [pack, label, aftershock, endingIds] of [
  [side10, "번외 10", "s10_aftershock", ["s10_after_column", "s10_after_names", "s10_after_none"]],
  [side11, "번외 11", "s11_aftershock", ["s11_after_nobody", "s11_after_none", "s11_after_record"]],
]) {
  test(`${label} is a sound side pack: 8 to 12 scenes, no season scene, every speaker profiled and painted, no id reused`, async () => {
    assert.deepEqual(checkSidePack(pack, { seasonNodeIds: Object.keys(nodes) }), []);
    const sceneIds = Object.keys(pack.nodes);
    assert.ok(sceneIds.length >= 8 && sceneIds.length <= 12, `${sceneIds.length} scenes`);
    assert.deepEqual(Object.keys(pack.outcomes).sort(), pack.nodes[aftershock].choices.map(({ id }) => id).sort());
    const { getCharacterProfile } = await import("../../src/gameDialogue.js");
    const { getSpeakerPortrait } = await import("../../src/speakerPortraits.js");
    for (const [nodeId, scene] of Object.entries(pack.nodes)) {
      assert.ok(getCharacterProfile(scene.speaker, null), `${nodeId}: ${scene.speaker} has no profile`);
      assert.ok(getSpeakerPortrait(scene.speaker), `${nodeId}: ${scene.speaker} has no portrait (never a silhouette)`);
    }
    const others = new Set([side01, side02, side03, side04, side05, side06, side07, side08, side09, side10, side11].filter((other) => other !== pack).flatMap((other) => [...Object.keys(other.nodes), ...Object.values(other.nodes).flatMap((scene) => scene.choices.map(({ id }) => id))]));
    for (const id of [...sceneIds, ...Object.values(pack.nodes).flatMap((scene) => scene.choices.map((choice) => choice.id))]) assert.equal(others.has(id), false, id);
  });

  test(`${label}'s copy keeps the season's lengths and opens as soon as it ships, in story order`, () => {
    for (const [nodeId, scene] of Object.entries(pack.nodes)) {
      assert.ok([...scene.text].length <= 420, `${nodeId}: ${[...scene.text].length} characters`);
      assert.ok(Array.isArray(scene.memo) && scene.memo.length > 0, `${nodeId}: no memo`);
      assert.ok(scene.place && scene.clock, `${nodeId}: no place or clock`);
      for (const choice of scene.choices) {
        assert.ok([...choice.label].length <= 30, `${choice.id}: ${[...choice.label].length} characters`);
        assert.ok(Object.keys(choice.cognition ?? {}).length > 0, `${choice.id}: no cognition`);
      }
    }
    for (const [id, { text }] of Object.entries(pack.outcomes)) assert.ok([...text].length <= 420, `${id}: ${[...text].length} characters`);
    const entry = SIDE_CASES.find(({ id }) => id === pack.id);
    assert.equal("opensAt" in entry, false, "a side case opens in the release that carries it (2026-11-25)");
    assert.equal(JSON.stringify(pack).includes("$"), false, "the board's money sign is not the story's");
  });

  test(`${label} plays to each of its three endings on every route, without touching the engine`, () => {
    const prepared = sideRun.prepareSidePack(pack);
    const endings = new Set();
    const routes = new Set();
    const walk = (state, path) => {
      if (state.outcomeChoiceId) {
        endings.add(state.outcomeChoiceId);
        routes.add(path.join(">"));
        assert.equal(state.log.length, Object.keys(pack.nodes).length, `${path.join(">")}: ${state.log.length} decisions`);
        for (const value of Object.values(state.resources)) assert.ok(Number.isFinite(value));
        return;
      }
      for (const choice of prepared.nodes[state.nodeId].choices) walk(sideRun.advanceSideRun(prepared, state, { choice, window: CASHED }), [...path, state.nodeId]);
    };
    walk(sideRun.createSideRun(prepared, { runId: `${pack.id}-walk` }), []);
    assert.deepEqual([...endings].sort(), endingIds);
    assert.deepEqual([...new Set([...routes].flatMap((route) => route.split(">")))].sort(), Object.keys(pack.nodes).sort());
    assert.ok(playThrough(prepared, { pick: 2, window: (index) => (index % 2 ? BUST : CASHED) }).outcomeChoiceId);
    assert.equal(ENGINE_CONSTANTS(), seasonNumbersBefore.engine, "the engine's constants moved");
  });
}

test("번외 10 is the Saturday two days after 사건 05's cause meeting, and says nothing of 사건 06", () => {
  assert.equal(new Date(Date.UTC(2025, 8, 13)).getUTCDay(), 6);
  assert.equal(new Date(Date.UTC(2025, 8, 15)).getUTCDay(), 1);
  assert.match(side10.nodes.s10_start.clock, /^9월 13일 \(토\)/);
  assert.match(side10.nodes.s10_weights.clock, /^9월 14일 \(일\)/);
  const copy = JSON.stringify(side10);
  for (const later of ["사직서", "위원회", "발령", "윤상혁", "브릿지"]) assert.equal(copy.includes(later), false, later);
  // The 312 are 사건 05's: homes that got no care visit the day before.
  assert.match(side10.nodes.s10_start.text, /빨간 점 312개/);
  assert.match(side10.nodes.s10_depot.text, /312 가운데 지운 줄이 271, 남은 줄이 41/);
  assert.equal(271 + 41, 312);
});

test("번외 11 is the Saturday after 사건 42's fireworks, two days before 사건 43's board, and knows nothing of its vote", () => {
  assert.equal(new Date(Date.UTC(2026, 8, 5)).getUTCDay(), 6);
  assert.equal(new Date(Date.UTC(2026, 8, 7)).getUTCDay(), 1);
  assert.match(side11.nodes.s11_start.clock, /^8월 29일 \(토\)/);
  const copy = JSON.stringify(side11);
  for (const later of ["해임", "5 대 3", "선고", "임경수", "조기 회수", "빈소"]) assert.equal(copy.includes(later), false, later);
});

test("7: the placeholder is a sound side pack, and the check finds what a broken one gets wrong", () => {
  assert.deepEqual(checkSidePack(side00, { seasonNodeIds: Object.keys(nodes) }), []);
  const broken = structuredClone(side00);
  broken.id = "case50";
  assert.match(checkSidePack(broken)[0], /never caseNN/);
  const noEnding = structuredClone(side00);
  delete noEnding.outcomes.s0_after_leave;
  assert.ok(checkSidePack(noEnding).some((problem) => /no ending/.test(problem)));
  const stray = structuredClone(side00);
  stray.nodes.s0_lost = { ...stray.nodes.s0_desk };
  assert.ok(checkSidePack(stray).some((problem) => /s0_lost: no card leads here/.test(problem)));
  const real = { ...structuredClone(side00), fixture: false };
  assert.ok(checkSidePack(real).some((problem) => /8 to 12/.test(problem)), "a real side case has 8 to 12 scenes");
  const clash = structuredClone(side00);
  assert.ok(checkSidePack(clash, { seasonNodeIds: ["s0_desk"] }).some((problem) => /season already has/.test(problem)));
});

test("8: a side run opens on its own resources and the standing table, with no week's rule", () => {
  const pack = sideRun.prepareSidePack(side00);
  const state = sideRun.createSideRun(pack, { runId: "r" });
  assert.deepEqual(state.resources, side00.startState.resources);
  assert.equal(state.run.weekRule, null);
  assert.equal(state.run.windowIndex, 0);
  assert.deepEqual(state.run.relics, []);
  assert.equal(pack.nodes.s0_start.caseId, "side00");
  assert.match(sideRun.sideWindowSeed(state), /^side:r:0:s0_start$/);
  const closed = playThrough(pack, { window: (index) => (index % 2 ? BUST : CASHED) });
  assert.equal(closed.outcomeChoiceId, "s0_after_warm");
  assert.equal(closed.log.length, 3);
  assert.equal(closed.log[1].busted, true);
  assert.equal(ENGINE_CONSTANTS(), seasonNumbersBefore.engine, "the engine's constants moved");
});

test("a card the scene does not deal, or one after the close, changes nothing", () => {
  const pack = sideRun.prepareSidePack(side00);
  const state = sideRun.createSideRun(pack, { runId: "r" });
  assert.equal(sideRun.advanceSideRun(pack, state, { choice: { id: "s0_desk_note" }, window: CASHED }), state);
  const closed = playThrough(pack);
  assert.equal(sideRun.advanceSideRun(pack, closed, { choice: pack.nodes[closed.nodeId].choices[1], window: CASHED }), closed);
});

test("4: a whole side run leaves every season key as it was, to the byte, but the season save's vault, and writes only its own besides", () => {
  // The season as the report of 사건 12 leaves it: case12 closed, its open snapshot the run's.
  const seasonRun = engine.serializeRunState({ vault: 50_000, handVault: 20_000, windowIndex: 30, seasonGained: 60_000, seasonLost: 10_000, open: { caseId: "case12" } });
  const seasonSave = { currentCase: "case12", nodeId: "c12_market", started: false, caseResults: { final: { endingVariant: "open-question" } }, dynamics: seasonRun };
  // A plain map behind the storage the app reads, so every write can be listed.
  const values = new Map([
    [STORAGE_KEY, JSON.stringify(seasonSave)],
    [NEW_GAME_PLUS_KEY, "true"],
    [NEW_GAME_PLUS_MEMORY_KEY, JSON.stringify({ final: { endingVariant: "open-question" } })],
    [SEASON_RECORD_KEY, JSON.stringify({ seasons: 1, endingsSeen: ["open-question"] })],
    [PAST_PICKS_KEY, JSON.stringify({ runId: "season-1" })],
    [SEEN_SCENES_KEY, JSON.stringify({ runId: "season-1" })],
    [SETTLED_WINDOWS_STORAGE_KEY, JSON.stringify(["season-1:0:p1_start"])],
    [LOCAL_RANKING_STORAGE_KEY, JSON.stringify([{ run_id: "season-1", case_id: "final", summary: { score: 1 } }])],
  ]);
  const before = new Map(values);
  const written = [];
  const previous = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (name) => values.get(name) ?? null,
    setItem: (name, value) => {
      written.push(name);
      values.set(name, String(value));
    },
    removeItem: (name) => {
      written.push(name);
      values.delete(name);
    },
  };
  // The runtime's `sideBank`: the season's run, and an apply that writes it into the save as applyRun does.
  const bank = {
    run: seasonRun,
    apply: ({ gauntletRun }) => values.set(STORAGE_KEY, JSON.stringify({ ...JSON.parse(values.get(STORAGE_KEY)), dynamics: gauntletRun })),
    locked: false,
  };
  try {
    const pack = sideRun.prepareSidePack(side00);
    const closed = playThrough(pack, { pick: 1, save: true, vault: seasonRun.vault });
    assert.deepEqual([...new Set(written)], [SIDE_CASES_KEY], "the run under way writes only its own key");
    const carried = sideRun.carryToSeason(bank, closed, "case12");
    assert.equal(sideRun.closeSideCase(closed, { now: new Date("2026-12-05T10:00:00.000Z") }), true);
    for (const [name, value] of before) if (name !== STORAGE_KEY) assert.equal(values.get(name), value, `${name} changed`);
    // The season save: its vault moved by what the story won, the record of it carried, nothing else.
    const amount = closed.run.runPot + closed.run.vault - seasonRun.vault;
    assert.ok(amount > 0, "the story won something");
    assert.deepEqual(carried, { caseId: "side00", after: "case12", amount });
    const { dynamics: after, ...restAfter } = JSON.parse(values.get(STORAGE_KEY));
    const { dynamics: _before, ...restBefore } = seasonSave;
    assert.deepEqual(restAfter, restBefore);
    assert.deepEqual(after, {
      ...seasonRun,
      vault: 50_000 + amount,
      seasonGained: 60_000 + amount,
      lastChange: amount,
      side: carried,
    });
    assert.deepEqual(sideCases.readSideRecord(), {
      side00: { closedAt: "2026-12-05T10:00:00.000Z", outcomeChoiceId: "s0_after_record", inProgress: null },
    });
    // What the report reads back: a closed story is passed over.
    assert.equal(sideCases.storyLinkAfter("case01", { cases: [{ id: "side00", label: "사건 00-1", title: side00.title, unlockAfter: "case01" }] }), null);
  } finally {
    globalThis.localStorage = previous;
  }
});

test("12-03: a story opens on the season's vault, and a resumed run keeps the vault it opened on", () => {
  globalThis.localStorage = createStorage();
  const pack = sideRun.prepareSidePack(side00);
  const opened = sideRun.createSideRun(pack, { runId: "bank", vault: 42_345.4 });
  assert.equal(opened.startVault, 42_345);
  assert.equal(opened.run.vault, 42_345, "the KD은행 계좌 reads the season's money, not $0");
  assert.equal(opened.run.runPot, 0);
  assert.equal(sideRun.createSideRun(pack, { vault: -5 }).run.vault, 0);
  assert.equal(sideRun.createSideRun(pack).startVault, 0, "with no season handed in, $0 as before");
  const stepped = sideRun.advanceSideRun(pack, opened, { choice: pack.nodes.s0_start.choices[2], window: CASHED });
  sideRun.saveSideProgress(stepped);
  const resumed = sideRun.resumeSideRun(pack, sideCases.readSideRecord().side00.inProgress);
  assert.equal(resumed.startVault, 42_345);
  assert.equal(resumed.run.vault, stepped.run.vault);
  // A run kept before 12-03 holds no start: it opened on $0.
  const { startVault: _start, ...older } = sideCases.readSideRecord().side00.inProgress;
  assert.equal(sideRun.resumeSideRun(pack, older).startVault, 0);
});

test("12-03: the close moves the net into the season vault once; a loss as well; a run left mid-way moves nothing", () => {
  const pack = sideRun.prepareSidePack(side00);
  const seasonRun = engine.serializeRunState({ vault: 30_000, handVault: 30_000, open: { caseId: "case12" } });
  const applied = [];
  const bankOn = (run) => ({ run, apply: (patch) => applied.push(patch), locked: false });
  // Mid-way: no carry, nothing applied.
  const midway = sideRun.advanceSideRun(pack, sideRun.createSideRun(pack, { vault: 30_000 }), { choice: pack.nodes.s0_start.choices[0], window: CASHED });
  assert.equal(midway.outcomeChoiceId, null);
  assert.equal(sideRun.sideCarryOf(midway, "case12"), null);
  assert.equal(sideRun.carryToSeason(bankOn(seasonRun), midway, "case12"), null);
  assert.deepEqual(applied, []);
  // Closed: the purse less the start, once.
  const won = playThrough(pack, { vault: 30_000 });
  const net = won.run.runPot + won.run.vault - 30_000;
  assert.deepEqual(sideRun.sideCarryOf(won, "case12"), { caseId: "side00", after: "case12", amount: net });
  assert.equal(sideRun.sideCarryOf(won, null), null);
  const first = sideRun.carryToSeason(bankOn(seasonRun), won, "case12");
  assert.equal(first.amount, net);
  assert.equal(applied.length, 1);
  const carriedRun = applied[0].gauntletRun;
  assert.equal(carriedRun.vault, 30_000 + net);
  // The same close handed again (a reload before the mark was written, a second press): the season run already holds it.
  assert.equal(sideRun.carryToSeason(bankOn(carriedRun), won, "case12"), null);
  assert.equal(applied.length, 1, "applied twice");
  // A save that is another tab's, or no bank at all (the shell, the debug address): nothing.
  assert.equal(sideRun.carryToSeason({ ...bankOn(seasonRun), locked: true }, won, "case12"), null);
  assert.equal(sideRun.carryToSeason(null, won, "case12"), null);
  // A story that only lost: every window a bust takes what the case pot held; the vault it opened on is the floor of the purse.
  const lost = playThrough(pack, { vault: 30_000, window: () => BUST });
  const lostNet = sideRun.sideCarryOf(lost, "case12").amount;
  assert.ok(lostNet <= 0, `a story of busts won ${lostNet}`);
  assert.ok(lostNet >= -30_000);
});

test("a run put down resumes where it was; one the pack cannot place starts over", () => {
  globalThis.localStorage = createStorage();
  const pack = sideRun.prepareSidePack(side00);
  let state = sideRun.createSideRun(pack, { runId: "kept" });
  state = sideRun.advanceSideRun(pack, state, { choice: pack.nodes.s0_start.choices[2], window: CASHED });
  sideRun.saveSideProgress(state);
  const kept = sideCases.readSideRecord().side00.inProgress;
  const resumed = sideRun.resumeSideRun(pack, kept);
  assert.equal(resumed.nodeId, "s0_desk");
  assert.equal(resumed.runId, "kept");
  assert.deepEqual(resumed.resources, state.resources);
  assert.equal(resumed.run.windowIndex, state.run.windowIndex);
  assert.equal(sideRun.resumeSideRun(pack, { ...kept, nodeId: "c12_market" }), null);
  sideRun.dropSideProgress("side00");
  assert.equal(sideCases.readSideRecord().side00.inProgress, null);
  // Not a side id: nothing is written.
  assert.equal(sideRun.saveSideProgress({ ...state, caseId: "case01" }), false);
  assert.deepEqual(Object.keys(sideCases.readSideRecord()), ["side00"]);
});

test("the record reads side ids only, each with its three fields", () => {
  assert.deepEqual(sideCases.normalizeSideRecord(null), {});
  assert.deepEqual(sideCases.normalizeSideRecord([1]), {});
  assert.deepEqual(
    sideCases.normalizeSideRecord({ case01: { closedAt: "x" }, side01: { closedAt: "", outcomeChoiceId: 3, inProgress: [] }, side02: "no" }),
    { side01: { closedAt: null, outcomeChoiceId: null, inProgress: null } },
  );
});

test("5: the telemetry pass drops a side case row unsent and keeps the season's", async () => {
  const { isSideCaseRow, sendTelemetryBatch } = await import("../../src/state/telemetryBatch.js");
  const sideRow = { id: "case-side", type: "case", payload: { case_id: "side01", run_id: "r" } };
  const caseRow = { id: "case-12", type: "case", payload: { case_id: "case12", run_id: "r" } };
  assert.equal(isSideCaseRow(sideRow), true);
  assert.equal(isSideCaseRow(caseRow), false);
  const sent = [];
  const result = await sendTelemetryBatch([sideRow, caseRow], { send: async (item) => sent.push(item.payload.case_id) });
  assert.deepEqual(sent, ["case12"]);
  assert.deepEqual(result.kept, []);
});

test("the local ranking takes no side case row, and reads none back", () => {
  const rows = [{ run_id: "a", case_id: "case01", summary: {} }];
  assert.equal(appendLocalRankingRowToRows(rows, { run_id: "a", case_id: "side01", summary: {} }), rows);
  assert.deepEqual(parseLocalRankingRows(JSON.stringify([...rows, { run_id: "a", case_id: "side01", summary: {} }])), rows);
});

test("the settled-window log takes no side window", () => {
  globalThis.localStorage = createStorage();
  assert.equal(config.recordSettledWindowSeed("side:r:0:s0_start"), false);
  assert.deepEqual(config.readSettledWindowSeeds(), []);
  assert.equal(config.recordSettledWindowSeed("run:0:p1_start"), true);
});

test("the online save carries the side cases' completion marks beside the run, and no run in progress", async () => {
  const inProgress = { nodeId: "s1_shop", resources: {}, log: [], run: {}, runId: "side-x" };
  globalThis.localStorage = createStorage({
    [SIDE_CASES_KEY]: JSON.stringify({
      side01: { closedAt: "2026-12-01T00:00:00.000Z", outcomeChoiceId: "s1_after_hers", inProgress },
      side02: { closedAt: null, outcomeChoiceId: null, inProgress },
    }),
  });
  const cloud = await import("../../src/cloudSave.js");
  const records = cloud.readDeviceRecords();
  assert.deepEqual(records.sideCases, { side01: { closedAt: "2026-12-01T00:00:00.000Z", outcomeChoiceId: "s1_after_hers" } });
  const payload = cloud.createCloudSavePayload({ currentCase: "case01", log: [] }, records);
  assert.equal(JSON.stringify(payload).includes("s1_shop"), false, "a run in progress stays on its device");
  // The run is the season's: the side mark rides only in deviceRecords.
  const { deviceRecords, ...run } = payload;
  assert.equal(JSON.stringify(run).includes("side"), false);
  assert.deepEqual(Object.keys(deviceRecords), ["sideCases"]);
  // Nothing closed yet: nothing goes up.
  globalThis.localStorage = createStorage({ [SIDE_CASES_KEY]: JSON.stringify({ side01: { closedAt: null, outcomeChoiceId: null, inProgress } }) });
  assert.equal("sideCases" in cloud.readDeviceRecords(), false);
});

test("closing a side case tells the online save a record changed; a decision saved mid-run does not", async () => {
  globalThis.localStorage = createStorage();
  const fired = [];
  const previous = globalThis.dispatchEvent;
  globalThis.dispatchEvent = (event) => fired.push([event.type, event.detail]);
  try {
    const pack = sideRun.prepareSidePack(side00);
    const closed = playThrough(pack, { pick: 0, save: true });
    assert.deepEqual(fired, [], "a decision saved mid-run is not an upload");
    assert.equal(sideRun.closeSideCase(closed), true);
    assert.deepEqual(fired, [[config.DEVICE_RECORD_WRITTEN_EVENT, { key: SIDE_CASES_KEY }]]);
  } finally {
    globalThis.dispatchEvent = previous;
  }
});

test("marks merge: a case closed on either device stays closed, the later close keeps its ending, and this device's run stays", () => {
  const run = { nodeId: "s1_shop", resources: {}, log: [], run: {}, runId: "here" };
  const local = {
    side01: { closedAt: "2026-12-01T00:00:00.000Z", outcomeChoiceId: "s1_after_blank", inProgress: run },
    side02: { closedAt: null, outcomeChoiceId: null, inProgress: run },
  };
  const remote = {
    side01: { closedAt: "2026-12-03T00:00:00.000Z", outcomeChoiceId: "s1_after_hers", inProgress: { nodeId: "s1_letter" } },
    side02: { closedAt: "2026-12-02T00:00:00.000Z", outcomeChoiceId: "s2_after_x" },
    side03: { closedAt: null, outcomeChoiceId: null },
    case12: { closedAt: "2026-12-02T00:00:00.000Z" },
  };
  assert.deepEqual(sideMarks.mergeSideMarks(local, remote), {
    side01: { closedAt: "2026-12-03T00:00:00.000Z", outcomeChoiceId: "s1_after_hers", inProgress: run },
    side02: { closedAt: "2026-12-02T00:00:00.000Z", outcomeChoiceId: "s2_after_x", inProgress: run },
  });
  // An older close from the copy does not replace this device's later one; a tie is the copy's.
  const older = { side01: { closedAt: "2026-11-30T00:00:00.000Z", outcomeChoiceId: "s1_after_order" } };
  assert.equal(sideMarks.mergeSideMarks(local, older).side01.outcomeChoiceId, "s1_after_blank");
  const tie = { side01: { closedAt: "2026-12-01T00:00:00.000Z", outcomeChoiceId: "s1_after_order" } };
  assert.equal(sideMarks.mergeSideMarks(local, tie).side01.outcomeChoiceId, "s1_after_order");
  assert.deepEqual(sideMarks.mergeSideMarks(null, "not a record"), {});
  assert.equal(sideMarks.sideCaseMarks(null), null);
});

test("the season case's reading tally is put back after a side case is read", async () => {
  const { keepReadingTally, noteBriefing, takeReadingTally } = await import("../../src/state/readingTally.js");
  globalThis.sessionStorage = createStorage();
  noteBriefing({ caseId: "case12", seconds: 20 });
  const restore = keepReadingTally();
  noteBriefing({ caseId: "side00", seconds: 5 });
  noteBriefing({ caseId: "side00", seconds: 6 });
  restore();
  assert.equal(takeReadingTally().readBriefings, 1);
  // A tally kept while there was none is put back as none.
  const restoreNone = keepReadingTally();
  noteBriefing({ caseId: "side00", seconds: 4 });
  restoreNone();
  assert.equal(takeReadingTally().readBriefings, 0);
  // With no storage there is nothing to keep, and putting it back throws nothing.
  const refusing = createStorage();
  refusing.unavailable = true;
  globalThis.sessionStorage = refusing;
  assert.doesNotThrow(() => keepReadingTally()());
  delete globalThis.sessionStorage;
});

test("6: the goals, the titles and the season's length read the same after side cases are loaded and played", () => {
  playThrough(sideRun.prepareSidePack(side00));
  playThrough(sideRun.prepareSidePack(side01));
  playThrough(sideRun.prepareSidePack(side02));
  playThrough(sideRun.prepareSidePack(side03));
  playThrough(sideRun.prepareSidePack(side04));
  assert.deepEqual(getAchievementProgress({}).map(({ id, goal }) => [id, goal]), seasonNumbersBefore.goals);
  assert.deepEqual(seasonNumbersBefore.goals.find(([id]) => id === "full-audit"), ["full-audit", 55]);
  assert.equal(JSON.stringify(ANALYST_TITLE_STEPS), seasonNumbersBefore.titles);
  assert.deepEqual(gameCases.CASE_SEQUENCE, seasonNumbersBefore.sequence);
  assert.equal(seasonRows(), seasonNumbersBefore.rows, "the season's ranking or telemetry row changed");
});

test("the pack check names each thing a side pack can get wrong", () => {
  assert.deepEqual(checkSidePack(null), ["not a pack"]);
  const pack = structuredClone(side00);
  pack.label = "번외";
  pack.title = "";
  pack.startNode = "s0_nowhere";
  delete pack.startState;
  pack.nodes.s0_desk.speaker = "";
  pack.nodes.s0_start.choices = [pack.nodes.s0_start.choices[0]];
  pack.nodes.s0_desk.choices[1] = { ...pack.nodes.s0_desk.choices[0] };
  pack.nodes.s0_desk.choices[2] = { id: "s0_desk_reframe", type: "reframe", next: "s0_missing" };
  pack.nodes.s0_aftershock.choices[0].next = "s0_desk";
  pack.outcomes.s0_elsewhere = { title: "x", text: "y" };
  pack.nodes.c1_borrowed = { ...side00.nodes.s0_desk, choices: [{ id: "x1", effect: {}, next: "s0_aftershock" }, { id: "x2", effect: {}, next: "s0_aftershock" }] };
  const problems = checkSidePack(pack).join("\n");
  for (const expected of [
    /label should be 「사건 NN-1」/,
    /no title/,
    /startNode s0_nowhere is not a scene/,
    /startState\.resources names every resource/,
    /s0_desk: no speaker/,
    /s0_start: fewer than two cards/,
    /card s0_desk_note is written twice/,
    /s0_desk_reframe: a side case has no 판을 다시 짠다 card/,
    /s0_desk_reframe: no effect/,
    /s0_desk_reframe: next s0_missing is not a scene ahead/,
    /s0_after_warm: an aftershock card leads to s0_result/,
    /4 endings, a side case has three/,
    /s0_elsewhere: no aftershock card reaches this ending/,
    /c1_borrowed: a side00 scene starts with s0_/,
    /c1_borrowed: card x1 starts with s0_/,
  ]) assert.match(problems, expected);
});

test("a side run made without a run id gets one of its own, and an unreadable record reads as none", () => {
  const state = sideRun.createSideRun(sideRun.prepareSidePack(side00));
  assert.match(state.runId, /^side-/);
  globalThis.localStorage = createStorage({ [SIDE_CASES_KEY]: "{not json" });
  assert.deepEqual(sideCases.readSideRecord(), {});
  assert.equal(sideRun.closeSideCase(state), false, "an open run is not closed");
});

test("the runtime hands the side screen the side run and the scene readers", async () => {
  const { sideCaseKit } = await import("../../src/state/sideCaseKit.js");
  for (const name of ["prepareSidePack", "createSideRun", "resumeSideRun", "advanceSideRun", "touchSideRun", "sideWindowSeed", "saveSideProgress", "closeSideCase", "carryToSeason", "sideCarryOf", "keepReadingTally"]) {
    assert.equal(typeof sideCaseKit[name], "function", name);
  }
  assert.equal(sideCaseKit.getSpeakerPortrait(side00.nodes.s0_start.speaker), "/portrait-ban-jaeuk.webp");
  assert.equal(typeof sideCaseKit.getSpeakerRole(side00.nodes.s0_start), "string");
});

test("11-25: a side case opens in the release that carries it -- no Season date, no notice line", async () => {
  assert.equal("NEXT_SEASON" in sideCases, false);
  assert.equal("releasedSides" in sideCases, false);
  assert.equal("seasonNoticeAt" in sideCases, false);
  for (const entry of sideCases.SIDE_CASES) assert.equal("opensAt" in entry, false, entry.id);
  const intro = (await import("../../src/copy/intro.js")).default;
  assert.equal("seasonNotice" in intro, false);
  assert.equal(sideCases.storyLinkAfter("case05", { record: {} }).id, "side10");
});
