import assert from "node:assert/strict";
import { test } from "node:test";

import { DOC_BASELINES, formatDocBaselines, isKeepingHand, readDocBaselines } from "../../scripts/sim/doc-baselines.mjs";
import { POPULATION } from "../../scripts/sim/season-bot.mjs";

// 게임성 18차 18-f (12-07): the notes' five baselines as a warning table at the end of check:endings. Nothing asserted by it.

const ENDINGS = ["collapse", "open-oversight", "evidence-reform", "human-record", "profitable-silence", "cold-justice", "field-pact", "quiet-cover", "open-question"];
/** #833's paired line on the target seed: 43.75p, collapse 20.5%, the least ending 6.7%, G40 79.0, no listening hand collapsing. */
const healthy = (over = {}) => ({
  pairGap: 43.75,
  pairSeasons: 80,
  endings: ENDINGS.map((id, index) => ({ id, percent: id === "collapse" ? 20.5 : id === "profitable-silence" ? 6.7 : 9 + index })),
  lastAnswer: 79,
  listening: ["random", "procedure", "balanced", "min-risk", "people-first"].map((name) => ({ name, percent: 0 })),
  boardPairs: 320,
  seasons: 600,
  paired: true,
  ...over,
});
const verdicts = (input) => Object.fromEntries(readDocBaselines(input).map((row) => [row.id, row.pass]));

test("18-f: the targets are the notes' five, and the keeping hands are every archetype but the two that spend people for money", () => {
  assert.deepEqual(DOC_BASELINES, { pairGap: 40, endingFloor: 5, lastAnswer: 75, listening: 0, collapse: [18, 22] });
  assert.deepEqual([...new Set(POPULATION)].filter(isKeepingHand).sort(), ["balanced", "min-risk", "people-first", "procedure", "random"]);
});

test("18-f: five rows, each with its target, what was measured and the line it was read off", () => {
  const rows = readDocBaselines(healthy());
  assert.deepEqual(rows.map((row) => row.id), ["pairGap", "endingFloor", "lastAnswer", "listening", "collapse"]);
  assert.deepEqual(rows.map((row) => row.pass), [true, true, true, true, true]);
  assert.deepEqual(rows.map((row) => row.target), [">= 40p", ">= 5%", ">= 75%", "0%", "18~22%"]);
  assert.deepEqual(rows.map((row) => row.measured), ["43.75p", "6.7% (profitable-silence)", "79.0%", "0.0% (random·procedure·balanced·min-risk·people-first)", "20.5%"]);
  assert.equal(rows[1].label, "결말 9개 최저");
  assert.equal(rows[0].basis, "짝 80시즌");
  assert.equal(rows[3].basis, "짝 320자리, 심박 쪽");
  for (const index of [1, 2, 4]) assert.equal(rows[index].basis, "짝 600시즌(시즌마다 제 시드)");
});

test("18-f: a run on one stream says its population lines are not the paired ones the notes read", () => {
  const rows = readDocBaselines(healthy({ paired: false }));
  for (const index of [1, 2, 4]) assert.match(rows[index].basis, /^600시즌 한 흐름\(짝 아님 -- 문서 값은 PAIR_RUN=1 줄\)$/);
  for (const index of [0, 3]) assert.match(rows[index].basis, /^짝 /, "Q7 and the board pairs are paired in every run");
  assert.deepEqual(rows.map((row) => row.pass), [true, true, true, true, true], "the verdict is still given");
});

test("18-f: each target holds at its edge and is short one step past it", () => {
  const withEndings = (collapse, least) => healthy({ endings: ENDINGS.map((id) => ({ id, percent: id === "collapse" ? collapse : id === "quiet-cover" ? least : 10 })) });
  assert.equal(verdicts(healthy({ pairGap: 40 })).pairGap, true);
  // 35 of 80 seasons less 3 is exactly 40 points on paper and 39.99999... in floats.
  assert.equal(verdicts(healthy({ pairGap: (100 * 35) / 80 - (100 * 3) / 80 })).pairGap, true);
  assert.equal(verdicts(healthy({ pairGap: 38.75 })).pairGap, false);
  assert.equal(verdicts(withEndings(20, (100 * 30) / 600)).endingFloor, true, "30 of 600 is 5%");
  assert.equal(verdicts(withEndings(20, (100 * 29) / 600)).endingFloor, false);
  assert.equal(verdicts(healthy({ lastAnswer: 75 })).lastAnswer, true);
  assert.equal(verdicts(healthy({ lastAnswer: 74.9 })).lastAnswer, false);
  assert.equal(verdicts(withEndings(18, 10)).collapse, true);
  assert.equal(verdicts(withEndings(22, 10)).collapse, true);
  assert.equal(verdicts(withEndings(17.8, 10)).collapse, false, "under the band is short too");
  assert.equal(verdicts(withEndings(22.8, 10)).collapse, false);
  const oneCollapse = healthy({ listening: [{ name: "random", percent: 0 }, { name: "procedure", percent: 2.5 }, { name: "balanced", percent: 0 }] });
  assert.equal(verdicts(oneCollapse).listening, false);
  assert.equal(readDocBaselines(oneCollapse)[3].measured, "2.5% (procedure)", "the worst hand is named");
  assert.equal(readDocBaselines(withEndings(20, 4.8))[1].measured, "4.8% (quiet-cover)");
});

test("18-f: a number the run did not measure has no verdict, and nothing throws", () => {
  const rows = readDocBaselines();
  assert.deepEqual(rows.map((row) => row.pass), [null, null, null, null, null]);
  assert.deepEqual(rows.map((row) => row.measured), Array(5).fill("측정 없음"));
  const partial = readDocBaselines(healthy({ pairGap: undefined, lastAnswer: NaN, listening: [{ name: "random", percent: NaN }, null], endings: [{ id: "open-question", percent: 12 }, { id: "x" }, null] }));
  assert.deepEqual(partial.map((row) => row.pass), [null, true, null, null, null], "no collapse share, no band verdict");
  assert.equal(partial[1].label, "결말 1개 최저");
});

test("18-f: the table is a heading, a markdown table and one closing line that names what is short", () => {
  const lines = formatDocBaselines(readDocBaselines(healthy()));
  assert.equal(lines.length, 9);
  assert.match(lines[0], /^Document baselines \(18-f 문서 기준선, measured; a warning only -- nothing here is asserted\):$/);
  assert.equal(lines[1], "  | 기준선 | 목표 | 측정 | 읽은 줄 | 판정 |");
  assert.equal(lines[3], "  | Q7 money 짝(눈 감음 - 들음) | >= 40p | 43.75p | 짝 80시즌 | 통과 |");
  assert.equal(lines[7], "  | 붕괴 | 18~22% | 20.5% | 짝 600시즌(시즌마다 제 시드) | 통과 |");
  assert.equal(lines.at(-1), "  문서 기준선 5줄: 통과 5, 미달 0");
  const short = formatDocBaselines(readDocBaselines(healthy({ lastAnswer: 73.2, pairGap: undefined, endings: ENDINGS.map((id) => ({ id, percent: id === "collapse" ? 24 : 9 })) })));
  assert.match(short[5], /\| 73\.2% \|.*\| 미달 \|$/);
  assert.match(short[3], /\| 측정 없음 \|.*\| - \|$/);
  assert.equal(short.at(-1), "  문서 기준선 5줄: 통과 2, 미달 2 (G40 마지막 답, 붕괴), 측정 없음 1");
  assert.deepEqual(formatDocBaselines().slice(3), ["  문서 기준선 0줄: 통과 0, 미달 0"]);
});
