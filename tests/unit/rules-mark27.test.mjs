import assert from "node:assert/strict";
import test from "node:test";
import { CASE_SEQUENCE } from "../../src/gameCases.js";
import { ENDING_THRESHOLDS, getEndingVariant, getSeasonStrain } from "../../src/gameLogic.js";
import { createRunSummary, normalizeRunState, RULES_MARK, RULES_MARK_KEY, RUN_INITIAL_STATE } from "../../src/gauntlet/gauntletEngine.js";
import { narrowsStoryGates, RULES_TWENTY_SEVEN_MARK, STORY_COLD_GAP_NARROW, STORY_PACT_GAP, wantsMarkTwentySeven } from "../../src/gauntlet/nextTableRules.js";
import { nearestEnding } from "../../src/nearestEnding.js";
import { getRowRules } from "../../src/rankingRecheck.js";
import { getStoryGap, seasonNarrowsStoryGates } from "../../src/seasonStanding.js";

// 14-d (RULES_MARK 27): a story season's COLD JUSTICE gap 6 -> 4 and FIELD PACT gap 15 -> 12; a table season as it was.
const CASES = CASE_SEQUENCE.length;
const season = ({ trust, legitimacy, answer = "witness", ...rest }) => ({
  resources: { trust, legitimacy, capital: 90, humanCost: 0 },
  discoveredClues: [],
  log: [{ nodeId: "f_aftershock", choiceId: `f_after_${answer}` }],
  casesPlayed: CASES,
  seasonWindows: 100,
  seasonBusts: 0,
  sustainedPressure: 20,
  seasonReframeRoutes: 0,
  ...rest,
});

test("RULES_MARK 27: on by default, off in a script with RULES_MARK27=0, a new season stamped with it, no table rule moved", () => {
  assert.equal(RULES_TWENTY_SEVEN_MARK, 27);
  assert.ok(RULES_MARK >= 27);
  assert.equal(wantsMarkTwentySeven({}), true);
  assert.equal(wantsMarkTwentySeven({ process: { env: { RULES_MARK27: "0" } } }), false);
  const fresh = normalizeRunState(RUN_INITIAL_STATE);
  assert.ok(fresh.rulesMark >= 27);
  assert.ok(createRunSummary(fresh)[RULES_MARK_KEY] >= 27);
  assert.equal(createRunSummary(normalizeRunState({ ...RUN_INITIAL_STATE, rulesMark: 25 }))[RULES_MARK_KEY], 25, "a season begun at 25 keeps its rows at 25");
  // No table rule moves: a row of 27 is rechecked on the rule set of one of 25.
  assert.deepEqual([...getRowRules("case40", {}, 27)].sort(), [...getRowRules("case40", {}, 25)].sort());
});

test("14-d: the gaps, and which seasons are ruled on them", () => {
  assert.equal(STORY_COLD_GAP_NARROW, 4);
  assert.equal(STORY_PACT_GAP, 12);
  assert.equal(ENDING_THRESHOLDS.storyColdGap, 6, "G37's story cold gap stays for a season begun before 27");
  assert.equal(ENDING_THRESHOLDS.pactGap, 15, "the table's pact gap stays");
  assert.equal(getStoryGap("cold", true, 6), 4);
  assert.equal(getStoryGap("pact", true, 15), 12);
  assert.equal(getStoryGap("cold", false, 6), 6);
  assert.equal(getStoryGap("pact", false, 15), 15);
  for (const mark of [24, 26, 26.9]) assert.equal(narrowsStoryGates(mark), false, `mark ${mark}`);
  for (const mark of [27, 28, null, undefined]) assert.equal(narrowsStoryGates(mark), true, `mark ${mark}`);
  assert.equal(seasonNarrowsStoryGates([{ gauntlet: { tableRules: 27 } }, { gauntlet: { tableRules: 25 } }]), false, "a season with a row of 25 keeps its gates");
  assert.equal(seasonNarrowsStoryGates([{ gauntlet: { tableRules: 27 } }]), true);
  const summary = (mark) => ({ finalHumanCost: 0, finalResources: { trust: 50 }, assistStory: true, gauntlet: { tableRules: mark } });
  assert.equal(getSeasonStrain({ case01: summary(27) }).storyNarrow, true);
  assert.equal(getSeasonStrain({ case01: summary(25) }).storyNarrow, false);
});

test("14-d: a story season closes on COLD JUSTICE at 공정함 4 over 믿음 and FIELD PACT at 믿음 12 over 공정함; a table season does not", () => {
  const cold = season({ trust: 80, legitimacy: 92, answer: "burn" }); // 12 under 공정함 88+ (COLD_LEGITIMACY 85 after 유지비): gap 12 rules everywhere
  assert.equal(getEndingVariant(cold).id, "cold-justice");
  const four = season({ trust: 84, legitimacy: 88, answer: "burn" });
  assert.equal(getEndingVariant(four).id, "quiet-cover", "the table's gap is 12");
  assert.equal(getEndingVariant({ ...four, storySeason: true, storyNarrow: false }).id, "quiet-cover", "before 27: the story gap is 6");
  assert.equal(getEndingVariant({ ...four, storySeason: true, storyNarrow: true }).id, "cold-justice");
  const pact = season({ trust: 72, legitimacy: 60 }); // 믿음 12 over 공정함
  assert.notEqual(getEndingVariant(pact).id, "field-pact", "the table's pact gap is 15");
  assert.notEqual(getEndingVariant({ ...pact, storySeason: true, storyNarrow: false }).id, "field-pact");
  assert.equal(getEndingVariant({ ...pact, storySeason: true, storyNarrow: true }).id, "field-pact");
  assert.equal(getEndingVariant({ ...season({ trust: 71, legitimacy: 60 }), storySeason: true, storyNarrow: true }).id === "field-pact", false, "11 is short of 12");
});

test("14-d: the finale's nearest line reads the story season's own gaps", () => {
  const gapOf = (result, key) => result?.gaps.find((gap) => gap.key === key)?.value ?? 0;
  const at = { ...season({ trust: 80, legitimacy: 83 }), endingId: "evidence-reform" };
  assert.equal(gapOf(nearestEnding({ ...at, storySeason: true, storyNarrow: true }), "coldGap"), 1, "4 - 3");
  assert.equal(gapOf(nearestEnding({ ...at, storySeason: true, storyNarrow: false }), "coldGap"), 3, "6 - 3");
});
