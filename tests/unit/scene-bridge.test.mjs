import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { getAwayBridge, getSceneBridge } from "../../src/viewModels/sceneBridge.js";
import { getCaseOutcome } from "../../src/gameLogic.js";
import { nodes } from "../../src/gameData.js";
import runLines from "../../src/copy/runLines.js";
import enLines from "../../src/locales/en/screens/runLines.js";
import jaLines from "../../src/locales/ja/screens/runLines.js";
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

// 19-b (결정 Q19-2b (1), 2026-12-07): the scene after one a bust skipped reads what went on without the analyst.
test("after a skipped scene the bridge is one sentence of the shared pool, fixed by the skipped scene", () => {
  const pool = runLines.bridge.away;
  assert.equal(pool.length, 8);
  assert.equal(new Set(pool).size, 8, "eight different sentences");
  assert.equal(enLines.bridge.away.length, 8);
  assert.equal(jaLines.bridge.away.length, 8);
  for (const line of pool) assert.doesNotMatch(line, /\{|—|「/, "no blank, label or title in the sentence");

  const skippedNodeId = "c1_witness";
  const log = [{ echo: "밀어붙이자 벽이 먼저 닿았습니다.", skippedNodeId }];
  const line = getSceneBridge({ log, currentCase: "case01" });
  assert.ok(pool.includes(line), "the echo of the card that bust is replaced");
  assert.equal(line, getAwayBridge(skippedNodeId));
  // The same scene reads the same sentence again, whatever the echo, the case's results or the rest of the log say.
  assert.equal(getSceneBridge({ log: [{ echo: "가." }, { echo: null, skippedNodeId }], caseResults: { prologue05: { outcomeChoiceId: "x" } }, currentCase: "case01" }), line);
  // The pick is the id's alone: the sum of its code points, so a reload or another language lands on the same row.
  const sum = [...skippedNodeId].reduce((total, char) => total + char.codePointAt(0), 0);
  assert.equal(line, pool[sum % pool.length]);

  // Every scene of the graph gets a sentence, and the season uses all eight.
  const used = new Set(Object.keys(nodes).map((id) => getAwayBridge(id)));
  assert.equal(used.size, 8);
  for (const sentence of used) assert.ok(pool.includes(sentence));

  // A scene the graph no longer has (an older save) keeps the echo, and a scene that was not skipped is as before.
  assert.equal(getAwayBridge("gone"), null);
  assert.equal(getAwayBridge(undefined), null);
  assert.equal(getSceneBridge({ log: [{ echo: "가.", skippedNodeId: "gone" }] }), "지난 장면에서 — 가.");
  assert.equal(getSceneBridge({ log: [{ echo: "가." }] }), "지난 장면에서 — 가.");
  // The skip is the last decision's only: one scene later the line is that scene's echo again.
  assert.equal(getSceneBridge({ log: [{ echo: "가.", skippedNodeId }, { echo: "나." }] }), "지난 장면에서 — 나.");
});

test("the bridge is printed over the first box and counted on the reading clock", () => {
  const briefing = readFileSync(new globalThis.URL("../../src/gauntlet/SceneBriefing.jsx", import.meta.url), "utf8");
  const story = briefing.indexOf('className="gx-panel gx-panel-story"');
  assert.ok(story > 0 && briefing.indexOf('data-testid="scene-bridge"') > story && briefing.indexOf('data-testid="scene-bridge"') < briefing.indexOf("<ProseCaptions"));
  assert.match(briefing, /\.\.\.weekRules, \{ text: bridge \}[,\]]/);
  const node = { text: "가".repeat(200) };
  assert.ok(getReadingSeconds(node, [{ text: "지난 장면에서 — " + "나".repeat(40) }]) > getReadingSeconds(node));
});
