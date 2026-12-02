import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import { createStorage } from "./helpers/browser.mjs";

globalThis.localStorage = createStorage();

const { SELF_TRACE_KEY } = await import("../../src/appConfig.js");
const trace = await import("../../src/gauntlet/selfTrace.js");
const { RESET_STORAGE_KEYS } = await import("../../src/state/runStorageReset.js");

// 10-c 「지난번 당신의 손」: where the runs before closed the same table, on this device only.
beforeEach(() => globalThis.localStorage.clear());

const note = (runId, nodeId, status, gauge, cause = status === "bust" ? "push" : "cash") => trace.noteSelfTrace({ runId, nodeId, status, cause, gauge });

test("a first run shows nothing; the next run shows the run before's cash or BUST, newest first", () => {
  assert.equal(note("run-a", "c01_n1", "cashed", 71.4), true);
  assert.equal(note("run-a", "c01_n2", "bust", 64), true);
  assert.deepEqual(trace.readSelfTrace({ runId: "run-a", nodeId: "c01_n1" }), [], "its own run is not a past run");
  assert.deepEqual(trace.readSelfTrace({ runId: "run-b", nodeId: "c01_n1" }), [{ heat: 71, kind: "cash", ago: 1 }]);
  note("run-b", "c01_n1", "bust", 55);
  assert.deepEqual(trace.readSelfTrace({ runId: "run-c", nodeId: "c01_n1" }), [
    { heat: 55, kind: "bust", ago: 1 },
    { heat: 71, kind: "cash", ago: 2 },
  ]);
  // A run that never reached the table is passed over before the count: the last hand there is still 「지난번」 (review 12-02).
  assert.deepEqual(trace.readSelfTrace({ runId: "run-c", nodeId: "c01_n2" }), [{ heat: 64, kind: "bust", ago: 1 }]);
  // A case played again in the same run keeps its last close.
  note("run-b", "c01_n1", "cashed", 30);
  assert.deepEqual(trace.readSelfTrace({ runId: "run-c", nodeId: "c01_n1" })[0], { heat: 30, kind: "cash", ago: 1 });
});

test("only the last runs are kept, and nothing is noted for a walk-away, a live table or a bad id", () => {
  for (const id of ["r1", "r2", "r3", "r4"]) note(id, "n", "cashed", 10);
  assert.deepEqual(JSON.parse(globalThis.localStorage.getItem(SELF_TRACE_KEY)).runs.map((run) => run.id), ["r2", "r3", "r4"]);
  assert.equal(note("r5", "n", "bust", 20, "abandon"), false);
  assert.equal(note("r5", "n", "live", 20), false);
  assert.equal(trace.noteSelfTrace({ runId: "r5", nodeId: "n", status: "cashed", gauge: Number.NaN }), false);
  assert.equal(note("", "n", "cashed", 20), false);
  assert.equal(note("r5", "bad id!", "cashed", 20), false);
  assert.equal(note("r5", "", "cashed", 20), false);
  assert.deepEqual(trace.readSelfTrace({ runId: "", nodeId: "n" }), []);
  assert.deepEqual(trace.readSelfTrace({ runId: "r5", nodeId: "" }), []);
  // A heat past the bar is held to it.
  note("r6", "n", "bust", 140);
  assert.equal(trace.readSelfTrace({ runId: "r7", nodeId: "n" })[0].heat, 100);
});

test("a damaged record reads as none, and a reset keeps the key (the next run is a new one)", () => {
  globalThis.localStorage.setItem(SELF_TRACE_KEY, "{oops");
  assert.deepEqual(trace.readSelfTrace({ runId: "x", nodeId: "n" }), []);
  assert.deepEqual(
    trace.normalizeSelfTrace({ runs: [null, { id: "ok", at: { n: [50, "c"], m: [50, "z"], k: ["50", "b"], j: 4, "bad id!": [1, "b"] } }, { id: 4, at: {} }] }),
    [{ id: "ok", at: { n: [50, "c"] } }],
  );
  assert.deepEqual(trace.normalizeSelfTrace(null), []);
  assert.ok(!RESET_STORAGE_KEYS.includes(SELF_TRACE_KEY));
});

test("a table between cases (사이 이야기) leaves no mark and shows none, and a stored \"side\" run is dropped (review 12-02)", () => {
  assert.equal(trace.traceRunOf("run-a:3:c01_n1"), "run-a");
  assert.equal(trace.traceRunOf("side:run-a:0:s1"), null);
  assert.equal(trace.traceRunOf(""), null);
  assert.equal(note("side", "s1", "cashed", 40), false);
  note("run-a", "c01_n1", "cashed", 70);
  note("run-b", "c01_n2", "cashed", 20);
  note("run-c", "c01_n2", "cashed", 25);
  // Three runs kept, none of them the stories: run-a's hand on c01_n1 is still there.
  assert.deepEqual(trace.readSelfTrace({ runId: "run-d", nodeId: "c01_n1" }), [{ heat: 70, kind: "cash", ago: 1 }]);
  assert.deepEqual(trace.normalizeSelfTrace({ runs: [{ id: "side", at: { s1: [40, "c"] } }, { id: "run-a", at: { n: [1, "c"] } }] }).map((run) => run.id), ["run-a"]);
});
