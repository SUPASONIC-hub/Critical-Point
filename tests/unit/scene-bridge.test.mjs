import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { getSceneBridge } from "../../src/viewModels/sceneBridge.js";
import { getCaseOutcome } from "../../src/gameLogic.js";
import { nodes } from "../../src/gameData.js";
import runLines from "../../src/copy/runLines.js";
import { getReadingSeconds } from "../../src/gauntlet/gauntletEngine.js";

// The line over the briefing's first box (improvement notes D-7, 2026-10-22).
test("the bridge is the last decision's echo, or the ending of the case before on a case's first scene", () => {
  assert.equal(getSceneBridge({ log: [{ echo: "한지우가 받아 적습니다." }], currentCase: "case03" }), "지난 장면에서 — 한지우가 받아 적습니다.");
  // A logged decision with no echo (a bust, an old save) leaves no line rather than the case's ending.
  assert.equal(getSceneBridge({ log: [{ echo: null }], caseResults: { case02: { outcomeChoiceId: "x" } }, currentCase: "case03" }), null);
  const outcome = getCaseOutcome({ caseId: "prologue04", choiceId: "p4_after_warn" });
  assert.equal(
    getSceneBridge({ log: [], caseResults: { prologue04: { outcomeChoiceId: "p4_after_warn" } }, currentCase: "prologue05" }),
    `지난 사건에서 — ${outcome.title}`,
  );
  assert.equal(getSceneBridge({ log: [], caseResults: {}, currentCase: "prologue05" }), null, "a case reached without its predecessor closed");
  assert.equal(getSceneBridge({ log: [], caseResults: {}, currentCase: "prologue01" }), null, "the season's first scene");
});

// 19-b 시안 (2026-12-07): behind the debug switch only, the scene after a skipped one reads one of three proposals.
test("after a skipped scene the bridge is unchanged without the switch, and one pooled line per proposal with it", () => {
  const skippedNodeId = Object.keys(nodes).find((id) => nodes[id]?.title && nodes[id]?.place);
  const skipped = nodes[skippedNodeId];
  const log = [{ echo: "밀어붙이자 벽이 먼저 닿았습니다.", skippedNodeId }];
  assert.equal(getSceneBridge({ log, currentCase: "case01" }), "지난 장면에서 — 밀어붙이자 벽이 먼저 닿았습니다.");
  assert.equal(getSceneBridge({ log, currentCase: "case01", skipVariant: "9" }), "지난 장면에서 — 밀어붙이자 벽이 먼저 닿았습니다.");
  const away = runLines.bridge.away;
  for (const pool of [away.tails, away.people, away.short]) assert.ok(pool.length >= 6 && pool.length <= 8);
  const one = getSceneBridge({ log, currentCase: "case01", skipVariant: "1" });
  assert.ok(one.startsWith(`자리를 비운 사이 — 「${skipped.title}」. `) && away.tails.some((line) => one.endsWith(line)));
  assert.ok(away.people.includes(getSceneBridge({ log, currentCase: "case01", skipVariant: "2" })));
  const three = getSceneBridge({ log, currentCase: "case01", skipVariant: "3" });
  assert.ok(three.startsWith(`자리를 비운 사이 · ${skipped.place.split(" · ")[0]} — `) && away.short.some((line) => three.endsWith(line)));
  // The same scene reads the same line again, and a scene the graph does not have keeps the echo.
  assert.equal(getSceneBridge({ log, currentCase: "case01", skipVariant: "2" }), getSceneBridge({ log: [...log], currentCase: "case01", skipVariant: "2" }));
  assert.equal(getSceneBridge({ log: [{ echo: "가.", skippedNodeId: "gone" }], skipVariant: "1" }), "지난 장면에서 — 가.");
  // A scene that was not skipped is not touched by the switch.
  assert.equal(getSceneBridge({ log: [{ echo: "가." }], skipVariant: "1" }), "지난 장면에서 — 가.");
});

test("the bridge is printed over the first box and counted on the reading clock", () => {
  const briefing = readFileSync(new globalThis.URL("../../src/gauntlet/SceneBriefing.jsx", import.meta.url), "utf8");
  const story = briefing.indexOf('className="gx-panel gx-panel-story"');
  assert.ok(story > 0 && briefing.indexOf('data-testid="scene-bridge"') > story && briefing.indexOf('data-testid="scene-bridge"') < briefing.indexOf("<ProseCaptions"));
  assert.match(briefing, /\.\.\.weekRules, \{ text: bridge \}[,\]]/);
  const node = { text: "가".repeat(200) };
  assert.ok(getReadingSeconds(node, [{ text: "지난 장면에서 — " + "나".repeat(40) }]) > getReadingSeconds(node));
});
