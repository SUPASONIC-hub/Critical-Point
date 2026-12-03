import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { getSceneTraceLine, getSceneTraceShort, readSceneBustRate, SCENE_TRACE_COPY, SCENE_TRACE_FLOOR } from "../../src/sceneTraces.js";

/**
 * The other players' trace on a scene (src/sceneTraces.js): the line it
 * prints, the floor under which it prints nothing, and the answers it does
 * not trust. The shape is `scene_bust_rates()`'s: case, scene, [windows, percent].
 */
const ANSWER = { case01: { start: [64, 31], payday: [19, 80], board: [20, 0], thin: [7, null], fewRuns: [30, null] }, case02: { c2_logs: [120, 100] } };

test("a scene with enough windows prints the rate in the fixed words", () => {
  assert.equal(getSceneTraceLine(ANSWER, "case01", "start"), "이 장면에서 다른 분석관의 31%가 벽에 닿았습니다. (판단 64번 기준)");
  assert.equal(getSceneTraceLine(ANSWER, "case02", "c2_logs"), SCENE_TRACE_COPY.line(100, 120));
  assert.match(SCENE_TRACE_COPY.line(7, 50), /벽에 닿았습니다\. /, "the fixed term is 벽에 닿다");
});

test("the line says how many windows the rate stands on, grouped by thousands", () => {
  assert.match(getSceneTraceLine(ANSWER, "case01", "board"), /\(판단 20번 기준\)$/, "the floor itself prints as it is");
  assert.match(getSceneTraceLine({ case01: { start: [12345, 9] } }, "case01", "start"), / 9%.*\(판단 12,345번 기준\)$/);
});

test("N44: under twenty windows the line says the record is being gathered, with the count and no percent", () => {
  assert.equal(SCENE_TRACE_FLOOR, 20);
  assert.equal(getSceneTraceLine(ANSWER, "case01", "thin"), "이 장면에서 벽에 닿은 다른 분석관의 기록은 모으는 중입니다. (판단 7번)");
  assert.deepEqual(readSceneBustRate(ANSWER, "case01", "payday"), { windows: 19, percent: null }, "a percent sent under the floor is not printed");
  assert.equal(getSceneTraceLine(ANSWER, "case01", "payday"), SCENE_TRACE_COPY.collecting(19));
  assert.doesNotMatch(getSceneTraceLine(ANSWER, "case01", "payday"), /%/);
  assert.deepEqual(readSceneBustRate(ANSWER, "case01", "board"), { windows: 20, percent: 0 }, "20 windows are enough");
  assert.equal(getSceneTraceLine(ANSWER, "case01", "fewRuns"), SCENE_TRACE_COPY.collecting(30), "the server held the percent back (too few runs)");
  assert.equal(getSceneTraceLine({ case01: { start: [1, null] } }, "case01", "start"), SCENE_TRACE_COPY.collecting(1));
  assert.equal(getSceneTraceLine({ case01: { start: [0, null] } }, "case01", "start"), null, "no window, no line");
});

test("the server's floor is the device's: the migration sends a percent from twenty windows and runs", () => {
  const sql = readFileSync("supabase/migrations/20261122000000_scene_bust_collecting.sql", "utf8");
  assert.match(sql, /when t\.windows >= 20 and t\.runs >= 20 then/);
});

test("no answer, another scene or an answer out of shape prints nothing", () => {
  for (const data of [null, undefined, [], "x", 3, {}]) assert.equal(getSceneTraceLine(data, "case01", "start"), null);
  assert.equal(getSceneTraceLine(ANSWER, "case03", "start"), null);
  assert.equal(getSceneTraceLine(ANSWER, "case01", "accounting"), null);
  assert.equal(getSceneTraceLine(ANSWER, undefined, "start"), null, "a scene with no case is never looked up");
  for (const pair of [[64], [64, 31, 1], [64.5, 31], [64, 31.5], [64, -1], [64, 101], ["64", "31"], { 0: 64, 1: 31 }, [null, null], [-3, null], [64, "31"]]) {
    assert.equal(getSceneTraceLine({ case01: { start: pair } }, "case01", "start"), null, JSON.stringify(pair));
  }
  assert.equal(getSceneTraceLine({ case01: { toString: [64, 31] } }, "case01", "constructor"), null, "only the answer's own keys");
});

test("offline, the line is hidden even with an answer in hand", () => {
  assert.equal(getSceneTraceLine(ANSWER, "case01", "start", false), null);
  assert.ok(getSceneTraceLine(ANSWER, "case01", "start", undefined), "a browser that does not say is taken as online");
});

test("the request carries nothing of the player's", () => {
  const hook = readFileSync("src/state/useSceneBustRates.js", "utf8");
  assert.match(hook, /rpc = callSupabaseRpc\)/, "the call is the shared RPC helper's");
  assert.match(hook, /rpc\("scene_bust_rates"\)/, "no body: the server is told no case, scene, id or score");
  assert.doesNotMatch(hook, /dataConsent|getSessionId|runId/);
});

/**
 * The page's side of "nothing to say": the hook module (its own chunk,
 * sceneTraces) asked by a test of its own. In node `import.meta.env` is
 * empty, so src/telemetry.js has no server and `callSupabaseRpc` skips, as a
 * build with no server does.
 */
const { createElement } = await import("react");
const { renderToStaticMarkup } = await import("react-dom/server");
const { askSceneBustRates, fetchSceneBustRates, hearSceneBustRates, useSceneTraceLine, useTableTraceLine } = await import("../../src/state/useSceneBustRates.js");

test("no server, no answer, a refusal or a lost network prints nothing", async () => {
  const answers = [
    () => ({ skipped: true, data: null }),
    () => ({ data: null }),
    () => ({}),
    () => undefined,
    () => Promise.reject(new Error("scene_bust_rates failed")),
    () => Promise.reject(new TypeError("Failed to fetch")),
    () => {
      throw new Error("thrown before the request");
    },
  ];
  for (const rpc of answers) {
    const data = await fetchSceneBustRates(rpc);
    assert.equal(data, null, String(rpc));
    assert.equal(getSceneTraceLine(data, "case01", "start"), null);
  }
  assert.equal(await fetchSceneBustRates(), null, "the real call in a build with no server");
  assert.deepEqual(await fetchSceneBustRates(() => ({ data: ANSWER })), ANSWER, "an answer is handed on as it came");
});

test("no consented rows yet: the server's empty answer prints nothing for any scene", async () => {
  // scene_bust_rates() counts only the case rows sent with the research box
  // ticked and answers {} until a scene has its first window.
  const data = await fetchSceneBustRates(() => ({ data: {} }));
  for (const [caseId, nodeId] of [["case01", "start"], ["case02", "c2_logs"], ["final", "start"]]) {
    assert.equal(getSceneTraceLine(data, caseId, nodeId), null);
  }
});

test("before any answer the page renders no line", () => {
  let line = "unset";
  function Probe() {
    line = useSceneTraceLine("case01", "start");
    return createElement("p", null, line ?? "");
  }
  assert.equal(renderToStaticMarkup(createElement(Probe)), "<p></p>");
  assert.equal(line, null);
});

test("the scene page reaches the line only through the hook module, which has a chunk of its own", () => {
  const briefing = readFileSync("src/gauntlet/SceneBriefing.jsx", "utf8");
  assert.match(briefing, /import \{ useSceneTraceLine \} from "\.\.\/state\/useSceneBustRates\.js";/);
  assert.doesNotMatch(briefing, /sceneTraces\.js/, "a direct import would pull the wording into PlayScreen");
  const config = readFileSync("vite.config.js", "utf8");
  assert.match(config, /const SCENE_TRACES = "src\/state\/useSceneBustRates\.js";/);
  assert.match(config, /\{ name: "sceneTraces", files: \[SCENE_TRACES, "src\/sceneTraces\.js"\] \}/);
  assert.match(readFileSync("scripts/check-bundle-size.mjs", "utf8"), /pattern: \/\^sceneTraces-/);
});

test("D3 1안: the table's short line is a printed percent only, with its spoken sentence", () => {
  assert.deepEqual(getSceneTraceShort(ANSWER, "case01", "start"), {
    text: "다른 분석관 31% BUST (판단 64번)",
    spoken: "이 판에서 다른 분석관의 31%가 BUST였습니다. 판단 64번 기준입니다.",
  });
  assert.equal(getSceneTraceShort({ case01: { start: [12345, 9] } }, "case01", "start").text, "다른 분석관 9% BUST (판단 12,345번)");
  for (const nodeId of ["thin", "payday", "fewRuns", "missing"]) {
    assert.equal(getSceneTraceShort(ANSWER, "case01", nodeId), null, `${nodeId}: 「모으는 중」 stays the briefing's`);
  }
  assert.equal(getSceneTraceShort(ANSWER, "case01", "start", false), null, "offline, none");
  assert.equal(getSceneTraceShort(null, "case01", "start"), null);
});

test("D3 1안: the table's line asks nothing of its own; it hears the briefing's answer", async () => {
  function Probe({ hidden }) {
    const line = useTableTraceLine("case01", "start", hidden);
    return createElement("p", null, line?.text ?? "");
  }
  assert.equal(renderToStaticMarkup(createElement(Probe, { hidden: false })), "<p></p>", "before any answer, none");
  const heard = [];
  const stop = hearSceneBustRates((data) => heard.push(data));
  const dropped = [];
  hearSceneBustRates((data) => dropped.push(data))();
  assert.deepEqual(heard, [], "nothing is asked by listening");
  await askSceneBustRates();
  assert.deepEqual(heard, [null], "the briefing's ask, heard (no server here: null)");
  assert.deepEqual(dropped, [], "a listener that stopped hears nothing");
  stop();
  const late = [];
  hearSceneBustRates((data) => late.push(data))();
  assert.deepEqual(late, [null], "an answer already in is handed at once");
  assert.equal(renderToStaticMarkup(createElement(Probe, { hidden: true })), "<p></p>", "a practice or story-cashed table, none");
  const stage = readFileSync("src/gauntlet/NextThreshold.jsx", "utf8");
  assert.doesNotMatch(stage, /useSceneBustRates\(|askSceneBustRates/, "the table never asks");
});
