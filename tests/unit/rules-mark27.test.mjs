import assert from "node:assert/strict";
import test from "node:test";
import { createRunSummary, getTableSchema, normalizeRunState, openCaseRun, RULES_MARK, RULES_MARK_KEY, RUN_INITIAL_STATE } from "../../src/gauntlet/gauntletEngine.js";
import { RULES_TWENTY_SEVEN_MARK, runPlaysTwentySeven, wantsMarkTwentySeven } from "../../src/gauntlet/nextTableRules.js";
import { getStoryTilt, listStoryTilt, readStoryTilt, TILT_CLOCK, TILT_CLOCK_SHORT, TILT_TELL, TILT_TELL_HEAVY } from "../../src/gauntlet/storyTilt.js";
import { getRowRules } from "../../src/rankingRecheck.js";

// 13-c (RULES_MARK 27): G31's story tilt costs more at its hard ends.
const NEUTRAL = { fatigue: 18, time: 68, legitimacy: 52 };
const TIRED = { ...NEUTRAL, fatigue: 30, time: 60 };
const open = (resources, extra = {}) => openCaseRun(extra, { caseId: "case05", resources });

test("RULES_MARK 27: on by default, off in a script with RULES_MARK27=0, a new season stamped with it, no rule set moved", () => {
  assert.equal(RULES_TWENTY_SEVEN_MARK, 27);
  assert.equal(RULES_MARK, 27);
  assert.equal(wantsMarkTwentySeven({}), true);
  assert.equal(wantsMarkTwentySeven({ process: { env: { RULES_MARK27: "0" } } }), false);
  const fresh = normalizeRunState(RUN_INITIAL_STATE);
  assert.equal(fresh.rulesMark, 27);
  assert.equal(createRunSummary(fresh)[RULES_MARK_KEY], 27);
  assert.equal(createRunSummary(normalizeRunState({ ...RUN_INITIAL_STATE, rulesMark: 26 }))[RULES_MARK_KEY], 26, "a season begun at 26 keeps its rows at 26");
  // The tilt rides on the board: a row of 27 is rechecked on the same rule set as one of 26.
  assert.deepEqual([...getRowRules("case05", {}, 27)].sort(), [...getRowRules("case05", {}, 26)].sort());
});

test("13-c: the tired end lies by 24 and the hurried end is 4 seconds shorter; the easy ends stay", () => {
  assert.equal(TILT_TELL_HEAVY, 24);
  assert.equal(TILT_CLOCK_SHORT, 4);
  assert.deepEqual(readStoryTilt(TIRED, true), { fatigue: "high", tellError: 24, time: "low", clock: -4 });
  assert.deepEqual(readStoryTilt(TIRED), { fatigue: "high", tellError: TILT_TELL.high, time: "low", clock: -TILT_CLOCK }, "before 27");
  assert.deepEqual(readStoryTilt({ ...NEUTRAL, fatigue: 10, time: 72 }, true), { fatigue: "low", tellError: TILT_TELL.low, time: "high", clock: TILT_CLOCK });
});

test("13-c: a season begun at 27 plays the heavier tilt on its board, one begun at 26 the old one to its end", () => {
  const plain = getTableSchema(open(NEUTRAL));
  const now = open(TIRED);
  const before = open(TIRED, { rulesMark: 26 });
  assert.equal(runPlaysTwentySeven(now), true);
  assert.equal(runPlaysTwentySeven(before), false);
  assert.equal(runPlaysTwentySeven({}), true, "a run that says nothing is this page's");
  assert.equal(getTableSchema(now).tellError, TILT_TELL_HEAVY);
  assert.equal(getTableSchema(now).seconds, plain.seconds - TILT_CLOCK_SHORT);
  assert.equal(getTableSchema(before).tellError, TILT_TELL.high);
  assert.equal(getTableSchema(before).seconds, plain.seconds - TILT_CLOCK);
  assert.equal(getStoryTilt(open(TIRED, { story: true })), null, "never in story mode");
});

test("13-c: the briefing says the board's own numbers (one copy key, three languages)", () => {
  const line = (run) => Object.fromEntries(listStoryTilt(run));
  assert.deepEqual(line(open(TIRED)).fatigueHigh, { value: 30, error: 24 });
  assert.deepEqual(line(open(TIRED)).timeLow, { value: 60, seconds: 4 });
  assert.deepEqual(line(open(TIRED, { rulesMark: 26 })).timeLow, { value: 60, seconds: 2 });
  assert.deepEqual(line(open({ ...NEUTRAL, time: 72 })).timeHigh, { value: 72, seconds: TILT_CLOCK });
});
