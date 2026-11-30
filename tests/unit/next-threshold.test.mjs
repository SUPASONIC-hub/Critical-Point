import assert from "node:assert/strict";
import test from "node:test";

import { flagAnchor, heatForMultiplier, listHeatThresholds, readNextBeat, readNextCharge, readNextHeatThreshold, readThresholds } from "../../src/gauntlet/nextThreshold.js";
import { BEFORE_TEN_RULE, BEFORE_TWELVE_RULE, HOT_CASH_BPM, SKILL_HARM_MULTIPLIER, STRIKE_HOT_GAUGE } from "../../src/gauntlet/nextTableRules.js";
import { AUDIT_HEAT } from "../../src/gauntlet/auditRisk.js";
import { STANCE_CHARGE } from "../../src/gauntlet/gauntletEngine.js";
import { ALL_RULES } from "../../src/gauntlet/tableUnlocks.js";

const harmed = { effect: { humanCost: 4 } };
const ids = (list) => list.map((item) => `${item.id}@${item.heat}`).sort();

test("the multiplier thresholds stand at the heat the HUD prints them", () => {
  assert.equal(heatForMultiplier(4), 22);
  assert.equal(heatForMultiplier(32), 55);
  assert.equal(heatForMultiplier(64), 66);
  assert.equal(heatForMultiplier(1e9), 100);
});

test("only the rules on this table give a threshold", () => {
  // Every rule, STRIKE held, a card that harms people, an audited case.
  assert.deepEqual(ids(listHeatThresholds({ rules: ALL_RULES, win: { focusMode: "strike" }, audit: {}, card: harmed })), [
    `audit@${AUDIT_HEAT}`, "harmHalf@55", "harmQuarter@66", "record@55", `strike@${STRIKE_HOT_GAUGE}`,
  ]);
  // No harm on the card, no audit, another stance: the record alone.
  assert.deepEqual(ids(listHeatThresholds({ rules: ALL_RULES, win: { focusMode: "steady" } })), ["record@55"]);
  // A story season keeps the half harm only (G48); a practice table has no record or harm.
  assert.deepEqual(ids(listHeatThresholds({ rules: ALL_RULES, run: { story: true }, win: {}, card: harmed })), ["harmHalf@55", "record@55"]);
  assert.deepEqual(listHeatThresholds({ rules: ALL_RULES, run: { practice: true }, win: {}, card: harmed }), []);
  // Before RULES_MARK 12 the chain reads a multiplier: ×32 under MARK 10, ×4 before it.
  const beforeTwelve = new Set([...ALL_RULES, BEFORE_TWELVE_RULE]);
  assert.ok(ids(listHeatThresholds({ rules: beforeTwelve, win: {} })).includes(`chain@${heatForMultiplier(32)}`));
  const beforeTen = new Set([...ALL_RULES, BEFORE_TEN_RULE]);
  assert.ok(ids(listHeatThresholds({ rules: beforeTen, win: {} })).includes("chain@22"));
});

test("the next threshold is the nearest ahead, with every rule standing at it", () => {
  const table = { rules: ALL_RULES, win: { focusMode: "strike" }, audit: {}, card: harmed };
  const next = readNextHeatThreshold({ gauge: 41, nextHigh: 50, ...table });
  assert.equal(next.heat, 55);
  assert.equal(next.multiplier, SKILL_HARM_MULTIPLIER);
  assert.deepEqual(next.ids.sort(), ["harmHalf", "record"]);
  assert.equal(next.gap, 14);
  assert.equal(next.inReach, false);
  assert.match(next.short, /·/);
  assert.match(next.long, / · /);
  // A heat rule has no multiplier; STRIKE keeps its name in every language.
  const strike = readNextHeatThreshold({ gauge: 56, nextHigh: 61, ...table });
  assert.equal(strike.heat, STRIKE_HOT_GAUGE);
  assert.equal(strike.multiplier, null);
  assert.equal(strike.short, "STRIKE");
  assert.equal(strike.inReach, true);
  // Standing on a threshold is past it; nothing ahead is null.
  assert.equal(readNextHeatThreshold({ gauge: 40, ...table }).heat, 55);
  assert.equal(readNextHeatThreshold({ gauge: 99, ...table }), null);
  assert.equal(readNextHeatThreshold({ gauge: 0, rules: new Set(), win: {}, run: { practice: true } }), null);
  // The next push's top read off the heat when not given.
  assert.equal(readNextHeatThreshold({ gauge: "x", ...table }).gap, AUDIT_HEAT);
});

test("the flag hangs inside the bar at both ends", () => {
  assert.deepEqual(flagAnchor(10), { side: "start", shift: 0 });
  assert.deepEqual(flagAnchor(0), { side: "start", shift: 0 });
  assert.deepEqual(flagAnchor(22), { side: "middle", shift: 22 });
  assert.deepEqual(flagAnchor(55), { side: "middle", shift: 55 });
  assert.deepEqual(flagAnchor(78), { side: "middle", shift: 78 });
  assert.deepEqual(flagAnchor(79), { side: "end", shift: 100 });
  assert.deepEqual(flagAnchor(140), { side: "end", shift: 100 });
  assert.deepEqual(flagAnchor("x"), { side: "start", shift: 0 });
});

test("LOCK's charge and the pulse's line", () => {
  assert.deepEqual(readNextCharge({ rules: ALL_RULES, focus: 52 }), { at: STANCE_CHARGE, gap: STANCE_CHARGE - 52 });
  assert.deepEqual(readNextCharge({ rules: ALL_RULES }), { at: STANCE_CHARGE, gap: STANCE_CHARGE });
  assert.equal(readNextCharge({ rules: ALL_RULES, focus: STANCE_CHARGE }), null);
  assert.equal(readNextCharge({ rules: new Set(["lock"]), focus: 10 }), null);
  assert.deepEqual(readNextBeat({ rules: ALL_RULES, bpm: 96 }), { at: HOT_CASH_BPM, gap: HOT_CASH_BPM - 96 });
  assert.deepEqual(readNextBeat({ rules: ALL_RULES, bpm: 130 }), { at: HOT_CASH_BPM, gap: 0 });
  assert.equal(readNextBeat({ rules: ALL_RULES, bpm: "—" }), null);
  assert.equal(readNextBeat({ rules: new Set([...ALL_RULES, BEFORE_TWELVE_RULE]), bpm: 90 }), null);
  assert.equal(readNextBeat({ rules: new Set(), bpm: 90 }), null);
});

test("the stage reads all three at once, and nothing off a closed table", () => {
  const table = { rules: ALL_RULES, win: { focus: 10, focusMode: "steady" }, gauge: 30, nextHigh: 45, audit: {}, bpm: 90 };
  const all = readThresholds({ live: true, lockOn: true, sedated: false, ...table });
  assert.equal(all.heat.heat, AUDIT_HEAT);
  assert.deepEqual(all.charge, { at: STANCE_CHARGE, gap: STANCE_CHARGE - 10 });
  assert.deepEqual(all.beat, { at: HOT_CASH_BPM, gap: HOT_CASH_BPM - 90 });
  const quiet = readThresholds({ live: true, lockOn: false, sedated: true, ...table });
  assert.equal(quiet.charge, null);
  assert.equal(quiet.beat, null);
  assert.deepEqual(readThresholds({ live: false, ...table }), { heat: null, charge: null, beat: null });
});
