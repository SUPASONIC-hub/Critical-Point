import assert from "node:assert/strict";
import test from "node:test";
import * as engine from "../../src/gauntlet/gauntletEngine.js";
import { ENDING_TWIST_ORDERS, getEndingTwistActs, getTwistShuffle, TWIST_SHUFFLE_GROUPS } from "../../src/gauntlet/actTwists.js";
import { caseRuleFor, isTwistMoved, readTwistShuffle } from "../../src/gauntlet/caseRules.js";
import { RULES_THIRTY_FOUR_MARK, runPlaysThirtyFour, wantsMarkThirtyFour } from "../../src/gauntlet/nextTableRules.js";
import { ENDING_NAMES } from "../../src/runtimeSystems.js";
import { getTwistEcho } from "../../src/state/runState.js";

// 15-d (RULES_MARK 34): the last season's ending places one group of a NEW GAME+ season's act twists.

test("RULES_MARK 34: on by default, off in a script with RULES_MARK34=0, a new season stamped with it", () => {
  assert.equal(RULES_THIRTY_FOUR_MARK, 34);
  assert.ok(engine.RULES_MARK >= 34);
  assert.equal(wantsMarkThirtyFour({}), true);
  assert.equal(wantsMarkThirtyFour({ process: { env: { RULES_MARK34: "0" } } }), false);
  const fresh = engine.normalizeRunState(engine.RUN_INITIAL_STATE);
  assert.ok(fresh.rulesMark >= 34);
  assert.equal(runPlaysThirtyFour(fresh), true);
  assert.equal(runPlaysThirtyFour({ rulesMark: 33 }), false);
  assert.equal(runPlaysThirtyFour({}), true, "a run that says nothing is this page's");
});

test("15-d: every one of the nine endings places one group, always moving at least one twist, inside its group", () => {
  assert.deepEqual(Object.keys(ENDING_TWIST_ORDERS).sort(), Object.keys(ENDING_NAMES).sort());
  for (const [ending, groups] of Object.entries(ENDING_TWIST_ORDERS)) {
    assert.ok(Object.hasOwn(groups, "0"), `${ending}: every ending moves 3·5·7막 (1·2막 or 4·6막 alone moved too little)`);
    for (const [group, order] of Object.entries(groups)) {
      assert.deepEqual([...order].sort(), [...TWIST_SHUFFLE_GROUPS[group]].sort(), `${ending}: a reordering of its group`);
      assert.ok(order.some((twist, at) => twist !== TWIST_SHUFFLE_GROUPS[group][at]), `${ending}: moves a twist`);
    }
    assert.ok(getEndingTwistActs(ending).length >= 2, ending);
  }
  assert.deepEqual(getEndingTwistActs("collapse"), [1, 2, 3, 7]);
  assert.deepEqual(getEndingTwistActs("open-oversight"), [3, 4, 5, 6, 7]);
  assert.deepEqual(getEndingTwistActs("evidence-reform"), [3, 7]);
  assert.deepEqual(getEndingTwistActs("cold-justice"), [3, 5, 7]);
  assert.deepEqual(getEndingTwistActs("profitable-silence"), [5, 7]);
  assert.deepEqual(getEndingTwistActs("nope"), []);
  assert.deepEqual(getEndingTwistActs(null), []);
});

test("15-d: the ending lays its group; the other groups are the seed's; no ending is G36's shuffle as it was", () => {
  for (const seed of ["run-1", "run-2", "a", "ng:veteran:7"]) {
    assert.equal(getTwistShuffle(seed, null), getTwistShuffle(seed), "no ending: the same places");
    assert.equal(getTwistShuffle(seed, "nope"), getTwistShuffle(seed), "an unknown ending: the same places");
    for (const [ending, groups] of Object.entries(ENDING_TWIST_ORDERS)) {
      const shuffle = getTwistShuffle(seed, ending);
      for (const [group, order] of Object.entries(groups)) TWIST_SHUFFLE_GROUPS[group].forEach((slot, at) => assert.equal(shuffle[slot] ?? slot, order[at], `${seed} ${ending} ${slot}`));
      assert.ok(!Object.hasOwn(shuffle, "signedByName"), "8막 stays");
      for (const [slot, twist] of Object.entries(shuffle)) assert.ok(TWIST_SHUFFLE_GROUPS.some((members) => members.includes(slot) && members.includes(twist)));
    }
  }
  // The other groups as the seed draws them on its first attempt.
  const seeds = Array.from({ length: 40 }, (_, index) => `run-${index}`);
  assert.ok(new Set(seeds.map((seed) => JSON.stringify(getTwistShuffle(seed, "evidence-reform")))).size >= 4, "seasons after the same ending still differ");
  assert.equal(new Set(seeds.map((seed) => JSON.stringify(getTwistShuffle(seed, "collapse")))).size, 2, "collapse places two groups: 4·6막 is the seed's");
});

test("15-d: a NEW GAME+ run reads its last ending under 34 only; a first season and a season of 30 keep their places", () => {
  const veteran = { veteran: true, twistSeed: "run-1", lastEnding: "collapse" };
  assert.equal(readTwistShuffle(veteran), getTwistShuffle("run-1", "collapse"));
  assert.equal(readTwistShuffle({ ...veteran, rulesMark: 27 }), getTwistShuffle("run-1"), "a season begun before 34: G36's");
  assert.equal(readTwistShuffle({ ...veteran, veteran: false }), null, "a first season: none");
  assert.equal(caseRuleFor("case05", veteran), "lateBill", "collapse: 뒤늦은 청구서 in 1막");
  assert.equal(caseRuleFor("case10", veteran), "passedDown");
  assert.equal(isTwistMoved("case05", veteran), true);
  assert.equal(caseRuleFor("case05", { twistSeed: "run-1", lastEnding: "collapse" }), "passedDown", "a first season keeps the places");
  // 12-04: a season with a week's rule deals no act twist, so the last ending has none to place (34 rests there).
  for (const caseId of ["case05", "case10", "case13", "case44"]) assert.equal(caseRuleFor(caseId, { ...veteran, weekRule: "crisis-week" }), null, caseId);
  assert.equal(isTwistMoved("case05", { ...veteran, weekRule: "crisis-week" }), false);
  // The run keeps the ending only when it is NEW GAME+'s, and only an id.
  assert.equal(engine.normalizeRunState({ veteran: true, twistSeed: "s", lastEnding: "open-question" }).lastEnding, "open-question");
  assert.equal(engine.normalizeRunState({ twistSeed: "s", lastEnding: "open-question" }).lastEnding, undefined);
  assert.equal(engine.normalizeRunState({ veteran: true, lastEnding: "<b>" }).lastEnding, undefined);
  assert.equal(engine.normalizeRunState(engine.RUN_INITIAL_STATE).lastEnding, undefined, "a first season's save is as it was");
});

test("15-d: the opening echo says which acts the last ending moved, after the ruling's line", () => {
  assert.equal(getTwistEcho("collapse"), `지난 시즌 결말 「${ENDING_NAMES.collapse}」에 따라 이번 시즌은 1·2·3·7막의 판이 자리를 바꿉니다.`);
  assert.equal(getTwistEcho("open-question"), `지난 시즌 결말 「${ENDING_NAMES["open-question"]}」에 따라 이번 시즌은 3·4·5·6·7막의 판이 자리를 바꿉니다.`);
  assert.equal(getTwistEcho("evidence-reform"), `지난 시즌 결말 「${ENDING_NAMES["evidence-reform"]}」에 따라 이번 시즌은 3·7막의 판이 자리를 바꿉니다.`);
  assert.equal(getTwistEcho("cold-justice"), `지난 시즌 결말 「${ENDING_NAMES["cold-justice"]}」에 따라 이번 시즌은 3·5·7막의 판이 자리를 바꿉니다.`);
  assert.equal(getTwistEcho("nope"), null);
  assert.equal(getTwistEcho(null), null);
});

test("15-d: a NEW GAME+ season's twist seed and last ending go on past a close under 34; before 34 they were left at the first close", () => {
  const settle = (rulesMark) => {
    const run = engine.openCaseRun(engine.normalizeRunState({ ...engine.RUN_INITIAL_STATE, rulesMark, veteran: true, twistSeed: "run-1", lastEnding: "collapse" }), { caseId: "case05" });
    const window = { ...engine.createWindow({ schema: engine.getTableSchema(run), seed: "x" }), status: "cashed", cause: "cash" };
    return engine.resolveWindow({ run, window, card: null }).nextRun;
  };
  const kept = settle(34);
  assert.equal(kept.twistSeed, "run-1");
  assert.equal(kept.lastEnding, "collapse");
  assert.equal(caseRuleFor("case05", engine.openCaseRun(kept, { caseId: "case05" })), "lateBill", "the next window is dealt in the moved place too");
  const before = settle(30);
  assert.equal(before.twistSeed, undefined, "a season begun before 34 plays as it did");
  const plain = engine.openCaseRun(engine.normalizeRunState(engine.RUN_INITIAL_STATE), { caseId: "case05" });
  const window = { ...engine.createWindow({ schema: engine.getTableSchema(plain), seed: "x" }), status: "cashed", cause: "cash" };
  assert.equal(engine.resolveWindow({ run: plain, window, card: null }).nextRun.twistSeed, undefined, "a first season has none");
});
