import assert from "node:assert/strict";
import { test } from "node:test";

import actCardCopy from "../../src/copy/actCard.js";
import seasonEndCopy from "../../src/copy/seasonEnd.js";
import enScreens from "../../src/locales/en/screens/index.js";
import jaScreens from "../../src/locales/ja/screens/index.js";
import { ENDING_TWIST_ORDERS, getEndingTwistActs, getTwistShuffle, ALL_ACT_TWIST_RULES } from "../../src/gauntlet/actTwists.js";
import { describeMovedAct, readMovedAct } from "../../src/gauntlet/movedAct.js";

// 게임성 17차 17-e (12-04): the act card of an act the last ending moved says so. Display only.

const ACTS = [1, 2, 3, 4, 5, 6, 7, 8];
const veteran = (lastEnding, extra = {}) => ({ veteran: true, twistSeed: "run-1", lastEnding, ...extra });

test("17-e: the acts with a line are the acts the ending moved, each naming the act its twist came from", () => {
  for (const ending of Object.keys(ENDING_TWIST_ORDERS)) {
    const run = veteran(ending);
    assert.deepEqual(ACTS.filter((act) => readMovedAct(act, run)), getEndingTwistActs(ending), ending);
    const shuffle = getTwistShuffle(run.twistSeed, ending);
    for (const act of getEndingTwistActs(ending)) {
      const slot = Object.keys(ALL_ACT_TWIST_RULES).find((id) => ALL_ACT_TWIST_RULES[id].act === act);
      const moved = readMovedAct(act, run);
      assert.equal(moved.ending, ending);
      assert.equal(moved.from, ALL_ACT_TWIST_RULES[shuffle[slot]].act, `${ending} ${act}막: the twist the season deals there`);
      assert.notEqual(moved.from, act);
    }
    assert.equal(readMovedAct(8, run), null, "8막's signature stays");
  }
  assert.deepEqual(readMovedAct(1, veteran("collapse")), { ending: "collapse", from: 2 });
  assert.deepEqual(readMovedAct(7, veteran("collapse")), { ending: "collapse", from: 3 });
  assert.equal(readMovedAct(5, veteran("collapse")), null, "흩어진 자리 stays in 5막 after a collapse");
  assert.equal(readMovedAct(4, veteran("collapse")), null, "4·6막 is the seed's group after a collapse, not the ending's");
});

test("17-e: nothing for a first season, an earlier mark, a story or week's-rule season, or an ending that places none", () => {
  assert.equal(readMovedAct(1, null), null);
  assert.equal(readMovedAct(1, undefined), null);
  assert.equal(readMovedAct(1, { twistSeed: "run-1", lastEnding: "collapse" }), null, "a first season");
  assert.equal(readMovedAct(1, veteran("collapse", { twistSeed: "" })), null);
  assert.equal(readMovedAct(1, veteran("collapse", { twistSeed: 7 })), null);
  assert.equal(readMovedAct(1, veteran(null)), null, "a NEW GAME+ season with no ending carried");
  assert.equal(readMovedAct(1, veteran("collapse", { rulesMark: 33 })), null, "begun before 34: G36's seed-only places");
  assert.ok(readMovedAct(1, veteran("collapse", { rulesMark: 34 })));
  assert.equal(readMovedAct(1, veteran("collapse", { story: true })), null);
  assert.equal(readMovedAct(1, veteran("collapse", { weekRule: "crisis-week" })), null);
  assert.ok(readMovedAct(1, veteran("collapse", { weekRule: "" })));
  assert.equal(readMovedAct(1, veteran("toString")), null);
  assert.equal(readMovedAct(1, veteran("nope")), null);
});

test("17-e: the line names the ending in the page's words, with the same blanks in three languages", () => {
  assert.equal(describeMovedAct(2, veteran("quiet-cover")), actCardCopy.moved.replace("{ending}", seasonEndCopy.names["quiet-cover"]).replace("{from}", "1"));
  assert.equal(describeMovedAct(8, veteran("quiet-cover")), null);
  assert.equal(describeMovedAct(2, null), null);
  for (const words of [actCardCopy, enScreens.actCard, jaScreens.actCard]) {
    assert.deepEqual(words.moved.match(/\{\w+\}/g).sort(), ["{ending}", "{from}"]);
    assert.doesNotMatch(words.moved, /\d/);
  }
});
