// 15-b (RULES_MARK 31): the season's 8막 signatures, counted, move the ending's 믿음 gates (the user's Q15-2 (1) of 2026-12-03).
process.env.RULES_NEXT = "1";
const assert = (await import("node:assert/strict")).default;
const { test } = await import("node:test");
const engine = await import("../../src/gauntlet/gauntletEngine.js");
const { marksOnByDefault } = await import("../../src/gauntlet/rulesSwitch.js");
const { RULES_THIRTY_ONE_MARK, runPlaysThirtyOne, SIGN_ENDING_TRUST, SIGN_NAME_ENDING, SIGN_TERMS_ENDING, thirtyOneByDefault, wantsMarkThirtyOne } = await import("../../src/gauntlet/nextTableRules.js");
const { getSignGates, readSignTally } = await import("../../src/seasonStanding.js");
const { ENDING_THRESHOLDS, getEndingVariant, getSeasonStrain } = await import("../../src/gameLogic.js");
const { nearestEnding } = await import("../../src/nearestEnding.js");
const { getRowRules } = await import("../../src/rankingRecheck.js");

// The standing read as it is (no season mean, so no softer curve or 유지비 on it).
const season = (standing, signs = {}) =>
  getEndingVariant({
    resources: standing,
    discoveredClues: Array.from({ length: 10 }, (_, index) => `c${index}`),
    log: [],
    casesPlayed: 10,
    seasonWindows: 100,
    sustainedPressure: 20,
    seasonReframeRoutes: 0,
    ...signs,
  }).id;

test("RULES_MARK 31: on by default, off in a script with RULES_MARK31=0, riding on 27, and a new season stamped 31", () => {
  assert.equal(RULES_THIRTY_ONE_MARK, 31);
  assert.ok(engine.RULES_MARK >= 31);
  assert.equal(wantsMarkThirtyOne({}), true);
  assert.equal(wantsMarkThirtyOne({ process: { env: { RULES_MARK31: "0" } } }), false);
  assert.equal(thirtyOneByDefault(), true);
  assert.equal(marksOnByDefault(31), thirtyOneByDefault());
  assert.equal(marksOnByDefault(31, { process: { env: { RULES_MARK27: "0" } } }), false, "31 rides on the marks before");
  const fresh = engine.normalizeRunState(engine.RUN_INITIAL_STATE);
  const old = engine.normalizeRunState({ ...engine.RUN_INITIAL_STATE, rulesMark: 27 });
  assert.ok(fresh.rulesMark >= 31);
  assert.equal(runPlaysThirtyOne(fresh), true);
  assert.equal(runPlaysThirtyOne(old), false);
  assert.equal(engine.createRunSummary(fresh)[engine.RULES_MARK_KEY], engine.RULES_MARK);
  assert.equal(engine.createRunSummary(old)[engine.RULES_MARK_KEY], 27);
  assert.equal(engine.isRankedRulesMark(31), true);
  // No table rule moves: a row of 31 is rechecked with 27's table rules.
  assert.deepEqual([...getRowRules("case44", {}, 31)].sort(), [...getRowRules("case44", {}, 27)].sort());
});

test("15-b: an 8막 signing case writes the way it was signed on its summary in a season of 31, none before or elsewhere", () => {
  const opened = engine.stampCaseOpen(engine.normalizeRunState({ windowIndex: 7 }), { caseId: "case46" });
  assert.equal(engine.asksToSign(opened), true);
  assert.equal(engine.createRunSummary(opened).signed, "terms", "not choosing is conditions");
  assert.equal(engine.createRunSummary(engine.signCase(opened, "name")).signed, "name");
  assert.equal(engine.createRunSummary(engine.signCase(opened, "terms")).signed, "terms");
  // Still written once the case's boards are played (the close reads it).
  assert.equal(engine.createRunSummary({ ...engine.signCase(opened, "name"), windowIndex: 12 }).signed, "name");
  const before = engine.stampCaseOpen(engine.normalizeRunState({ windowIndex: 7, rulesMark: 27 }), { caseId: "case46" });
  assert.equal("signed" in engine.createRunSummary(engine.signCase(before, "name")), false, "a season begun before 31");
  const rest = engine.stampCaseOpen(engine.normalizeRunState({ windowIndex: 7 }), { caseId: "case45" });
  assert.equal("signed" in engine.createRunSummary(rest), false, "a rest case");
  assert.equal("signed" in engine.createRunSummary(engine.normalizeRunState({})), false, "no case open");
});

test("15-b: the signatures are counted off the summaries, and the gates move at 3 by name and 4 with conditions", () => {
  assert.equal(SIGN_NAME_ENDING, 3);
  assert.equal(SIGN_TERMS_ENDING, 4);
  assert.ok(SIGN_ENDING_TRUST > 0);
  const summary = (signed) => ({ gauntlet: signed ? { signed } : {} });
  assert.deepEqual(readSignTally([summary("name"), summary("terms"), summary("name"), summary(null)]), { seasonSignedByName: 2, seasonSignedTerms: 1 });
  const strain = getSeasonStrain({ case44: { ...summary("name"), finalResources: {} }, case46: { ...summary("name"), finalResources: {} }, case48: { ...summary("terms"), finalResources: {} } });
  assert.equal(strain.seasonSignedByName, 2);
  assert.equal(strain.seasonSignedTerms, 1);
  assert.deepEqual(getSignGates({ seasonSignedByName: 2, seasonSignedTerms: 3 }), { openTrust: 0, silenceTrust: 0 });
  assert.deepEqual(getSignGates({ seasonSignedByName: 3 }), { openTrust: SIGN_ENDING_TRUST, silenceTrust: 0 });
  assert.deepEqual(getSignGates({ seasonSignedTerms: 4 }), { openTrust: 0, silenceTrust: SIGN_ENDING_TRUST });
});

test("15-b: by name 3 times opens OPEN OVERSIGHT and HUMAN RECORD lower; with conditions 4 times raises PROFITABLE SILENCE's bar", () => {
  // OPEN OVERSIGHT's 믿음 gate, one short.
  const oversight = { trust: ENDING_THRESHOLDS.oversightTrust - 1, legitimacy: ENDING_THRESHOLDS.oversightLegitimacy, capital: 60 };
  assert.notEqual(season(oversight), "open-oversight");
  assert.notEqual(season(oversight, { seasonSignedByName: 2 }), "open-oversight");
  assert.equal(season(oversight, { seasonSignedByName: 3 }), "open-oversight");
  const far = { ...oversight, trust: ENDING_THRESHOLDS.oversightTrust - SIGN_ENDING_TRUST - 1 };
  assert.notEqual(season(far, { seasonSignedByName: 4 }), "open-oversight", "k points, no more");
  // PROFITABLE SILENCE's 믿음 bar, one over.
  const rich = { trust: ENDING_THRESHOLDS.silenceTrust + 1, legitimacy: 60, capital: 98 };
  assert.notEqual(season(rich), "profitable-silence");
  assert.notEqual(season(rich, { seasonSignedTerms: 3 }), "profitable-silence");
  assert.equal(season(rich, { seasonSignedTerms: 4 }), "profitable-silence");
  assert.notEqual(season(rich, { seasonSignedByName: 4 }), "profitable-silence", "by name moves only the open gates");
});

test("15-b: the act card's nearest ending reads the gates the signatures moved", () => {
  const input = {
    discoveredClues: Array.from({ length: 10 }, (_, index) => `c${index}`), log: [], casesPlayed: 10, seasonWindows: 100, sustainedPressure: 20, seasonReframeRoutes: 0,
    resources: { trust: ENDING_THRESHOLDS.oversightTrust - SIGN_ENDING_TRUST - 1, legitimacy: ENDING_THRESHOLDS.oversightLegitimacy, capital: 60 },
  };
  const near = (signs) => nearestEnding({ ...input, ...signs, endingId: getEndingVariant({ ...input, ...signs }).id });
  // Five points short, OPEN OVERSIGHT is not the nearest; signed by name 3 times, it is one point away.
  assert.notEqual(near({})?.id, "open-oversight");
  assert.deepEqual(near({ seasonSignedByName: 3 }), { id: "open-oversight", label: "OPEN OVERSIGHT", gaps: [{ key: "trust", value: 1 }] });
});

test("15-b: the sign panel's ending line is in ko, en and ja, its numbers filled, shown only in a season of 31", async () => {
  const { readFileSync } = await import("node:fs");
  const { fill } = await import("../../src/locale.js");
  const editions = [(await import("../../src/copy/edge.js")).default, (await import("../../src/locales/en/screens/edge.js")).default, (await import("../../src/locales/ja/screens/edge.js")).default];
  for (const edge of editions) {
    const line = fill(edge.sign.ending, { name: SIGN_NAME_ENDING, terms: SIGN_TERMS_ENDING, k: SIGN_ENDING_TRUST });
    assert.ok(line.includes(String(SIGN_NAME_ENDING)) && line.includes(String(SIGN_TERMS_ENDING)) && line.includes(String(SIGN_ENDING_TRUST)));
    assert.doesNotMatch(line, /[{}]/);
  }
  const panel = readFileSync(new URL("../../src/gauntlet/WeekRulePanel.jsx", import.meta.url), "utf8");
  assert.match(panel, /runPlaysThirtyOne\(run\) && <p data-testid="sign-ending">/);
});
