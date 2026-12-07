import assert from "node:assert/strict";
import { test } from "node:test";

import { CASE_SEQUENCE, seasonCasesBase } from "../../src/gameCases.js";
import reportLinesCopy from "../../src/copy/reportLines.js";
import enScreens from "../../src/locales/en/screens/index.js";
import jaScreens from "../../src/locales/ja/screens/index.js";
import { createCaseSummary } from "../../src/gameLogic.js";
import { RULES_MARK, RULES_MARK_KEY } from "../../src/gauntlet/gauntletEngine.js";
import { SKILL_HARM_QUARTER, SKILL_HARM_SHARE, SKILL_HARM_SHARE_THIRTY_FIVE } from "../../src/gauntlet/nextTableRules.js";
import { countSkilledCashes, readSkilledCashes } from "../../src/gauntlet/skilledCashes.js";
import { MIRROR_AFTER_CASES, describeSkilledCashes } from "../../src/seasonNotes.js";
import { createSeasonStandingReadout } from "../../src/viewModels/reportViewModels.js";

// 게임성 18차 18-c (12-07): the act-end reports' line on the tables cashed at ×64 or more. Display only.

const table = (potMultiplier, busted = false) => ({ threshold: { busted, potMultiplier: busted ? 0 : potMultiplier } });
const closed = (busts, cashes, extra = {}) => ({ finalHumanCost: 0, pushRecord: { busts, cashes, bestMultiplier: 2 }, ...extra });
const seasonThrough = (last, make) => Object.fromEntries(CASE_SEQUENCE.slice(0, CASE_SEQUENCE.indexOf(last) + 1).map((caseId, index) => [caseId, make(index)]));
const blanks = (line) => line.match(/\{\w+\}/g).sort();
const filled = (line, values) => Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), line);

test("18-c: a case's count is its tables cashed at ×64 or more -- no BUST, no scene without a table", () => {
  assert.equal(SKILL_HARM_QUARTER, 64);
  assert.equal(countSkilledCashes(), 0);
  assert.equal(countSkilledCashes([table(63.9), table(64), table(128), table(64, true), { choiceId: "plain" }, null, { threshold: { busted: false } }]), 2);
});

test("18-c: the case summary keeps the count, and a replay keeps its first close's", () => {
  const entries = [table(64), table(90.5), table(12), table(0, true)];
  const first = createCaseSummary({}, {}, entries);
  assert.equal(first.skilledCashes, 2);
  assert.equal(first.pushRecord.cashes, 3);
  assert.equal(createCaseSummary({}, {}, []).skilledCashes, 0);
  assert.equal(createCaseSummary({}, {}, [table(128), table(128), table(128)], { replayOf: first }).skilledCashes, 2, "the replay is practice");
  const before = { ...first };
  delete before.skilledCashes;
  assert.ok(!("skilledCashes" in createCaseSummary({}, {}, [table(128)], { replayOf: before })), "a first close from before the count has none to keep");
  assert.ok(!("skilledCashes" in createCaseSummary({}, {}, [table(128)], { replayOf: { ...first, skilledCashes: "2" } })));
});

test("18-c: the season's count leaves out story cases, cases with no table and cases that cannot say", () => {
  assert.deepEqual(readSkilledCashes(), { count: 0, tables: 0 });
  assert.deepEqual(readSkilledCashes(null), { count: 0, tables: 0 });
  assert.deepEqual(
    readSkilledCashes({
      a: closed(1, 9, { skilledCashes: 3 }),
      b: closed(2, 8, { skilledCashes: 0 }),
      // Closed before the count was kept, its best table under ×64: none.
      c: closed(0, 10),
      // Closed before the count, with a table at ×64 or more: how many is not known.
      d: { pushRecord: { busts: 0, cashes: 10, bestMultiplier: 64 } },
      // Story mode: ×64 takes half only.
      e: closed(0, 10, { skilledCashes: 9, assistStory: true }),
      f: closed(0, 0, { skilledCashes: 0 }),
      g: null,
      h: {},
      // A count over the cashes the record holds is held to them.
      i: closed(8, 2, { skilledCashes: 7 }),
      j: closed(0, 10, { skilledCashes: -1 }),
      k: { pushRecord: { busts: 0, cashes: 5 }, skilledCashes: 1.5 },
    }),
    { count: 5, tables: 55 },
  );
});

test("18-c: the reports of 사건 07·12·18 print the count, the season's tables, the rate and this season's share", () => {
  const words = reportLinesCopy.skilledCashes;
  for (const caseId of MIRROR_AFTER_CASES) {
    const caseResults = seasonThrough(caseId, (index) => closed(1, 9, { skilledCashes: index % 2 ? 3 : 1 }));
    const cases = Object.keys(caseResults).length;
    const count = Object.values(caseResults).reduce((sum, summary) => sum + summary.skilledCashes, 0);
    assert.deepEqual(describeSkilledCashes({ caseId, caseResults }), {
      id: "skilled-cashes",
      title: filled(words.title, { at: 64 }),
      text: filled(words.text, { at: 64, count, tables: cases * 10, rate: Math.floor((count * 100) / (cases * 10)), share: SKILL_HARM_SHARE_THIRTY_FIVE, harmLabel: "사람 피해" }),
    });
  }
  // The rate is cut, never rounded up: 2 of 30 is 6%.
  const few = { case07: closed(0, 30, { skilledCashes: 2 }) };
  assert.match(describeSkilledCashes({ caseId: "case07", caseResults: few }).text, /\(6%\)/);
  // A hand that never reaches ×64 reads 0, which is the point of the line.
  const none = seasonThrough("case07", () => closed(1, 9, { skilledCashes: 0 }));
  assert.match(describeSkilledCashes({ caseId: "case07", caseResults: none }).text, /확정한 판 0 \/ 전체 \d+판\(0%\)/);
});

test("18-c: the share is the season's own -- an eighth from RULES_MARK 35, a quarter before, no line before 15", () => {
  const at = (mark) => describeSkilledCashes({ caseId: "case07", caseResults: seasonThrough("case07", () => closed(1, 9, { skilledCashes: 2, gauntlet: { [RULES_MARK_KEY]: mark } })) });
  assert.ok(RULES_MARK >= 35);
  assert.ok(at(RULES_MARK).text.endsWith(`1/${SKILL_HARM_SHARE_THIRTY_FIVE}만 냅니다.`));
  assert.ok(at(35).text.endsWith(`1/${SKILL_HARM_SHARE_THIRTY_FIVE}만 냅니다.`));
  assert.ok(at(34).text.endsWith(`1/${SKILL_HARM_SHARE}만 냅니다.`));
  assert.ok(at(15).text.endsWith(`1/${SKILL_HARM_SHARE}만 냅니다.`));
  assert.equal(at(14), null);
  assert.ok(at(undefined).text.endsWith(`1/${SKILL_HARM_SHARE_THIRTY_FIVE}만 냅니다.`), "no mark: as this page plays");
  assert.ok(at(null));
});

test("18-c: no line on another case, in a story case, or with nothing to count", () => {
  const caseResults = seasonThrough("case18", () => closed(1, 9, { skilledCashes: 2 }));
  for (const caseId of ["case05", "case06", "case08", "case19", "final", "", undefined]) assert.equal(describeSkilledCashes({ caseId, caseResults }), null, String(caseId));
  assert.equal(describeSkilledCashes({ caseId: "case07", caseResults: { ...caseResults, case07: closed(1, 9, { skilledCashes: 2, assistStory: true }) } }), null, "a story case takes half only");
  assert.equal(describeSkilledCashes({ caseId: "case07", caseResults: { case07: closed(0, 0, { skilledCashes: 0 }) } }), null, "no table");
  assert.equal(describeSkilledCashes({ caseId: "case07", caseResults: { case07: { pushRecord: { busts: 0, cashes: 9, bestMultiplier: 70 } } } }), null, "closed before the count, at ×64");
  assert.equal(describeSkilledCashes({ caseId: "case07", caseResults: {} }), null);
  assert.equal(describeSkilledCashes({ caseId: "case07", caseResults: null }), null);
  assert.equal(describeSkilledCashes(), null);
});

test("18-c: the line sits beside the report's note and never replaces it; three languages, the numbers all blanks", () => {
  const readout = (caseResults, extra) => createSeasonStandingReadout({ caseResults, cases: seasonCasesBase, ...extra });
  const caseResults = seasonThrough("case07", (index) => closed(index <= CASE_SEQUENCE.indexOf("case05") ? 3 : 1, 7, { skilledCashes: 1 }));
  const report = readout(caseResults, { caseId: "case07" });
  assert.equal(report.note.id, "first-hour-mirror");
  assert.equal(report.skilled.id, "skilled-cashes");
  // BUSTs alone at the third door: the mirror's second line is not printed, this one still is.
  const reckless = readout(seasonThrough("case07", () => closed(5, 5, { skilledCashes: 1 })), { caseId: "case07" });
  assert.equal(reckless.note, null);
  assert.equal(reckless.skilled.id, "skilled-cashes");
  assert.equal(readout(seasonThrough("case05", () => closed(3, 7, { skilledCashes: 1 })), { mirror: true, caseId: "case05" }).skilled, null);
  assert.equal(readout(caseResults).skilled, null, "no case named");
  for (const words of [reportLinesCopy, enScreens.reportLines, jaScreens.reportLines]) {
    assert.deepEqual(blanks(words.skilledCashes.title), ["{at}"]);
    assert.deepEqual(blanks(words.skilledCashes.text), ["{at}", "{count}", "{harmLabel}", "{rate}", "{share}", "{tables}"]);
    assert.doesNotMatch(words.skilledCashes.title, /\d/);
    assert.doesNotMatch(words.skilledCashes.text.replace(/1\/\{share\}|\{share\}分の1/, ""), /\d/, "×64, the counts and the share are blanks");
  }
});
