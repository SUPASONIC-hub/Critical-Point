import assert from "node:assert/strict";
import test from "node:test";
import { createRunSummary, getHandBonus, normalizeRunState, resolveWindow, RULES_MARK, RULES_MARK_KEY, RUN_INITIAL_STATE } from "../../src/gauntlet/gauntletEngine.js";
import { advanceLogic, getLogicBonus, LOGIC_INITIAL, normalizeLogic } from "../../src/gauntlet/logicStreak.js";
import {
  BEFORE_TWENTY_RULE, getLogicCapFor, isMarkTwentyOn, RULES_TWENTY_MARK, runPlaysTwenty, TWENTY_RULE, wantsMarkTwenty, withMarkNineteen, withMarkTwenty,
} from "../../src/gauntlet/nextTableRules.js";
import { LOGIC_CAP, LOGIC_HELD_CAP } from "../../src/gauntlet/tableRules.js";
import { readLogic } from "../../src/gauntlet/tableReadout.js";
import { getRowRules } from "../../src/rankingRecheck.js";
import { ALL_RULES, getTableRules } from "../../src/gauntlet/tableUnlocks.js";
import koTable from "../../src/copy/table.js";
import enTable from "../../src/locales/en/screens/table.js";
import jaTable from "../../src/locales/ja/screens/table.js";

const TWENTY = withMarkTwenty(ALL_RULES, true);
const BEFORE = withMarkTwenty(ALL_RULES, false);
const card = (lean) => ({ id: `card-${lean}`, label: lean, effect: lean === "people" ? { trust: 4 } : { capital: 4 } });
const held = (streak, extra = {}) => normalizeLogic({ ...LOGIC_INITIAL, type: "position", held: 6, streak, best: streak, ...extra });

test("RULES_MARK 20: on by default, off in a script with RULES_MARK20=0, riding on 19, and a row of 19 or before played without it", () => {
  assert.equal(RULES_TWENTY_MARK, 20);
  assert.ok(RULES_MARK >= 20, "RULES_MARK 21 keeps 20's rules");
  assert.equal(wantsMarkTwenty({}), true);
  assert.equal(wantsMarkTwenty({ process: { env: { RULES_MARK20: "0" } } }), false);
  assert.equal(isMarkTwentyOn(ALL_RULES), true);
  assert.equal(isMarkTwentyOn(TWENTY), true);
  assert.equal(isMarkTwentyOn(BEFORE), false);
  assert.equal(BEFORE.has(BEFORE_TWENTY_RULE), true);
  assert.equal(isMarkTwentyOn(withMarkNineteen(ALL_RULES, false)), false, "a set without 19's rules has none of 20's");
  assert.equal(withMarkTwenty(withMarkNineteen(ALL_RULES, false), true).has(TWENTY_RULE), false);
  assert.equal(withMarkTwenty(TWENTY, true), TWENTY);
  for (const mark of [5, 18, 19]) assert.equal(isMarkTwentyOn(getRowRules("case20", {}, mark)), false, `mark ${mark}`);
  assert.equal(getRowRules("case20", {}, 19).has(BEFORE_TWENTY_RULE), true, "a row of 19 is rechecked as before20");
  assert.equal(isMarkTwentyOn(getRowRules("case20", {}, 20)), true);
});

test("11-a: a streak remembers a switch in it until it is back at 0, and only under 20", () => {
  const rose = { ...held(6), rose: true, heat: 0 };
  const switched = advanceLogic(rose, { type: "people", tier: 1, answers: true });
  assert.equal(switched.move, "switch");
  assert.equal(switched.logic.answered, true);
  assert.equal(advanceLogic(rose, { type: "people", tier: 1 }).logic.answered, undefined, "without `answers` it is never set");
  // Held on after the switch, it keeps it; a break halves the streak and keeps it; a bust ends both.
  const grown = advanceLogic(switched.logic, { type: "people", tier: 1, answers: true, hold: 1 });
  assert.equal(grown.logic.answered, true);
  const broken = advanceLogic({ ...grown.logic, rose: false }, { type: "position", tier: 0, answers: true, halve: true });
  assert.equal(broken.move, "break");
  assert.equal(broken.logic.answered, true);
  assert.equal(advanceLogic(grown.logic, { type: "people", tier: 3, answers: true }).logic.answered, undefined);
  assert.equal(advanceLogic({ ...grown.logic, rose: false }, { type: "position", tier: 0, answers: true }).logic.answered, undefined, "a break to 0 ends it");
  // A save keeps it only while true.
  assert.equal("answered" in normalizeLogic(LOGIC_INITIAL), false);
  assert.equal(normalizeLogic({ ...LOGIC_INITIAL, answered: true }).answered, true);
});

test("11-a: a held streak stops at x1.3, one with a switch in it at x1.6; before 20 every streak at x1.6", () => {
  assert.deepEqual([LOGIC_HELD_CAP, LOGIC_CAP], [0.3, 0.6]);
  assert.equal(getLogicCapFor(held(12), TWENTY), LOGIC_HELD_CAP);
  assert.equal(getLogicCapFor(held(12, { answered: true }), TWENTY), LOGIC_CAP);
  assert.equal(getLogicCapFor(held(12), BEFORE), LOGIC_CAP);
  assert.deepEqual([0, 4, 5, 10, 30].map((streak) => getLogicBonus(streak, { cap: LOGIC_HELD_CAP })), [1, 1.25, 1.3, 1.3, 1.3]);
  assert.equal(getHandBonus(0, 0, "strike", 30, { logicCap: LOGIC_HELD_CAP }), 1.3);
  assert.equal(getHandBonus(0, 0, "strike", 30), 1.6);
  // The settlement: the same held streak of 30 paid x1.3 under 20 and x1.6 before; with a switch in it x1.6.
  const window = { status: "cashed", gauge: 44, wall: 90, pushes: 2 };
  const run = (logic) => normalizeRunState({ ...RUN_INITIAL_STATE, logic });
  const pay = (logic, rules) => resolveWindow({ run: run(logic), window, card: card("position"), rules }).verdict;
  const heldNow = pay(held(30), TWENTY);
  const base = Math.round(heldNow.chips * heldNow.multiplier);
  assert.equal(heldNow.logic.bonus, 1.3);
  assert.equal(heldNow.pot, Math.round(base * 1.3));
  assert.equal(pay(held(30), BEFORE).logic.bonus, 1.6);
  assert.equal(pay(held(30, { answered: true }), TWENTY).logic.bonus, 1.6);
  // LOCK is shut by a streak of 8 or more as before 20, held or not: LOCK does not lift a held streak back past x1.3.
  for (const rules of [TWENTY, BEFORE]) assert.equal(resolveWindow({ run: run(held(30)), window, card: card("position"), rules }).nextRun.schema.lockShut, true);
  // Under it (a streak of 5 to 7) LOCK lifts a held streak to its own cap, as it always lifted a streak under it.
  const lockedLow = resolveWindow({ run: run(held(5)), window: { ...window, focus: 100, focusHits: 5 }, card: card("position"), rules: TWENTY }).verdict;
  assert.ok(lockedLow.pot > Math.round(base * 1.3), "LOCK adds over a held streak of 6 at x1.3");
});

test("11-a: the table says where a held combo stops, in ko, en and ja", () => {
  for (const table of [koTable, enTable, jaTable]) {
    assert.match(table.readout.heldCap, /\{held\}/);
    assert.match(table.readout.canSwitchFull, /\{full\}/);
    assert.match(table.readout.spokenHeldCap, /\{held\}.*\{full\}/s);
  }
  const shown = readLogic({ logic: held(8), card: null, offered: ["people", "position"], rules: TWENTY });
  assert.equal(shown.heldCapped, true);
  assert.equal(shown.bonus, 1.3);
  assert.equal(shown.note, "같은 방향만 ×1.3까지");
  assert.match(shown.spoken, /1\.3배에서 멈춘다.*1\.6배까지/);
  const open = readLogic({ logic: { ...held(8), rose: true }, card: null, offered: ["people", "position"], rules: TWENTY });
  assert.equal(open.note, "전환 가능 · 바꾸면 ×1.6까지");
  // 12-02 접근성: the held cap's sentence already says a change of side on risen heat climbs on; the open line is not said twice.
  assert.ok(!open.spoken.includes(koTable.readout.spokenOpen.trim()), open.spoken);
  assert.match(open.spoken, /1\.6배까지/);
  assert.equal(readLogic({ logic: held(3), card: null, offered: ["people", "position"], rules: TWENTY }).heldCapped, false, "under the cap, nothing to say");
  const before = readLogic({ logic: held(8), card: null, offered: ["people", "position"], rules: BEFORE });
  assert.deepEqual([before.heldCapped, before.bonus, before.note], [false, 1.5, ""]);
});

test("11-a: a new season is stamped 20; one begun under 19 pays every streak to x1.6 to its end and its rows say 19", () => {
  const fresh = normalizeRunState(RUN_INITIAL_STATE);
  const nineteen = normalizeRunState({ ...RUN_INITIAL_STATE, rulesMark: 19 });
  assert.equal(fresh.rulesMark, RULES_MARK, "a new season is stamped with the page's mark (21 since 11-f)");
  assert.equal(runPlaysTwenty(fresh), true);
  assert.equal(runPlaysTwenty(nineteen), false);
  assert.equal(runPlaysTwenty({}), true, "a run that says nothing is this page's");
  assert.equal(isMarkTwentyOn(getTableRules("case20", fresh)), true);
  assert.equal(isMarkTwentyOn(getTableRules("case20", nineteen)), false);
  assert.equal(createRunSummary(fresh)[RULES_MARK_KEY], RULES_MARK);
  assert.equal(createRunSummary(nineteen)[RULES_MARK_KEY], 19, "rechecked by 19 (before20), as it played");
});
