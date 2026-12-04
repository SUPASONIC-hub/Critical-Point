import assert from "node:assert/strict";
import test from "node:test";
import * as engine from "../../src/gauntlet/gauntletEngine.js";
import { FINAL_ACT_CASES, FINAL_ACT_CHIPS } from "../../src/gauntlet/actTwists.js";
import { RULES_THIRTY_TWO_MARK, runPlaysThirtyTwo, wantsMarkThirtyTwo } from "../../src/gauntlet/nextTableRules.js";

// 15-c (RULES_MARK 32): every 8막 board deals its chips x1.2.
const near = (actual, expected, label) => assert.ok(Math.abs(actual - expected) < 1e-9, `${label}: ${actual} vs ${expected}`);

test("RULES_MARK 32: on by default, off in a script with RULES_MARK32=0, a new season stamped with it", () => {
  assert.equal(RULES_THIRTY_TWO_MARK, 32);
  assert.ok(engine.RULES_MARK >= 32);
  assert.equal(wantsMarkThirtyTwo({}), true);
  assert.equal(wantsMarkThirtyTwo({ process: { env: { RULES_MARK32: "0" } } }), false);
  const fresh = engine.normalizeRunState(engine.RUN_INITIAL_STATE);
  assert.ok(fresh.rulesMark >= 32);
  assert.equal(runPlaysThirtyTwo(fresh), true);
  assert.ok(engine.createRunSummary(fresh)[engine.RULES_MARK_KEY] >= 32);
  assert.equal(runPlaysThirtyTwo({ ...fresh, rulesMark: 32 }), true);
  assert.equal(runPlaysThirtyTwo({ rulesMark: 30 }), false);
  assert.equal(runPlaysThirtyTwo({}), true, "a run that says nothing is this page's");
});

test("15-c: 8막's boards, 사건 43 to the finale, deal x1.2 chips over their twist; the walls, the clock and every other act stay", () => {
  assert.equal(FINAL_ACT_CHIPS, 1.2);
  assert.deepEqual([...FINAL_ACT_CASES], ["case43", "case44", "case45", "case46", "case47", "case48", "case49", "final"]);
  const opened = (caseId, rulesMark) => engine.stampCaseOpen(engine.normalizeRunState({ windowIndex: 7, rulesMark }), { caseId });
  for (const caseId of FINAL_ACT_CASES) {
    const now = engine.getTableSchema(opened(caseId, 32));
    const before = engine.getTableSchema(opened(caseId, 30));
    near(now.chipsScale, before.chipsScale * FINAL_ACT_CHIPS, caseId);
    assert.equal(now.wallMin, before.wallMin, `${caseId} wall`);
    assert.equal(now.wallMax, before.wallMax, `${caseId} wall`);
    assert.equal(now.seconds, before.seconds, `${caseId} clock`);
    const run = opened(caseId, 32);
    assert.equal(engine.getTableSchema(run), engine.getTableSchema(run), "one object per board");
  }
  const named = (rulesMark) => engine.getTableSchema(engine.signCase(opened("case46", rulesMark), "name"));
  near(named(32).chipsScale, named(30).chipsScale * FINAL_ACT_CHIPS, "signed by name");
  for (const caseId of ["case42", "case38", "case15", "case01"]) assert.deepEqual(engine.getTableSchema(opened(caseId, 32)), engine.getTableSchema(opened(caseId, 30)), caseId);
  const story = engine.stampCaseOpen(engine.normalizeRunState({ windowIndex: 7, story: true }), { caseId: "case44" });
  const storyBefore = engine.stampCaseOpen(engine.normalizeRunState({ windowIndex: 7, story: true, rulesMark: 30 }), { caseId: "case44" });
  assert.equal(engine.getTableSchema(story).chipsScale, engine.getTableSchema(storyBefore).chipsScale, "a story case stays");
});
