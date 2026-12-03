import assert from "node:assert/strict";
import test from "node:test";
import { applyGauntletEffect, BASE_SCHEMA, createRunSummary, createWindow, normalizeRunState, resolveWindow, RULES_MARK, RULES_MARK_KEY, RUN_INITIAL_STATE } from "../../src/gauntlet/gauntletEngine.js";
import {
  BEFORE_NINETEEN_RULE, countCaseClues, countFreeScouts, isMarkNineteenOn, isScoutFree, NINETEEN_RULE, RULES_NINETEEN_MARK, runPlaysNineteen,
  scoutPriceUnder, scoutTrustAt, wantsMarkNineteen, withMarkEighteen, withMarkNineteen,
} from "../../src/gauntlet/nextTableRules.js";
import { withMarkTwentySeven } from "../../src/gauntlet/nextTableRules.js";
import { readTableMeters } from "../../src/gauntlet/tableMeters.js";
import { describeScout } from "../../src/gauntlet/tableVoice.js";
import { getRowRules } from "../../src/rankingRecheck.js";
import { ALL_RULES, getTableRules } from "../../src/gauntlet/tableUnlocks.js";
import { recordFreesLook } from "../../src/gauntlet/tableStaging.js";
import { CASE_RESULT_NODES } from "../../src/gameCases.js";
import { nodes } from "../../src/gameData.js";
import koTable from "../../src/copy/table.js";
import enTable from "../../src/locales/en/screens/table.js";
import jaTable from "../../src/locales/ja/screens/table.js";
import koBriefing from "../../src/copy/briefing.js";
import enBriefing from "../../src/locales/en/screens/briefing.js";
import jaBriefing from "../../src/locales/ja/screens/briefing.js";

// 14-a (RULES_MARK 27) replaced G13's ladder with three looks a case: these are the rules of 26, the ladder's.
const NINETEEN = withMarkTwentySeven(withMarkNineteen(ALL_RULES, true), false);
const BEFORE = withMarkNineteen(ALL_RULES, false);
const card = { id: "card", label: "card", effect: { trust: 0 } };
const clueEntry = { clue: { id: "clue-a" }, threshold: { scouted: false } };

test("RULES_MARK 19: on by default, off in a script with RULES_MARK19=0, riding on 18, and a row of 18 or before played without it", () => {
  assert.equal(RULES_NINETEEN_MARK, 19);
  assert.ok(RULES_MARK >= 19, "RULES_MARK 20 keeps 19's rules");
  assert.equal(wantsMarkNineteen({}), true);
  assert.equal(wantsMarkNineteen({ process: { env: { RULES_MARK19: "0" } } }), false);
  assert.equal(isMarkNineteenOn(ALL_RULES), true);
  assert.equal(isMarkNineteenOn(NINETEEN), true);
  assert.equal(isMarkNineteenOn(BEFORE), false);
  assert.equal(BEFORE.has(BEFORE_NINETEEN_RULE), true);
  assert.equal(isMarkNineteenOn(withMarkEighteen(ALL_RULES, false)), false, "a set without 18's rules has none of 19's");
  assert.equal(withMarkNineteen(withMarkEighteen(ALL_RULES, false), true).has(NINETEEN_RULE), false);
  assert.equal(withMarkNineteen(NINETEEN, true), NINETEEN);
  for (const mark of [5, 17, 18]) assert.equal(isMarkNineteenOn(getRowRules("case20", {}, mark)), false, `mark ${mark}`);
  assert.equal(getRowRules("case20", {}, 18).has(BEFORE_NINETEEN_RULE), true, "a row of 18 is rechecked as before19");
  assert.equal(isMarkNineteenOn(getRowRules("case20", {}, 19)), true);
});

test("10-b 1안: a case that opened a record gives its next first look free, once; the ladder and the second look keep their price", () => {
  assert.equal(countCaseClues([clueEntry, {}, { clue: null }]), 1);
  assert.equal(isScoutFree([]), false, "no record, no free look");
  assert.equal(isScoutFree([clueEntry]), true);
  const freeTaken = { threshold: { scouted: true, scoutTrust: 0 } };
  assert.equal(countFreeScouts([clueEntry, freeTaken, { threshold: { scouted: true, scoutTrust: 1 } }]), 1);
  assert.equal(isScoutFree([clueEntry, freeTaken]), false, "once a case");
  assert.equal(isScoutFree([{ threshold: { scouted: true, scoutTrust: 1 } }, clueEntry]), true, "a look bought before the record does not spend it");
  // The price: 0 under 19 when free, the G13 ladder otherwise and before 19.
  for (const n of [0, 3, 6]) {
    assert.equal(scoutPriceUnder(NINETEEN, n, true), 0);
    assert.equal(scoutPriceUnder(NINETEEN, n, false), scoutTrustAt(n));
    assert.equal(scoutPriceUnder(BEFORE, n, true), scoutTrustAt(n), "before 19 the record buys nothing");
  }
  // The settle writes the price, and the effect bills it (the clock is the window's, untouched).
  const scouted = { status: "cashed", gauge: 50, wall: 90, pushes: 2, scouted: true };
  const free = resolveWindow({ run: RUN_INITIAL_STATE, window: scouted, card, rules: NINETEEN, scouts: 4, freeScout: true }).verdict;
  assert.equal(free.scoutTrust, 0);
  assert.equal(resolveWindow({ run: RUN_INITIAL_STATE, window: scouted, card, rules: BEFORE, scouts: 4, freeScout: true }).verdict.scoutTrust, scoutTrustAt(4));
  assert.equal(resolveWindow({ run: RUN_INITIAL_STATE, window: scouted, card, rules: NINETEEN, scouts: 4 }).verdict.scoutTrust, scoutTrustAt(4));
  assert.equal(applyGauntletEffect({ trust: 0 }, { outcome: "cash", gauge: 50, scouted: true, scoutTrust: free.scoutTrust }).trust, 0);
  assert.equal(applyGauntletEffect({ trust: 0 }, { outcome: "cash", gauge: 50, scouted: true, narrowed: true, narrowTrust: 2, scoutTrust: 0 }).trust, -2, "the second look still costs");
  // A logged free look is read back as spent (the entry the commit writes).
  assert.equal(isScoutFree([clueEntry, { threshold: { scouted: true, scoutTrust: free.scoutTrust } }]), false);
});

test("10-b: the table sells the free look to a run with no 믿음, and says so on the button and in the voice in ko, en and ja", () => {
  const win = createWindow({ schema: BASE_SCHEMA, seed: "g10b" });
  const meters = (trust, scoutFree, run = null) => readTableMeters({ win, schema: win.schema, selectedCard: null, run, audit: null, resources: { trust }, caseId: "case20", scoutCount: 0, scoutFree });
  assert.equal(meters(0, true).scoutPrice, 0);
  assert.equal(meters(0, true).canPayScout, true);
  assert.equal(meters(0, false).canPayScout, false);
  assert.equal(meters(0, true, { rulesMark: 18 }).scoutPrice, 1, "a season begun under 18 pays to its end");
  for (const table of [koTable, enTable, jaTable]) {
    assert.ok(table.notices.scoutFree.length > 0);
    assert.match(table.notices.scoutFreeLabel, /\{min\}.*\{max\}.*\{seconds\}/);
    assert.doesNotMatch(table.notices.scoutFreeLabel, /\{trust\}/);
    assert.match(table.voice.scoutFree, /\{min\}.*\{max\}/);
  }
  assert.equal(describeScout({ wallMin: 70, wallMax: 90 }, 0), "기록 덕분에 무료로 조회했다. 벽은 70에서 90 사이 어딘가");
  assert.equal(describeScout({ wallMin: 70, wallMax: 90 }, 1), "조회했다(믿음 −1). 벽은 70에서 90 사이 어딘가");
});

test("10-b: a new season is stamped 19; one begun under 18 keeps paying for every look and its rows say 18", () => {
  const fresh = normalizeRunState(RUN_INITIAL_STATE);
  const eighteen = normalizeRunState({ ...RUN_INITIAL_STATE, rulesMark: 18 });
  assert.equal(fresh.rulesMark, RULES_MARK, "a new season is stamped with the page's mark (20 since 11-a)");
  assert.equal(runPlaysNineteen(fresh), true);
  assert.equal(runPlaysNineteen(eighteen), false);
  assert.equal(runPlaysNineteen({}), true, "a run that says nothing is this page's");
  assert.equal(isMarkNineteenOn(getTableRules("case20", fresh)), true);
  assert.equal(isMarkNineteenOn(getTableRules("case20", eighteen)), false);
  assert.equal(createRunSummary(fresh)[RULES_MARK_KEY], RULES_MARK);
  assert.equal(createRunSummary(eighteen)[RULES_MARK_KEY], 18, "rechecked by 18 (before19), as it played");
});

test("10-b 3안: the case file's record line says the first look it buys, under 19, not on a case's closing scene, in ko, en and ja", () => {
  const result = CASE_RESULT_NODES.case20;
  const choices = Object.values(nodes).filter((node) => node?.caseId === "case20" && Array.isArray(node.choices));
  const mid = choices.find((node) => node.choices.some((choice) => choice.type !== "reframe" && choice.next !== result));
  const sign = choices.find((node) => node.choices.filter((choice) => choice.type !== "reframe").every((choice) => choice.next === result));
  assert.ok(mid && sign, "case20 has a scene that goes on and its 결재 판");
  assert.equal(recordFreesLook(mid, normalizeRunState(RUN_INITIAL_STATE)), true);
  assert.equal(recordFreesLook(mid, {}), true, "a run that says nothing is this page's");
  assert.equal(recordFreesLook(mid, { rulesMark: 18 }), false, "a season begun under 18: the record buys no look");
  assert.equal(recordFreesLook(sign, {}), false, "no table of the case is left after its 결재 판");
  assert.equal(recordFreesLook(null, {}), false);
  assert.equal(recordFreesLook({ caseId: "case20", choices: [] }, {}), true, "a scene with no cards closes nothing");
  // Review 12-02 낮음2: not in a case whose rules have no SCOUT yet (프롤로그 01·02 on the ladder).
  const noScout = ["prologue01", "prologue02"].filter((caseId) => !getTableRules(caseId, {}).has("scout"));
  assert.ok(noScout.length > 0, "a prologue opens before SCOUT");
  for (const caseId of noScout) assert.equal(recordFreesLook({ caseId, choices: [] }, {}), false, caseId);
  assert.ok(getTableRules("case20", {}).has("scout"));
  assert.equal(koBriefing.recordFree, "첫 조회 무료");
  assert.equal(enBriefing.recordFree, "first scout free");
  assert.equal(jaBriefing.recordFree, "最初の照会は無料");
});
