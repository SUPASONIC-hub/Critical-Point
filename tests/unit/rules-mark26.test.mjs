import assert from "node:assert/strict";
import test from "node:test";
import * as engine from "../../src/gauntlet/gauntletEngine.js";
import { CLIMB_CHIPS, getClimbMoves, HEARING_CHIPS, SIGN_NAME_CHIPS, SIGN_TERMS_CHIPS } from "../../src/gauntlet/actTwists.js";
import { RULES_TWENTY_SIX_MARK, runPlaysTwentySix, wantsMarkTwentySix } from "../../src/gauntlet/nextTableRules.js";
import { getCaseRule } from "../../src/gauntlet/weeklyRules.js";
import { getRowRules } from "../../src/rankingRecheck.js";

// 13-e (RULES_MARK 26): the act twists' chips climb from 6막 on.
const near = (actual, expected, label) => assert.ok(Math.abs(actual - expected) < 1e-9, `${label}: ${actual} vs ${expected}`);

test("RULES_MARK 26: on by default, off in a script with RULES_MARK26=0, a new season stamped with it, no rule set moved", () => {
  assert.equal(RULES_TWENTY_SIX_MARK, 26);
  assert.ok(engine.RULES_MARK >= 26, "RULES_MARK 27 keeps 26's chips");
  assert.equal(wantsMarkTwentySix({}), true);
  assert.equal(wantsMarkTwentySix({ process: { env: { RULES_MARK26: "0" } } }), false);
  const fresh = engine.normalizeRunState(engine.RUN_INITIAL_STATE);
  assert.ok(fresh.rulesMark >= 26);
  assert.ok(engine.createRunSummary(fresh)[engine.RULES_MARK_KEY] >= 26);
  assert.equal(engine.createRunSummary(engine.normalizeRunState({ ...engine.RUN_INITIAL_STATE, rulesMark: 25 }))[engine.RULES_MARK_KEY], 25);
  assert.equal(runPlaysTwentySix(fresh), true);
  assert.equal(runPlaysTwentySix({ rulesMark: 25 }), false);
  assert.equal(runPlaysTwentySix({}), true, "a run that says nothing is this page's");
  assert.deepEqual([...getRowRules("case38", {}, 26)].sort(), [...getRowRules("case38", {}, 25)].sort());
});

test("13-e: 6막 x1.05, 7막 청문회 x1.3, 8막 x1.1 over either way; the climb's moves", () => {
  assert.deepEqual({ ...CLIMB_CHIPS }, { onRecord: 1.05, hearing: 1.3, signedByName: 1.1 });
  assert.deepEqual(getClimbMoves("onRecord"), { chipsFactor: 1.05 });
  assert.deepEqual(getClimbMoves("hearing"), { secondsFactor: 0.7, chipsFactor: 1.3 });
  assert.equal(getClimbMoves("merger"), null, "3막 and 5막 stay");
  near(getClimbMoves("signedByName", { wallShift: 3, chipsFactor: 0.9 }).chipsFactor, 0.99, "terms");
  const plain = engine.getTableSchema({});
  const at = (caseId, rulesMark) => engine.getTableSchema({ open: { caseId }, rulesMark });
  near(at("case33", 26).chipsScale, plain.chipsScale * 1.05, "진술 고정 at 26");
  assert.equal(at("case33", 25).chipsScale, plain.chipsScale, "진술 고정 at 25");
  near(at("case38", 26).chipsScale, plain.chipsScale * 1.3, "청문회 at 26");
  assert.equal(at("case38", 25).chipsScale, plain.chipsScale * HEARING_CHIPS);
  assert.equal(at("case38", 26).seconds, at("case38", 25).seconds, "the clock stays");
  assert.deepEqual(at("case15", 26), at("case15", 25), "3막 stays");
  const opened = (rulesMark) => engine.stampCaseOpen(engine.normalizeRunState({ windowIndex: 7, rulesMark }), { caseId: "case46" });
  const base = engine.getTableSchema({ schema: opened(26).schema });
  near(engine.getTableSchema(opened(26)).chipsScale, base.chipsScale * SIGN_TERMS_CHIPS * 1.1, "terms at 26");
  near(engine.getTableSchema(engine.signCase(opened(26), "name")).chipsScale, base.chipsScale * SIGN_NAME_CHIPS * 1.1, "name at 26");
  assert.equal(engine.getTableSchema(opened(26)).wallMin, engine.getTableSchema(opened(25)).wallMin, "the walls stay");
});

test("13-e: the briefing's lines say the climb in a season of 26 and not before", () => {
  assert.match(getCaseRule("case38", "hearing", { climb: true }).text, /1\.3/);
  assert.match(getCaseRule("case38", "hearing").text, /1\.2/);
  assert.match(getCaseRule("case33", "onRecord", { climb: true }).text, /1\.05/);
  assert.doesNotMatch(getCaseRule("case33", "onRecord").text, /1\.05/);
  assert.match(getCaseRule("case46", "signedByName", { climb: true }).text, /1\.1/);
});
