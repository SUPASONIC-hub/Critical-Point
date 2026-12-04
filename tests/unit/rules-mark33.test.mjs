// 15-b (RULES_MARK 33): the season's 8막 signatures, counted, lean on the last answer (the user's Q15b-3 (1) of 2026-12-03).
process.env.RULES_NEXT = "1";
const assert = (await import("node:assert/strict")).default;
const { test } = await import("node:test");
const { marksOnByDefault } = await import("../../src/gauntlet/rulesSwitch.js");
const engine = await import("../../src/gauntlet/gauntletEngine.js");
const { runPlaysThirtyThree } = await import("../../src/gauntlet/nextTableRules.js");
const { getRowRules } = await import("../../src/rankingRecheck.js");
const { RULES_THIRTY_THREE_MARK, SIGN_ENDING_WEIGHT, SIGN_NAME_ENDING, SIGN_TERMS_ENDING, thirtyThreeByDefault, wantsMarkThirtyThree } = await import("../../src/gauntlet/nextTableRules.js");
const { leanBySigns, readSignLean, readSignTally, weighFinale } = await import("../../src/seasonStanding.js");
const { ENDING_THRESHOLDS, getEndingVariant, getSeasonStrain } = await import("../../src/gameLogic.js");
const { nearestEnding } = await import("../../src/nearestEnding.js");
const { createSeasonStandingReadout, describeSignLean } = await import("../../src/viewModels/reportViewModels.js");

const after = (way) => [{ choiceId: `f_after_${way}` }];
const clues = Array.from({ length: 10 }, (_, index) => `c${index}`);
// A season read on its mean standing (as the runtime reads it), with the last answer `way` and the signatures `signs`.
const season = (mean, way, signs = {}) => getEndingVariant({ resources: mean, seasonResources: mean, discoveredClues: clues, log: after(way), casesPlayed: 10, seasonWindows: 100, sustainedPressure: 20, seasonReframeRoutes: 0, ...signs });

test("RULES_MARK 33: on by default, off in a script with RULES_MARK33=0, riding on the marks before", () => {
  assert.equal(RULES_THIRTY_THREE_MARK, 33);
  assert.equal(wantsMarkThirtyThree({}), true);
  assert.equal(wantsMarkThirtyThree({ process: { env: { RULES_MARK33: "0" } } }), false);
  assert.equal(thirtyThreeByDefault(), true);
  assert.equal(marksOnByDefault(33), thirtyThreeByDefault());
  assert.equal(marksOnByDefault(33, { process: { env: { RULES_MARK32: "0" } } }), false, "33 rides on the marks before");
});

test("15-b: the signatures are counted off the summaries; the lean is +6 on the answer's own key at 4 by name, -6 믿음 at 4 with conditions", () => {
  assert.deepEqual([SIGN_NAME_ENDING, SIGN_TERMS_ENDING, SIGN_ENDING_WEIGHT], [4, 4, 6]);
  const summary = (signed) => ({ gauntlet: signed ? { signed } : {} });
  assert.deepEqual(readSignTally([summary("name"), summary("terms"), summary("name"), summary(null), {}]), { seasonSignedByName: 2, seasonSignedTerms: 1 });
  const strain = getSeasonStrain({ case44: { ...summary("name"), finalResources: {} }, case46: { ...summary("name"), finalResources: {} }, case48: { ...summary("terms"), finalResources: {} } });
  assert.equal(strain.seasonSignedByName, 2);
  assert.equal(strain.seasonSignedTerms, 1);
  const name = { seasonSignedByName: 4 };
  const terms = { seasonSignedTerms: 4 };
  assert.deepEqual(readSignLean("witness", name), { way: "name", count: 4, key: "trust", delta: 6 });
  assert.deepEqual(readSignLean("control", name), { way: "name", count: 4, key: "legitimacy", delta: 6 });
  assert.equal(readSignLean("burn", name), null, "봉인 raises no key");
  assert.equal(readSignLean("witness", { seasonSignedByName: 3, seasonSignedTerms: 1 }), null);
  assert.equal(readSignLean("control", { seasonSignedTerms: 3 }), null);
  for (const way of ["witness", "control", "burn"]) assert.deepEqual(readSignLean(way, terms), { way: "terms", count: 4, key: "trust", delta: -6 });
  assert.equal(readSignLean(null, name), null, "no answer, no lean");
  assert.equal(readSignLean(null, terms), null);
  assert.deepEqual(leanBySigns({ trust: 98, legitimacy: 3 }, "witness", name), { trust: 100, legitimacy: 3 }, "held to 100");
  assert.deepEqual(leanBySigns({ trust: 3, legitimacy: 50 }, "burn", terms), { trust: 0, legitimacy: 50 }, "held to 0");
  assert.equal(leanBySigns(null, "witness", name), null);
  // On the ruling's weighing: the answer's G40 weight, then the signatures'.
  const mean = { trust: 50, legitimacy: 50, capital: 50, humanCost: 0, time: 50, fatigue: 0 };
  assert.equal(weighFinale(mean, "witness", name).trust - weighFinale(mean, "witness").trust, 6);
  assert.equal(weighFinale(mean, "control", terms).trust - weighFinale(mean, "control").trust, -6);
});

test("15-b: by name 4 times the last answer's key reaches a gate it missed; with conditions 4 times 믿음 falls under PROFITABLE SILENCE's bar", () => {
  // A standing one answer's lean short of another ending: by name 4 times moves it, 3 times does not, and 봉인 takes none.
  const moved = [];
  for (const way of ["witness", "control"]) {
    for (let value = 20; value <= 95; value += 1) {
      const key = way === "witness" ? "trust" : "legitimacy";
      const mean = { trust: 50, legitimacy: 50, capital: 40, humanCost: 0, time: 50, fatigue: 0, [key]: value };
      if (season(mean, way).id !== season(mean, way, { seasonSignedByName: 4 }).id) moved.push([way, mean]);
    }
  }
  assert.ok(moved.length > 0, "by name 4 times, the last answer's key reaches an ending it missed");
  for (const [way, mean] of moved) {
    assert.equal(season(mean, way, { seasonSignedByName: 3 }).id, season(mean, way).id, "3 by name moves nothing");
    assert.equal(season(mean, "burn", { seasonSignedByName: 4 }).id, season(mean, "burn").id, "봉인 takes no lean by name");
  }
  // PROFITABLE SILENCE: 믿음 over its bar on the mean, under it with conditions signed 4 times.
  let rich = null;
  for (let trust = 40; trust <= 70 && !rich; trust += 1) {
    const mean = { trust, legitimacy: 40, capital: 99, humanCost: 0, time: 50, fatigue: 0 };
    if (season(mean, "burn").id !== "profitable-silence" && season(mean, "burn", { seasonSignedTerms: 4 }).id === "profitable-silence") rich = mean;
  }
  assert.ok(rich, "with conditions 4 times, a rich season falls into PROFITABLE SILENCE");
  assert.equal(season(rich, "burn", { seasonSignedTerms: 3 }).id, season(rich, "burn").id, "3 with conditions moves nothing");
});

// 12-04: a week's rule deals no act twist (caseRules.js `caseRuleFor`), so the signature and its lean rest in that season.
test("15-b: a season with a week's rule asks for no signature, writes no `signed` and takes no lean", () => {
  const open = (run) => engine.openCaseRun(run, { caseId: "case44" });
  const plain = open({});
  const weekly = open({ weekRule: "crisis-week" });
  assert.equal(engine.asksToSign(plain), true);
  assert.equal(engine.createRunSummary(plain).signed, "terms", "a plain season: not choosing is conditions");
  assert.equal(engine.asksToSign(weekly), false);
  assert.equal(engine.signCase(weekly, "name"), weekly, "nothing to sign");
  const summary = engine.createRunSummary(weekly);
  assert.equal(summary.weekRule, "crisis-week");
  assert.equal(Object.hasOwn(summary, "signed"), false);
  const tally = readSignTally(["case44", "case46", "case48", "case49"].map((caseId) => ({ gauntlet: engine.createRunSummary(engine.openCaseRun({ weekRule: "crisis-week" }, { caseId })) })));
  assert.deepEqual(tally, { seasonSignedByName: 0, seasonSignedTerms: 0 });
  for (const way of ["witness", "control", "burn"]) assert.equal(readSignLean(way, tally), null);
  const mean = { trust: 70, legitimacy: 60, capital: 50 };
  assert.deepEqual(weighFinale(mean, "witness", tally), weighFinale(mean, "witness"));
});

test("15-b: the act card's nearest ending reads the standing the signatures leaned", () => {
  const mean = { trust: ENDING_THRESHOLDS.oversightTrust - 8, legitimacy: 95, capital: 40, humanCost: 0, time: 50, fatigue: 0 };
  const input = { resources: mean, seasonResources: mean, discoveredClues: clues, log: after("witness"), casesPlayed: 10, seasonWindows: 100, sustainedPressure: 20, seasonReframeRoutes: 0 };
  const near = (signs) => nearestEnding({ ...input, ...signs, endingId: getEndingVariant({ ...input, ...signs }).id });
  const gapOf = (result, key) => result?.gaps?.find((gap) => gap.key === key)?.value ?? 0;
  const plain = near({});
  const named = near({ seasonSignedByName: 4 });
  if (plain?.id === named?.id && plain?.id) assert.equal(gapOf(plain, "trust") - gapOf(named, "trust"), 6, "6 fewer points of 믿음 short");
  else assert.notDeepEqual(named, plain, "the lean moved the nearest ending");
});

test("15-b: the finale's line says what the signatures laid on the last answer, in ko, en and ja", async () => {
  assert.match(describeSignLean({ way: "name", count: 4, key: "trust", delta: 6 }), /4.*믿음.*6/);
  assert.match(describeSignLean({ way: "terms", count: 4, key: "trust", delta: -6 }), /4.*믿음.*6/);
  assert.equal(describeSignLean(null), null);
  const readout = (endingId, finale, signs) => createSeasonStandingReadout({ caseResults: {}, resources: {}, endingId, finale, signs }).endingSigned;
  assert.ok(readout("open-oversight", "witness", { seasonSignedByName: 4 }));
  assert.equal(readout("collapse", "witness", { seasonSignedByName: 4 }), null, "a collapse has no line");
  assert.equal(readout("open-oversight", "witness", { seasonSignedByName: 3 }), null);
  assert.equal(readout("open-oversight", "witness", null), null);
  const { fill } = await import("../../src/locale.js");
  const editions = ["../../src/locales/en/screens", "../../src/locales/ja/screens"];
  const lines = [(await import("../../src/copy/reportLines.js")).default.signLean, ...(await Promise.all(editions.map(async (dir) => (await import(`${dir}/reportLines.js`)).default.signLean)))];
  const edges = [(await import("../../src/copy/edge.js")).default.sign, ...(await Promise.all(editions.map(async (dir) => (await import(`${dir}/edge.js`)).default.sign)))];
  for (const [index, signLean] of lines.entries()) {
    for (const way of ["name", "terms"]) {
      const line = fill(signLean[way], { count: 4, label: "X", particle: "", k: 6 });
      assert.ok(line.includes("4") && line.includes("6") && line.includes("X"), `${index} ${way}`);
      assert.doesNotMatch(line, /[{}]/);
    }
    const panel = fill(edges[index].ending, { name: SIGN_NAME_ENDING, terms: SIGN_TERMS_ENDING, k: SIGN_ENDING_WEIGHT });
    assert.ok(panel.includes(String(SIGN_NAME_ENDING)) && panel.includes(String(SIGN_ENDING_WEIGHT)), `${index} panel`);
    assert.doesNotMatch(panel, /[{}]/);
  }
  const { readFileSync } = await import("node:fs");
  const panel = readFileSync(new URL("../../src/gauntlet/WeekRulePanel.jsx", import.meta.url), "utf8");
  assert.match(panel, /runPlaysThirtyThree\(run\) && <p data-testid="sign-ending">/);
  const screen = readFileSync(new URL("../../src/screens/ResultScreen.jsx", import.meta.url), "utf8");
  assert.match(screen, /data-testid="ending-signed"/);
});

test("RULES_MARK 33: a new season is stamped 33, a season before plays as it was, and a row is rechecked with the table rules before", () => {
  assert.ok(engine.RULES_MARK >= 33);
  const fresh = engine.normalizeRunState(engine.RUN_INITIAL_STATE);
  const old = engine.normalizeRunState({ ...engine.RUN_INITIAL_STATE, rulesMark: 32 });
  assert.ok(fresh.rulesMark >= 33);
  assert.equal(runPlaysThirtyThree(fresh), true);
  assert.equal(runPlaysThirtyThree(old), false);
  assert.equal(engine.createRunSummary(fresh)[engine.RULES_MARK_KEY], engine.RULES_MARK);
  assert.equal(engine.createRunSummary(old)[engine.RULES_MARK_KEY], 32);
  assert.equal(engine.isRankedRulesMark(33), true);
  assert.deepEqual([...getRowRules("case44", {}, 33)].sort(), [...getRowRules("case44", {}, 32)].sort());
  assert.deepEqual([...getRowRules("case44", {}, 32)].sort(), [...getRowRules("case44", {}, 30)].sort());
});

test("15-b: an 8막 signing case writes the way it was signed on its summary in a season of 33, none before or elsewhere", () => {
  const opened = engine.stampCaseOpen(engine.normalizeRunState({ windowIndex: 7 }), { caseId: "case46" });
  assert.equal(engine.asksToSign(opened), true);
  assert.equal(engine.createRunSummary(opened).signed, "terms", "not choosing is conditions");
  assert.equal(engine.createRunSummary(engine.signCase(opened, "name")).signed, "name");
  assert.equal(engine.createRunSummary(engine.signCase(opened, "terms")).signed, "terms");
  assert.equal(engine.createRunSummary({ ...engine.signCase(opened, "name"), windowIndex: 12 }).signed, "name", "still written once the boards are played");
  const before = engine.stampCaseOpen(engine.normalizeRunState({ windowIndex: 7, rulesMark: 32 }), { caseId: "case46" });
  assert.equal("signed" in engine.createRunSummary(engine.signCase(before, "name")), false, "a season begun before 33");
  const rest = engine.stampCaseOpen(engine.normalizeRunState({ windowIndex: 7 }), { caseId: "case45" });
  assert.equal("signed" in engine.createRunSummary(rest), false, "a rest case");
  assert.equal("signed" in engine.createRunSummary(engine.normalizeRunState({})), false, "no case open");
});
