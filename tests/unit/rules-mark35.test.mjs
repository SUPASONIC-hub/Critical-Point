import assert from "node:assert/strict";
import test from "node:test";
import * as engine from "../../src/gauntlet/gauntletEngine.js";
import {
  halveSkilledHarm, RULES_THIRTY_FIVE_MARK, runPlaysThirtyFive, SKILL_HARM_QUARTER, SKILL_HARM_SHARE, SKILL_HARM_SHARE_THIRTY_FIVE, skillHarmShareAt, skillHarmShareFor,
  thirtyFiveByDefault, wantsMarkThirtyFive,
} from "../../src/gauntlet/nextTableRules.js";
import { readNextHeatThreshold } from "../../src/gauntlet/nextThreshold.js";
import { ALL_RULES } from "../../src/gauntlet/tableUnlocks.js";
import { fill } from "../../src/locale.js";
import { getRowRules } from "../../src/rankingRecheck.js";
import { applySceneEffect } from "../../src/sceneEffect.js";
import { recheckCaseSettlement } from "../../src/settlementRecheck.js";

// 17-d (RULES_MARK 35): a table cashed at ×64 or more leaves an eighth of its 사람 피해, not a quarter.

test("RULES_MARK 35: on by default, off in a script with RULES_MARK35=0, a new season stamped with it", () => {
  assert.equal(RULES_THIRTY_FIVE_MARK, 35);
  assert.ok(engine.RULES_MARK >= 35);
  assert.equal(wantsMarkThirtyFive({}), true);
  assert.equal(wantsMarkThirtyFive({ process: { env: { RULES_MARK35: "0" } } }), false);
  assert.equal(thirtyFiveByDefault(), true);
  const fresh = engine.normalizeRunState(engine.RUN_INITIAL_STATE);
  assert.ok(fresh.rulesMark >= 35);
  assert.equal(runPlaysThirtyFive(fresh), true);
  assert.equal(runPlaysThirtyFive({ rulesMark: 34 }), false);
  assert.equal(runPlaysThirtyFive({}), true, "a run that says nothing is this page's");
  assert.equal(engine.createRunSummary({ ...fresh, rulesMark: 34 })[engine.RULES_MARK_KEY], 34, "a season begun at 34 writes 34 on its rows to its end");
});

test("17-d: the share is the season's: an eighth from 35, a quarter in a season stamped 34 or before", () => {
  assert.equal(SKILL_HARM_SHARE, 4);
  assert.equal(SKILL_HARM_SHARE_THIRTY_FIVE, 8);
  assert.equal(skillHarmShareFor({ rulesMark: 35 }), 8);
  assert.equal(skillHarmShareFor({ rulesMark: 34 }), 4);
  assert.equal(skillHarmShareFor({ rulesMark: 16 }), 4);
  assert.equal(skillHarmShareFor(undefined), 8, "no run: as this page plays");
  assert.equal(skillHarmShareAt(35), 8);
  assert.equal(skillHarmShareAt(34), 4);
  assert.equal(skillHarmShareAt(undefined), 8);
  assert.equal(skillHarmShareAt(null), 8);
  const effect = { humanCost: 17, capital: 4 };
  assert.deepEqual(halveSkilledHarm(effect, SKILL_HARM_QUARTER, true, 8), { humanCost: 2, capital: 4 });
  assert.deepEqual(halveSkilledHarm(effect, SKILL_HARM_QUARTER, true, 4), { humanCost: 4, capital: 4 });
  assert.deepEqual(halveSkilledHarm(effect, SKILL_HARM_QUARTER, true), { humanCost: 4, capital: 4 }, "no share named: G48's quarter");
  assert.deepEqual(halveSkilledHarm(effect, SKILL_HARM_QUARTER - 1, true, 8), { humanCost: 8, capital: 4 }, "×32 to ×63 still half");
  assert.deepEqual(halveSkilledHarm(effect, SKILL_HARM_QUARTER, false, 8), { humanCost: 8, capital: 4 }, "without G48 (a story season): half");
  assert.deepEqual(halveSkilledHarm({ humanCost: 7 }, 128, true, 8), { humanCost: 0 }, "under 8 an eighth leaves none");
});

const START = { time: 72, capital: 60, trust: 60, legitimacy: 60, humanCost: 0, fatigue: 0 };

test("17-d: a scene pays by the run's stamp; a story season keeps the half under any stamp", () => {
  const paid = (run, story = false, multiplier = 64) => applySceneEffect(START, { humanCost: 16 }, multiplier, undefined, story, run);
  assert.equal(paid({ rulesMark: 35 }).effect.humanCost, 2);
  assert.equal(paid({ rulesMark: 35 }).resources.humanCost, 2);
  assert.equal(paid({ rulesMark: 34 }).effect.humanCost, 4);
  assert.equal(paid(undefined).effect.humanCost, 2, "no run: this page's");
  assert.equal(paid({ rulesMark: 35 }, true).effect.humanCost, 8);
  assert.equal(paid({ rulesMark: 35 }, false, 63).effect.humanCost, 8);
  assert.equal(paid({ rulesMark: 35 }, false, 0).effect.humanCost, 16, "a bust pays all of it");
});

test("17-d: the recheck reads each row's own mark: a row of 34 is held to the quarter, one of 35 to the eighth", () => {
  const row = (mark, harm) => {
    const effect = { humanCost: harm, trust: 1 };
    const entry = {
      nodeId: "no-such-scene", choiceId: "none", resourcesBefore: START, resourcesAfter: applySceneEffect(START, effect, null).resources,
      effect, riskRewardEffect: { humanCost: 16, trust: 1 }, threshold: { busted: false, potMultiplier: 64 },
    };
    return { case_id: "case10", summary: {}, decision_log: [entry], dynamics: { [engine.RULES_MARK_KEY]: mark } };
  };
  const paidBreaks = (result) => result.breaks.filter((found) => found.field === "effect" || found.field === "resourcesAfter");
  assert.deepEqual(paidBreaks(recheckCaseSettlement(row(35, 2))), []);
  assert.deepEqual(paidBreaks(recheckCaseSettlement(row(34, 4))), []);
  assert.deepEqual(paidBreaks(recheckCaseSettlement(row(16, 4))), []);
  assert.deepEqual(paidBreaks(recheckCaseSettlement(row(34, 2))), [{ entry: 0, field: "effect", expected: { humanCost: 4, trust: 1 }, found: { humanCost: 2, trust: 1 } }], "an eighth claimed in a season of 34 is a break");
  assert.deepEqual(paidBreaks(recheckCaseSettlement(row(35, 4))), [{ entry: 0, field: "effect", expected: { humanCost: 2, trust: 1 }, found: { humanCost: 4, trust: 1 } }]);
  // A story entry keeps the half under either mark.
  const story = (mark) => { const made = row(mark, 8); made.decision_log[0].assistStory = true; return made; };
  assert.deepEqual(paidBreaks(recheckCaseSettlement(story(35))), []);
  assert.deepEqual(paidBreaks(recheckCaseSettlement(story(34))), []);
  // No rule set moves at 35: a row of 34 and one of 35 are played again under the same table rules.
  assert.deepEqual([...getRowRules("case10", {}, 35)].sort(), [...getRowRules("case10", {}, 34)].sort());
});

test("17-d: the card's line and the next threshold name the season's share in three languages, with no digit of it written in", async () => {
  const editions = await Promise.all(["../../src/copy/table.js", "../../src/locales/en/screens/table.js", "../../src/locales/ja/screens/table.js"].map(async (file) => (await import(file)).default));
  for (const copy of editions) {
    for (const line of [copy.hand.quarterHarm, copy.threshold.short.harmQuarter, copy.threshold.long.harmQuarter]) {
      assert.match(line, /\{share\}/);
      assert.doesNotMatch(line.replace("1/2", ""), /[48]/, line);
      assert.notEqual(fill(line, { at: 32, quarter: 64, share: 8 }), fill(line, { at: 32, quarter: 64, share: 4 }));
      assert.doesNotMatch(fill(line, { at: 32, quarter: 64, share: 8 }), /\{/);
    }
  }
  const ko = editions[0];
  assert.equal(fill(ko.hand.quarterHarm, { at: 32, quarter: 64, share: 8 }), "×32 이상 확정하면 사람 피해 절반, ×64 이상이면 1/8");
  assert.equal(fill(ko.hand.quarterHarm, { at: 32, quarter: 64, share: 4 }), "×32 이상 확정하면 사람 피해 절반, ×64 이상이면 1/4");
  // The flag under the heat bar: past ×32, the ×64 line is next for a card that harms people.
  const next = (run) => readNextHeatThreshold({ gauge: 60, rules: ALL_RULES, run, win: {}, card: { effect: { humanCost: 4 } } });
  assert.deepEqual(next({ rulesMark: 35 }).ids, ["harmQuarter"]);
  assert.equal(next({ rulesMark: 35 }).short, "피해 1/8");
  assert.equal(next({ rulesMark: 35 }).long, "사람 피해 1/8");
  assert.equal(next({ rulesMark: 34 }).short, "피해 1/4");
  assert.equal(next({ rulesMark: 34 }).long, "사람 피해 1/4");
  assert.equal(next(null).short, "피해 1/8", "no run: this page's");
});
