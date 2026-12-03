import assert from "node:assert/strict";
import test from "node:test";
import { buildNextSchema, createWindow, getHandBonus, getLockCap, MUTATIONS, RULES_MARK } from "../../src/gauntlet/gauntletEngine.js";
import mutationsCopy from "../../src/copy/mutations.js";
import { fill } from "../../src/locale.js";
import { recheckWindow } from "../../src/gauntlet/windowReplay.js";
import { createWindowRecorder, thresholdOf } from "./helpers/windowRecorder.mjs";
import {
  BEFORE_SIXTEEN_RULE, ENCORE_BOOST_SIXTEEN, EXPOSE_CARRY_CHIPS, EXPOSE_CARRY_SIXTEEN, getExposeCarry, getSteadyLine, getStrikeHotCap, getStrikeHotGauge, isMarkSixteenOn, RULES_SIXTEEN_MARK, SIXTEEN_RULE, STEADY_LINE_SIXTEEN,
  STRIKE_HOT_CAP, STRIKE_HOT_CAP_SIXTEEN, STRIKE_HOT_GAUGE, wantsMarkSixteen, withMarkFifteen, withMarkSixteen, withNextRules,
} from "../../src/gauntlet/nextTableRules.js";
import { boostPercent, getRelicBoost, readRelicBoost, RELIC_BOOSTS } from "../../src/gauntlet/relicsNext.js";
import { getRowRules } from "../../src/rankingRecheck.js";
import { withMarkTwentyTwo } from "../../src/gauntlet/nextTableRules.js";
import { STEADY_LINE_COOL, STEADY_LINE_SECONDS, STEADY_LINE_WALL } from "../../src/gauntlet/tableRules.js";
import { ALL_RULES } from "../../src/gauntlet/tableUnlocks.js";
import { marksOnByDefault } from "../../src/gauntlet/rulesSwitch.js";

const SIXTEEN = withMarkSixteen(ALL_RULES, true);
const BEFORE = withMarkSixteen(ALL_RULES, false);

test("RULES_MARK 16: on by default, off in a script with RULES_MARK16=0, and a row of 5 to 15 played without it", () => {
  assert.equal(RULES_SIXTEEN_MARK, 16);
  assert.ok(RULES_MARK >= 16, "RULES_MARK 17 keeps 16's rules");
  assert.equal(wantsMarkSixteen({}), true);
  assert.equal(wantsMarkSixteen({ process: { env: { RULES_MARK16: "0" } } }), false);
  assert.equal(isMarkSixteenOn(ALL_RULES), true);
  assert.equal(isMarkSixteenOn(SIXTEEN), true);
  assert.equal(isMarkSixteenOn(BEFORE), false);
  assert.equal(BEFORE.has(BEFORE_SIXTEEN_RULE), true);
  assert.equal(isMarkSixteenOn(withMarkFifteen(ALL_RULES, false)), false, "a set without 15's rules has none of 16's");
  assert.equal(isMarkSixteenOn(withNextRules(ALL_RULES, false)), false);
  assert.equal(withMarkSixteen(withMarkFifteen(ALL_RULES, false), true).has(SIXTEEN_RULE), false);
  for (const mark of [5, 13, 14, 15]) assert.equal(isMarkSixteenOn(getRowRules("case20", {}, mark)), false, `mark ${mark}`);
  assert.equal(getRowRules("case20", {}, 15).has(BEFORE_SIXTEEN_RULE), true, "a row of 15 is rechecked as before16");
  assert.equal(isMarkSixteenOn(getRowRules("case20", {}, 16)), true);
  assert.equal(withMarkSixteen(SIXTEEN, true), SIXTEEN);
  assert.equal(marksOnByDefault(16), isMarkSixteenOn());
});

/* ------------------------------------------------------------- G52 */

test("G52: STEADY LINE opens 12 cooler with the wall 2 further from 16, 8 and 3 before", () => {
  assert.deepEqual(STEADY_LINE_SIXTEEN, { cool: 12, wall: 2 });
  assert.deepEqual(getSteadyLine(SIXTEEN), STEADY_LINE_SIXTEEN);
  assert.deepEqual(getSteadyLine(BEFORE), { cool: STEADY_LINE_COOL, wall: STEADY_LINE_WALL });
  const cash = { outcome: "cash", cause: "cash", gauge: 40, pushes: 4, streak: 2, focusMode: "steady", focusCharge: 100, focusHits: 9 };
  const at = (rules) => buildNextSchema({ ...cash, rules });
  const [now, before] = [at(SIXTEEN), at(BEFORE)];
  assert.ok(now.mutations.includes("steadyLine") && before.mutations.includes("steadyLine"), "a charged STEADY cash carries its line");
  assert.equal(now.wallMin - before.wallMin, 2 - STEADY_LINE_WALL, "the wall one nearer than before");
  assert.equal(now.seconds, before.seconds, `the seconds as before (${STEADY_LINE_SECONDS})`);
  // Against the same cash uncharged: the wall 2 further from 16, 3 before (the base board opens at heat 0, so the cooling reads in the line).
  const bare = (rules) => buildNextSchema({ ...cash, focusCharge: 0, rules });
  assert.equal(now.wallMin - bare(SIXTEEN).wallMin, 2);
  assert.equal(before.wallMin - bare(BEFORE).wallMin, 3);
  assert.equal(getSteadyLine(SIXTEEN).cool - getSteadyLine(BEFORE).cool, 12 - 8);
  // The card says this page's numbers.
  assert.equal(MUTATIONS.steadyLine.text, fill(mutationsCopy.rules.steadyLine.text, { cool: 12, seconds: STEADY_LINE_SECONDS, wall: 2 }));
  assert.match(MUTATIONS.steadyLine.text, /열기 12 낮게/);
  assert.match(MUTATIONS.steadyLine.text, /벽이 2 멀어진다/);
});

/* ------------------------------------------------------------- G53 */

test("G53: STRIKE cashed hot lifts LOCK to ×1.6 from 16, ×1.55 before; the other stances and a cool STRIKE as before", () => {
  assert.equal(STRIKE_HOT_CAP, 1.55);
  assert.equal(STRIKE_HOT_CAP_SIXTEEN, 1.6);
  assert.equal(getStrikeHotCap(SIXTEEN), 1.6);
  assert.equal(getStrikeHotCap(BEFORE), 1.55);
  assert.equal(getLockCap("strike", STRIKE_HOT_GAUGE, true, SIXTEEN), 1.6);
  assert.equal(getLockCap("strike", STRIKE_HOT_GAUGE, true, BEFORE), 1.55);
  assert.equal(getLockCap("strike", getStrikeHotGauge(SIXTEEN) - 1, true, SIXTEEN), 1.5);
  assert.equal(getLockCap("steady", 90, true, SIXTEEN), 1.5);
  assert.equal(getLockCap("strike", 90, false, SIXTEEN), 1.5, "not under the old rules");
  const hot = (rules) => getHandBonus(0, 100, "strike", 2, { next: true, gauge: 70, rules });
  assert.equal(hot(SIXTEEN), 1.6);
  assert.equal(hot(BEFORE), 1.55);
});

/* ------------------------------------------------------------- G54 */

test("G54: ENCORE pays ×1.12 from 16, ×1.15 before; its card says +12%", () => {
  assert.equal(RELIC_BOOSTS.encore.boost, 1.15);
  assert.equal(ENCORE_BOOST_SIXTEEN, 1.12);
  assert.equal(getRelicBoost("encore", SIXTEEN), 1.12);
  assert.equal(getRelicBoost("encore", BEFORE), 1.15);
  assert.equal(getRelicBoost("frontPage", SIXTEEN), getRelicBoost("frontPage", BEFORE), "FRONT PAGE untouched");
  assert.equal(boostPercent("encore"), 12);
  const cash = { streak: 9, mutations: [] };
  assert.equal(readRelicBoost(["encore"], cash, Infinity, [], SIXTEEN).factor, 1.12);
  assert.equal(readRelicBoost(["encore"], cash, Infinity, [], BEFORE).factor, 1.15);
});

/* ------------------------------------------------------------- G55 */

test("G55: a charged EXPOSE cash carries ×1.35 chips from 16, ×1.3 before", () => {
  assert.equal(EXPOSE_CARRY_CHIPS, 1.3);
  assert.equal(EXPOSE_CARRY_SIXTEEN, 1.35);
  // From 22 it is ×1.33 (12-c 3안, rules-mark22.test.mjs); 16 to 21 here.
  const sixteenToTwentyOne = withMarkTwentyTwo(SIXTEEN, false);
  assert.equal(getExposeCarry(sixteenToTwentyOne), 1.35);
  assert.equal(getExposeCarry(BEFORE), 1.3);
  const cash = { outcome: "cash", cause: "cash", gauge: 40, pushes: 4, streak: 2, focusMode: "expose", focusCharge: 100, focusHits: 9 };
  const [now, before] = [sixteenToTwentyOne, BEFORE].map((rules) => buildNextSchema({ ...cash, rules }));
  assert.ok(now.mutations.includes("exposedHand"));
  assert.ok(Math.abs(now.chipsScale / before.chipsScale - 1.35 / 1.3) < 1e-9);
});

/* ----------------------------------------------- a row of 15, rechecked */

test("a row of 15 is re-settled under 15's rules: a STEADY and an EXPOSE board laid as they were, and its windows match", () => {
  const rowRules = getRowRules("case20", {}, 15);
  assert.equal(isMarkSixteenOn(rowRules), false);
  for (const focusMode of ["steady", "expose"]) {
    const cash = { outcome: "cash", cause: "cash", gauge: 40, pushes: 4, streak: 2, focusMode, focusCharge: 100, focusHits: 9 };
    const laid = buildNextSchema({ ...cash, rules: rowRules });
    assert.deepEqual(laid, buildNextSchema({ ...cash, rules: BEFORE }), `${focusMode}: the board a row of 15 played`);
    assert.notDeepEqual(laid, buildNextSchema({ ...cash, rules: SIXTEEN }), `${focusMode}: 16 lays another board`);
    const recorder = createWindowRecorder();
    let window = recorder.reduce(createWindow({ schema: laid, seed: `row15:${focusMode}` }), { type: "SELECT", id: "card-a" }, rowRules);
    for (let tick = 0; tick < 400 && window.status === "live"; tick += 1) {
      window = recorder.reduce(window, { type: "TICK", delta: 0.13 }, rowRules);
      if (window.status !== "live") break;
      if (tick % 9 === 8 && window.pushes < 2) window = recorder.reduce(window, { type: "PUSH" }, rowRules);
      else if (window.pushes >= 2) window = recorder.reduce(window, { type: "CASH" }, rowRules);
    }
    const [{ record, window: closed }] = recorder.closed;
    assert.equal(recheckWindow(record, thresholdOf(closed), rowRules).status, "match", `${focusMode}: rechecked unchanged`);
  }
});
