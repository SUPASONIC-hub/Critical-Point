// 18-b (RULES_MARK 36): three 8막 signatures one way lay half the weight four lay (the user's Q18-2b (1) of 2026-12-04).
process.env.RULES_NEXT = "1";
const assert = (await import("node:assert/strict")).default;
const { test } = await import("node:test");
const engine = await import("../../src/gauntlet/gauntletEngine.js");
const {
  RULES_THIRTY_SIX_MARK, runPlaysThirtySix, SIGN_ENDING_WEIGHT, SIGN_HALF_COUNT, SIGN_HALF_WEIGHT, SIGN_NAME_ENDING, SIGN_TERMS_ENDING, signHalfAt, thirtySixByDefault, wantsMarkThirtySix,
} = await import("../../src/gauntlet/nextTableRules.js");
const { getRowRules } = await import("../../src/rankingRecheck.js");
const { leanBySigns, readSignLean, readSignTally, weighFinale } = await import("../../src/seasonStanding.js");
const { getEndingVariant, getSeasonStrain } = await import("../../src/gameLogic.js");
const { nearestEnding } = await import("../../src/nearestEnding.js");

const SIGN_CASES = ["case44", "case46", "case48", "case49"];
const after = (way) => [{ choiceId: `f_after_${way}` }];
const clues = Array.from({ length: 10 }, (_, index) => `c${index}`);
// A season read on its mean standing (as the runtime reads it), with the last answer `way` and the signatures `signs`.
const season = (mean, way, signs = {}) => getEndingVariant({ resources: mean, seasonResources: mean, discoveredClues: clues, log: after(way), casesPlayed: 10, seasonWindows: 100, sustainedPressure: 20, seasonReframeRoutes: 0, ...signs });
// The four cases to sign, closed in a season stamped `mark`, signed as `ways` says (null: never answered).
const rows = (mark, ways) => SIGN_CASES.map((caseId, index) => {
  const open = engine.openCaseRun({ rulesMark: mark }, { caseId });
  return { gauntlet: engine.createRunSummary(ways[index] ? engine.signCase(open, ways[index]) : open) };
});

test("RULES_MARK 36: on by default, off in a script with RULES_MARK36=0, a new season stamped with it", () => {
  assert.equal(RULES_THIRTY_SIX_MARK, 36);
  assert.ok(engine.RULES_MARK >= 36);
  assert.equal(wantsMarkThirtySix({}), true);
  assert.equal(wantsMarkThirtySix({ process: { env: { RULES_MARK36: "0" } } }), false);
  assert.equal(thirtySixByDefault(), true);
  const fresh = engine.normalizeRunState(engine.RUN_INITIAL_STATE);
  assert.ok(fresh.rulesMark >= 36);
  assert.equal(runPlaysThirtySix(fresh), true);
  assert.equal(runPlaysThirtySix({ rulesMark: 35 }), false);
  assert.equal(runPlaysThirtySix({}), true, "a run that says nothing is this page's");
  assert.equal(engine.createRunSummary({ ...fresh, rulesMark: 35 })[engine.RULES_MARK_KEY], 35, "a season begun at 35 writes 35 on its rows to its end");
  assert.equal(engine.isRankedRulesMark(36), true);
  assert.deepEqual([...getRowRules("case44", {}, 36)].sort(), [...getRowRules("case44", {}, 35)].sort(), "36 moves no table rule");
});

test("18-b: the numbers -- three is one short of four, and half its weight", () => {
  assert.deepEqual([SIGN_HALF_COUNT, SIGN_HALF_WEIGHT], [3, 3]);
  assert.equal(SIGN_HALF_COUNT, SIGN_NAME_ENDING - 1);
  assert.equal(SIGN_HALF_COUNT, SIGN_TERMS_ENDING - 1);
  assert.equal(SIGN_HALF_WEIGHT * 2, SIGN_ENDING_WEIGHT);
  assert.equal(signHalfAt(36), true);
  assert.equal(signHalfAt(37), true);
  assert.equal(signHalfAt(35), false);
  assert.equal(signHalfAt(undefined), false, "a row that names no mark is not a row of 36");
  assert.equal(signHalfAt(null), false);
});

test("18-b: the tally says half only when every signed row is of 36; a season begun before is counted as it was", () => {
  assert.deepEqual(readSignTally(rows(36, ["name", "name", "name", "terms"])), { seasonSignedByName: 3, seasonSignedTerms: 1, seasonSignHalf: true });
  assert.deepEqual(readSignTally(rows(36, [null, null, null, null])), { seasonSignedByName: 0, seasonSignedTerms: 4, seasonSignHalf: true }, "not choosing is conditions");
  assert.deepEqual(readSignTally(rows(35, ["name", "name", "name", "terms"])), { seasonSignedByName: 3, seasonSignedTerms: 1 });
  assert.deepEqual(readSignTally(rows(33, ["name", "terms", "terms", "terms"])), { seasonSignedByName: 1, seasonSignedTerms: 3 });
  assert.deepEqual(readSignTally([...rows(36, ["name", "name", "name", "terms"]).slice(0, 3), ...rows(35, ["name", "name", "name", "terms"]).slice(3)]), { seasonSignedByName: 3, seasonSignedTerms: 1 }, "one row of 35 among them: no half");
  assert.deepEqual(readSignTally([]), { seasonSignedByName: 0, seasonSignedTerms: 0 });
  assert.deepEqual(readSignTally([{ gauntlet: { signed: "name" } }, { gauntlet: { signed: "terms" } }, {}, null]), { seasonSignedByName: 1, seasonSignedTerms: 1 }, "rows without a mark");
  // A case that is not one to sign carries no `signed`, and its mark is not asked.
  const other = { gauntlet: engine.createRunSummary(engine.openCaseRun({ rulesMark: 20 }, { caseId: "case10" })) };
  assert.equal(Object.hasOwn(other.gauntlet, "signed"), false);
  assert.deepEqual(readSignTally([other, ...rows(36, ["terms", "terms", "terms", "name"])]), { seasonSignedByName: 1, seasonSignedTerms: 3, seasonSignHalf: true });
  // The season's strain carries it to the ruling.
  const strain = getSeasonStrain(Object.fromEntries(rows(36, ["name", "name", "name", "terms"]).map((row, index) => [SIGN_CASES[index], row])));
  assert.equal(strain.seasonSignedByName, 3);
  assert.equal(strain.seasonSignHalf, true);
  assert.equal(Object.hasOwn(getSeasonStrain(Object.fromEntries(rows(35, ["name", "name", "name", "terms"]).map((row, index) => [SIGN_CASES[index], row]))), "seasonSignHalf"), false);
});

test("18-b: the lean -- 3 by name +3 on the answer's key, 3 with conditions -3 믿음, 4 as before, 2:2 nothing", () => {
  const half = (name, terms) => ({ seasonSignedByName: name, seasonSignedTerms: terms, seasonSignHalf: true });
  assert.deepEqual(readSignLean("witness", half(3, 1)), { way: "name", count: 3, key: "trust", delta: 3 });
  assert.deepEqual(readSignLean("control", half(3, 1)), { way: "name", count: 3, key: "legitimacy", delta: 3 });
  assert.equal(readSignLean("burn", half(3, 1)), null, "봉인 raises no key, and one with conditions takes nothing");
  for (const way of ["witness", "control", "burn"]) assert.deepEqual(readSignLean(way, half(1, 3)), { way: "terms", count: 3, key: "trust", delta: -3 });
  for (const way of ["witness", "control", "burn"]) assert.equal(readSignLean(way, half(2, 2)), null, "2:2");
  assert.deepEqual(readSignLean("witness", half(4, 0)), { way: "name", count: 4, key: "trust", delta: 6 });
  assert.deepEqual(readSignLean("burn", half(0, 4)), { way: "terms", count: 4, key: "trust", delta: -6 });
  assert.equal(readSignLean(null, half(3, 1)), null, "no answer, no lean");
  // Without the season's word (a season begun before 36), three lay nothing.
  assert.equal(readSignLean("witness", { seasonSignedByName: 3, seasonSignedTerms: 1 }), null);
  assert.equal(readSignLean("burn", { seasonSignedByName: 1, seasonSignedTerms: 3 }), null);
  assert.deepEqual(leanBySigns({ trust: 99, legitimacy: 3 }, "witness", half(3, 1)), { trust: 100, legitimacy: 3 }, "held to 100");
  assert.deepEqual(leanBySigns({ trust: 2, legitimacy: 50 }, "burn", half(1, 3)), { trust: 0, legitimacy: 50 }, "held to 0");
  const mean = { trust: 70, legitimacy: 60, capital: 50 };
  assert.equal(weighFinale(mean, "witness", half(3, 1)).trust - weighFinale(mean, "witness").trust, 3);
  assert.equal(weighFinale(mean, "control", half(3, 1)).legitimacy - weighFinale(mean, "control").legitimacy, 3);
  assert.equal(weighFinale(mean, "control", half(1, 3)).trust - weighFinale(mean, "control").trust, -3);
});

test("18-b: three by name reach an ending the answer alone missed in a season of 36, and none in a season of 35", () => {
  const moved = [];
  for (const way of ["witness", "control"]) {
    for (let value = 20; value <= 95; value += 1) {
      const key = way === "witness" ? "trust" : "legitimacy";
      const mean = { trust: 50, legitimacy: 50, capital: 40, humanCost: 0, time: 50, fatigue: 0, [key]: value };
      if (season(mean, way).id !== season(mean, way, { seasonSignedByName: 3, seasonSignedTerms: 1, seasonSignHalf: true }).id) moved.push([way, mean]);
    }
  }
  assert.ok(moved.length > 0, "by name 3 times in a season of 36, the last answer's key reaches an ending it missed");
  for (const [way, mean] of moved) {
    assert.equal(season(mean, way, { seasonSignedByName: 3, seasonSignedTerms: 1 }).id, season(mean, way).id, "a season before 36: 3 by name moves nothing");
    assert.equal(season(mean, way, { seasonSignedByName: 2, seasonSignedTerms: 2, seasonSignHalf: true }).id, season(mean, way).id, "2:2 moves nothing");
  }
  // The act card's nearest ending reads the same standing.
  const [way, mean] = moved[0];
  const input = { endingId: season(mean, way).id, resources: mean, seasonResources: mean, discoveredClues: clues, log: after(way), casesPlayed: 10, seasonWindows: 100 };
  assert.notDeepEqual(nearestEnding({ ...input, seasonSignedByName: 3, seasonSignedTerms: 1, seasonSignHalf: true }), nearestEnding({ ...input, seasonSignedByName: 3, seasonSignedTerms: 1 }));
});

// Q-가 「서명 꼭 고르게」 (the owner's Q-36 (1) of 2026-12-07): the page's gate and the panel's counts in a season of 36.
const { mustSign } = await import("../../src/gauntlet/signMust.js");
const { readFileSync } = await import("node:fs");
const { isSignChosen, readSignCount, signCountBlanks, signHalfBlanks } = await import("../../src/gauntlet/signCount.js");
const { describeSignCount } = await import("../../src/seasonNotes.js");
const edgeCopy = (await import("../../src/copy/edge.js")).default;
const reportLinesCopy = (await import("../../src/copy/reportLines.js")).default;
const { fill } = await import("../../src/locale.js");

test("Q-가: a season of 36 must sign a case that asks before its first table; a season before, or a case signed, need not", () => {
  const open = (mark, caseId = "case44") => engine.openCaseRun({ rulesMark: mark }, { caseId });
  assert.equal(mustSign(open(36)), true);
  assert.equal(mustSign(engine.signCase(open(36), "terms")), false, "conditions chosen is chosen");
  assert.equal(mustSign(engine.signCase(open(36), "name")), false);
  assert.equal(mustSign(open(35)), false, "a season begun before 36 asks as it did");
  assert.equal(mustSign(open(36, "case10")), false, "a case that does not ask");
  assert.equal(mustSign(engine.openCaseRun({ rulesMark: 36, weekRule: "crisis-week" }, { caseId: "case44" })), false, "a week's rule deals no signature");
  assert.equal(mustSign(null), false);
  // The engine still reads a case nobody signed as conditions.
  assert.equal(engine.createRunSummary(open(36)).signed, "terms");
  assert.equal(isSignChosen({ signed: "name" }), true);
  assert.equal(isSignChosen({ signed: "terms" }), true);
  assert.equal(isSignChosen({}), false);
  assert.equal(isSignChosen({ signed: "toString" }), false);
  assert.equal(isSignChosen(null), false);
});

test("Q-가 + 18-a: a week's season of the third edition is asked under 36 as any season is; one stamped 35 keeps the panel it had", () => {
  const weekly = (mark, weekEdition) => engine.openCaseRun({ rulesMark: mark, weekRule: "crisis-week", ...(weekEdition ? { weekEdition } : {}) }, { caseId: "case44" });
  assert.equal(engine.asksToSign(weekly(36, 3)), true);
  assert.equal(mustSign(weekly(36, 3)), true);
  assert.equal(mustSign(engine.signCase(weekly(36, 3), "name")), false);
  assert.equal(mustSign(weekly(36, 2)), false, "an edition before the third deals no signature");
  assert.equal(engine.asksToSign(weekly(35, 3)), true);
  assert.equal(mustSign(weekly(35, 3)), false, "asked, with conditions pressed from the start");
  // Its rows carry the mark, so three count for half there too.
  const signed = ["name", "name", "name", "terms"].map((way, index) => ({ gauntlet: engine.createRunSummary(engine.signCase(engine.openCaseRun({ rulesMark: 36, weekRule: "crisis-week", weekEdition: 3 }, { caseId: SIGN_CASES[index] }), way)) }));
  assert.deepEqual(readSignTally(signed), { seasonSignedByName: 3, seasonSignedTerms: 1, seasonSignHalf: true });
  const panel = readFileSync(new URL("../../src/gauntlet/SignAskThirtySix.jsx", import.meta.url), "utf8");
  assert.ok(panel.includes('run.weekRule ? <p id="gx-sign-name-wall" data-testid="sign-week-board">'), "the week's line stands where the wall's does");
  assert.ok(readFileSync(new URL("../../src/gauntlet/WeekRulePanel.jsx", import.meta.url), "utf8").includes("if (runPlaysThirtySix(run)) return <SignAskThirtySix "));
});

test("Q-가 + 18-b: the count leaves an unsigned open case out, says half off rows of 36, and the lines carry the half's numbers as blanks", () => {
  const stored = Object.fromEntries(rows(36, ["name", "terms", "name", "terms"]).slice(0, 2).map((row, index) => [SIGN_CASES[index], row]));
  const run = { open: { caseId: "case48" } };
  assert.deepEqual(readSignCount(stored, run, true), { name: 1, terms: 1, half: true }, "not chosen yet: not counted");
  assert.deepEqual(readSignCount(stored, run), { name: 1, terms: 2, half: true }, "the engine's reading: conditions");
  assert.deepEqual(readSignCount(stored, { open: { caseId: "case48", signed: "name" } }, false), { name: 2, terms: 1, half: true });
  assert.deepEqual(readSignCount(Object.fromEntries(rows(35, ["name", "terms", "name", "terms"]).slice(0, 2).map((row, index) => [SIGN_CASES[index], row]))), { name: 1, terms: 1 }, "rows of 35: no half");
  assert.deepEqual(signHalfBlanks({ name: 2, terms: 1, half: true }), { ...signCountBlanks({ name: 2, terms: 1 }), half: SIGN_HALF_COUNT, h: SIGN_HALF_WEIGHT });
  // The report of a signed case in a season of 36 reads the half beside the full weight.
  const line = describeSignCount({ caseId: "case46", caseResults: stored });
  assert.equal(line.text, fill(reportLinesCopy.signCount.textHalf, signHalfBlanks({ name: 1, terms: 1 })));
  assert.match(line.text, /3/);
  const old = Object.fromEntries(rows(35, ["name", "terms", "name", "terms"]).slice(0, 2).map((row, index) => [SIGN_CASES[index], row]));
  assert.equal(describeSignCount({ caseId: "case46", caseResults: old }).text, fill(reportLinesCopy.signCount.text, signCountBlanks({ name: 1, terms: 1 })));
  for (const key of ["ruleFull", "ruleHalf", "meterName", "meterTerms"]) assert.doesNotMatch(edgeCopy.sign[key], /[3-9]/, `${key}: RULES_MARK 36's numbers are blanks`);
  assert.match(edgeCopy.sign.ruleHalf, /{half}.*{h}/);
  assert.match(edgeCopy.sign.questionMust, /골라야/);
});
