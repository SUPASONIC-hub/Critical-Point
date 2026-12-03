// 12-b (RULES_MARK 24): 8막's conditions leave the band where it is (0 further, not 3; the user's Q1 (1) of 2026-12-03); under the next rules, as 8막 is played.
process.env.RULES_NEXT = "1";
const assert = (await import("node:assert/strict")).default;
const { test } = await import("node:test");
const engine = await import("../../src/gauntlet/gauntletEngine.js");
const { SIGN_NAME_CHIPS, SIGN_TERMS_CHIPS, SIGN_TERMS_WALL, SIGN_TERMS_WALL_TWENTY_FOUR } = await import("../../src/gauntlet/actTwists.js");
const { marksOnByDefault } = await import("../../src/gauntlet/rulesSwitch.js");
const {
  BEFORE_TWENTY_FOUR_RULE, isMarkTwentyFourOn, RULES_TWENTY_FOUR_MARK, runPlaysTwentyFour, twentyFourByDefault, TWENTY_FOUR_RULE, wantsMarkTwentyFour, withMarkTwentyFour, withMarkTwentyThree,
} = await import("../../src/gauntlet/nextTableRules.js");
const { getRowRules } = await import("../../src/rankingRecheck.js");
const { ALL_RULES } = await import("../../src/gauntlet/tableUnlocks.js");
const { getActTwist } = await import("../../src/gauntlet/weeklyRules.js");

const TWENTY_FOUR = withMarkTwentyFour(ALL_RULES, true);
const BEFORE = withMarkTwentyFour(ALL_RULES, false);
const openIn = (caseId, extra = {}) => engine.stampCaseOpen(engine.normalizeRunState({ windowIndex: 7, ...extra }), { caseId });

test("RULES_MARK 24: on by default, off in a script with RULES_MARK24=0, riding on 23, and a row of 23 or before played without it", () => {
  assert.equal(RULES_TWENTY_FOUR_MARK, 24);
  assert.ok(engine.RULES_MARK >= 24, "RULES_MARK 25 keeps 24's rules");
  assert.equal(wantsMarkTwentyFour({}), true);
  assert.equal(wantsMarkTwentyFour({ process: { env: { RULES_MARK24: "0" } } }), false);
  assert.equal(isMarkTwentyFourOn(TWENTY_FOUR), true);
  assert.equal(isMarkTwentyFourOn(BEFORE), false);
  assert.equal(BEFORE.has(BEFORE_TWENTY_FOUR_RULE), true);
  assert.equal(isMarkTwentyFourOn(withMarkTwentyThree(ALL_RULES, false)), false, "a set without 23's rules has none of 24's");
  assert.equal(withMarkTwentyFour(withMarkTwentyThree(ALL_RULES, false), true).has(TWENTY_FOUR_RULE), false);
  for (const mark of [5, 22, 23]) assert.equal(isMarkTwentyFourOn(getRowRules("case44", {}, mark)), false, `mark ${mark}`);
  assert.equal(isMarkTwentyFourOn(getRowRules("case44", {}, 24)), true);
  // weeklyRules.js reads 24 from the switches alone (rulesSwitch.js), to keep nextTableRules.js out of its chunk.
  assert.equal(marksOnByDefault(24), twentyFourByDefault());
  assert.equal(marksOnByDefault(24, { process: { env: { RULES_MARK24: "0" } } }), false);
  assert.equal(marksOnByDefault(24, { process: { env: { RULES_MARK23: "0" } } }), false, "24 rides on the marks before");
});

test("12-b: with conditions the band stays (0 further) in a season begun at 24 and 3 in one begun at 23; the chips and 「이름만」 as before", () => {
  assert.deepEqual([SIGN_TERMS_WALL_TWENTY_FOUR, SIGN_TERMS_WALL], [0, 3]);
  for (const caseId of ["case44", "case46", "case48", "case49"]) {
    // 12-b's own chips: a season begun at 25, before 13-e's climb (rules-mark26.test.mjs).
    const fresh = openIn(caseId, { rulesMark: 25 });
    const old = openIn(caseId, { rulesMark: 23 });
    assert.equal(engine.asksToSign(fresh), true, caseId);
    const plain = engine.getTableSchema({ schema: fresh.schema });
    const terms = engine.getTableSchema(fresh);
    assert.equal(terms.wallMin, plain.wallMin, caseId);
    assert.equal(terms.wallMax, plain.wallMax, caseId);
    assert.equal(terms.chipsScale, plain.chipsScale * SIGN_TERMS_CHIPS, caseId);
    assert.equal(engine.getTableSchema(engine.signCase(fresh, "terms")).wallMin, plain.wallMin, `${caseId} chosen`);
    assert.equal(engine.getTableSchema(old).wallMin, plain.wallMin + 3, `${caseId} at 23`);
    const named = engine.getTableSchema(engine.signCase(fresh, "name"));
    assert.equal(named.chipsScale, plain.chipsScale * SIGN_NAME_CHIPS, `${caseId} by name`);
    assert.equal(engine.getTableSchema(engine.signCase(old, "name")).wallMin, named.wallMin, `${caseId}: 「이름만」 is the same at 23`);
  }
});

test("12-b: 8막's line says the band this page plays, and a new season is stamped 24 or later", () => {
  assert.match(getActTwist("signedByName").text, /조건을 달면 벽 띠는 그대로 서고 칩이 0.9배다./);
  assert.doesNotMatch(getActTwist("signedByName").text, /{/);
  const fresh = engine.normalizeRunState(engine.RUN_INITIAL_STATE);
  const old = engine.normalizeRunState({ ...engine.RUN_INITIAL_STATE, rulesMark: 23 });
  assert.ok(fresh.rulesMark >= 24);
  assert.equal(runPlaysTwentyFour(fresh), true);
  assert.equal(runPlaysTwentyFour(old), false);
  assert.equal(engine.createRunSummary(fresh)[engine.RULES_MARK_KEY], engine.RULES_MARK);
  assert.equal(engine.createRunSummary(old)[engine.RULES_MARK_KEY], 23);
});
