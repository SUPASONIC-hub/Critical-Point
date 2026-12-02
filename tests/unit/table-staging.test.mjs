import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { authoredNodeOrders, CASE_SEQUENCE, CASE_START_NODES } from "../../src/gameCases.js";
import { caseOpeningRoutes, nodeOrders, nodes } from "../../src/gameData.js";
import { getReadingSeconds, READING_MAX_SECONDS } from "../../src/gauntlet/gauntletEngine.js";
import { getBriefingIntro } from "../../src/gauntlet/tableStaging.js";
import { STAGED, UNLOCK_LADDER } from "../../src/gauntlet/tableUnlocks.js";

/**
 * What the briefing asks of the unlock ladder. The staged table is asked for
 * by passing the flag, as in table-unlocks.test.mjs: whatever the shipped
 * switch says, these hold.
 */

/** The scenes a case can open on: its written first scene, and one for each way the case before it closes. */
const openingsOf = (caseId) => [CASE_START_NODES[caseId], ...Object.values(caseOpeningRoutes[caseId] ?? {})];

test("a case's introduction is on the briefing of the scene it opens on and on no other", () => {
  for (const step of UNLOCK_LADDER) {
    const first = CASE_START_NODES[step.caseId];
    assert.ok(first, `${step.caseId} has a first scene`);
    assert.equal(getBriefingIntro(nodes[first], first, {}, true), step.intro, `${step.caseId} opens with its lines`);
    assert.ok(step.intro.length > 0);
    assert.deepEqual(getBriefingIntro(nodes[first], first, { veteran: true }, true), [], "a NEW GAME+ run is told nothing");
    assert.deepEqual(getBriefingIntro(nodes[first], first, {}, false), [], "nothing while the switch is off");
    const later = (authoredNodeOrders[step.caseId] ?? []).filter((nodeId) => nodeId !== first);
    assert.ok(later.length > 0, `${step.caseId} has later scenes`);
    for (const nodeId of later) {
      assert.deepEqual(getBriefingIntro(nodes[nodeId], nodeId, {}, true), [], `${nodeId} has nothing new to say`);
    }
  }
  // 사건 06 is the first case with nothing to turn on (C-4 and N18: 사건 01 to 05 open one rule each).
  const case06 = CASE_START_NODES.case06;
  assert.deepEqual(getBriefingIntro(nodes[case06], case06, {}, true), [], "사건 06 turns nothing on");
  assert.deepEqual(getBriefingIntro(undefined, undefined, {}, true), [], "a scene with no case has no introduction");
  const second = CASE_START_NODES.prologue02;
  assert.deepEqual(getBriefingIntro(nodes[second], second, {}), STAGED ? [...UNLOCK_LADDER[1].intro] : [], "the shipped switch decides by default");
});

// A played run does not enter 프롤로그 02 on `p2_start`. It enters on the
// opening the close of 프롤로그 01 picked, and every close picks one -- so an
// introduction tied to the written first scene alone was only ever seen by the
// debug jump.
test("a case entered through any of its openings is introduced, whichever way the case before it closed", () => {
  for (const step of UNLOCK_LADDER) {
    const openings = openingsOf(step.caseId);
    for (const nodeId of openings) {
      assert.equal(nodes[nodeId].caseId, step.caseId, `${nodeId} is ${step.caseId}'s`);
      assert.equal(getBriefingIntro(nodes[nodeId], nodeId, {}, true), step.intro, `${nodeId} opens ${step.caseId} with its lines`);
      assert.deepEqual(getBriefingIntro(nodes[nodeId], nodeId, { veteran: true }, true), []);
    }
    for (const nodeId of nodeOrders[step.caseId].filter((id) => !openings.includes(id))) {
      assert.deepEqual(getBriefingIntro(nodes[nodeId], nodeId, {}, true), [], `${nodeId} is not an opening`);
    }
  }
  assert.ok(openingsOf("prologue02").length > 1, "프롤로그 02 has openings beside its written first scene");
  // The mark the introduction reads is the graph's, on every opening and on nothing else.
  for (const caseId of CASE_SEQUENCE) {
    const routed = new Set(Object.values(caseOpeningRoutes[caseId] ?? {}));
    for (const nodeId of nodeOrders[caseId]) {
      assert.equal(nodes[nodeId].kind === "opening", routed.has(nodeId), `${nodeId}: kind "${nodes[nodeId].kind}"`);
    }
  }
});

test("the introduction is read against the briefing's clock, a line counted as a changed rule's sentence is", () => {
  const node = { text: "가".repeat(200) };
  for (const step of UNLOCK_LADDER) {
    const chars = step.intro.join("").replace(/\s+/g, "").length;
    const seconds = getReadingSeconds(node, step.intro.map((text) => ({ text })));
    assert.equal(seconds, Math.min(READING_MAX_SECONDS, Math.round(6 + (200 + chars) / 10)), `${step.caseId}'s lines count`);
    assert.ok(seconds > getReadingSeconds(node));
  }
  // The page that counts them is the page that prints them.
  const briefing = readFileSync("src/gauntlet/SceneBriefing.jsx", "utf8");
  // And the week's rule (이번 주의 규칙), whose panel the page prints too, and the case's opening voice (Q8 (1)).
  // A scene folded on a NEW GAME+ season (E-1) is counted as it is shown, `told`.
  assert.match(briefing, /getReadingSeconds\(\{ \.\.\.told, question \}, \[\.\.\.mutations, \.\.\.intro\.map\(\(text\) => \(\{ text \}\)\), \.\.\.weekRules, \{ text: bridge \}, \{ text: openingLine \}(, \{ text: tiltLine \})?(, \{ text: upkeepLine \}, \{ text: recordLine \})?(, \{ text: sideEchoLine \})?\]\)/);
  assert.match(briefing, /const intro = getBriefingIntro\(node, nodeId, run\);/);
});

test("the introduction is written last, under the story, the file and the week's rule, straight above the cards", () => {
  // The order the panels are written in is the order a phone stacks them and
  // a screen reader reads them. The story comes first (improvement notes D-6,
  // 2026-10-22): the rules are read in front of the button they are about.
  const briefing = readFileSync("src/gauntlet/SceneBriefing.jsx", "utf8");
  const order = ["gx-panel-splash", "gx-panel-speaker", "gx-panel-story", "gx-panel-file", 'data-testid="carried-rules"', 'data-testid="protocol-breach"', "{weekRulePanel}", 'data-testid="unlock-intro"', '<footer className="gx-comic-actions">'].map((mark) => briefing.indexOf(mark));
  // The week's rule is in a chunk of its own (WeekRulePanel.jsx).
  assert.match(readFileSync("src/gauntlet/WeekRulePanel.jsx", "utf8"), /data-testid="week-rule-panel"/);
  assert.ok(order.every((index) => index > 0));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  // Under the grid, as the week's rule is, so it takes none of its rows.
  const grid = briefing.slice(briefing.indexOf('<div className="gx-comic-grid">'), briefing.indexOf("{weekRulePanel}"));
  assert.doesNotMatch(grid, /unlock-intro/);
  const rows = [...briefing.matchAll(/style=\{at\(([^)]*)\)\}/g)].map((match) => match[1]);
  // The carried rules and the breach share the grid's last row: a board with
  // both names a row for each (`at`).
  assert.deepEqual(rows, ["broken ? 3 : 0", "carried.length > 0 ? 4 : 0"], "the carried rules, the breach");
  // The carried rules keep the breach panel's shape and drop its red (`gx-carry`, play.css).
  assert.match(briefing, /className="gx-panel gx-panel-breach gx-carry" data-testid="carried-rules"[^\n]*\s+<p className="gx-breach-kicker">\{briefingCopy\.carried\}<\/p>/);
  // Its words are the briefing's copy (src/copy/briefing.js), read by key.
  assert.match(readFileSync("src/copy/briefing.js", "utf8"), /carried: "이월 · 이번 판에 이어지는 규칙"/);
  // The page is still named by its scene title, not by the panel.
  assert.match(briefing, /aria-labelledby="gx-comic-title"/);
  // The introduction teaches and accuses nobody, so it takes the same calm form.
  assert.match(briefing, /className="gx-panel gx-panel-breach gx-carry" data-testid="unlock-intro"[^\n]*\s+<p className="gx-breach-kicker">\{getUnlockKicker\(node\.caseId\)\}<\/p>/);
});

test("the stage draws under the rules the engine plays under, with no second answer of its own", () => {
  // Until the switch was on, a debug address (`?staged=1`) drew each case
  // under its step while the engine went on playing every rule. The stage now
  // takes its rules from the forecast alone, and nothing reads the address.
  const stage = readFileSync("src/gauntlet/GauntletStage.jsx", "utf8");
  assert.match(stage, /bustKeeps, runTension, rules, logic, clockHeat,\s*\} = useTableForecast\(/);
  assert.doesNotMatch(stage, /tableStaging/);
  assert.doesNotMatch(readFileSync("src/gauntlet/tableStaging.js", "utf8"), /location|URLSearchParams/);
});

test("a case's opening voice is shown on its first page only, and is on the reading clock (Q8 (1))", async () => {
  const { getBriefingOpening } = await import("../../src/gauntlet/tableStaging.js");
  const { caseIntroEchoes } = await import("../../src/caseCopy.js");
  const { CASE_SEQUENCE, CASE_START_NODES } = await import("../../src/gameCases.js");
  const { nodes } = await import("../../src/gameData.js");
  const { readFileSync } = await import("node:fs");
  // Every case's line is in the "화자: 문장" form, so every case's first page shows it, tail and all.
  for (const caseId of CASE_SEQUENCE) {
    const start = CASE_START_NODES[caseId];
    const line = `${caseIntroEchoes[caseId]} 지난 사건: '앞 사건의 결과'`;
    assert.equal(getBriefingOpening(nodes[start], start, line), line, `${caseId} opens on its line`);
  }
  // Not on a later page, and not a debug or replay entry's note.
  const later = Object.entries(nodes).find(([id, node]) => node.caseId === "case12" && id !== CASE_START_NODES.case12 && node.kind !== "opening");
  assert.equal(getBriefingOpening(later[1], later[0], caseIntroEchoes.case12), "");
  assert.equal(getBriefingOpening(nodes.c12_start, "c12_start", "디버그 진입입니다. 이 장면부터 선택 흐름을 재현합니다."), "");
  assert.equal(getBriefingOpening(nodes.c12_start, "c12_start", undefined), "");
  // Drawn after the title, before the timer and the panels, and counted by the clock.
  const briefing = readFileSync("src/gauntlet/SceneBriefing.jsx", "utf8");
  assert.ok(briefing.indexOf('data-testid="briefing-opening"') > briefing.indexOf('id="gx-comic-title"'));
  assert.ok(briefing.indexOf('data-testid="briefing-opening"') < briefing.indexOf('data-testid="reading-timer"'));
  assert.match(briefing, /\.\.\.weekRules, (\{ text: bridge \}, )?\{ text: openingLine \}(, \{ text: tiltLine \})?(, \{ text: upkeepLine \}, \{ text: recordLine \})?(, \{ text: sideEchoLine \})?\]/);
});
