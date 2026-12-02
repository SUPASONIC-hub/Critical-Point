import assert from "node:assert/strict";
import { test } from "node:test";

/**
 * F3 X3 (2026-12-02): scripts/check-clock-order.mjs. A clock is read in one
 * of four forms and compared only with a clock of the same form; a reframe
 * card and a listed flashback are passed by.
 */
const { backwardEdges, goesBack, readClock } = await import("../../scripts/check-clock-order.mjs");

test("the four forms of a clock", () => {
  assert.deepEqual(readClock("3월 20일 · 주주총회 당일 · 08:40", 2026), { form: "date", value: 320, minutes: 520 });
  assert.deepEqual(readClock("주주총회까지 D-9", 2026), { form: "D 주주총회", value: -9, minutes: null });
  assert.deepEqual(readClock("생중계 당일 · 01:10", 2025), { form: "D 생중계", value: 0, minutes: 70 });
  assert.deepEqual(readClock("발령까지 46h", 2025), { form: "h 발령", value: -46, minutes: null });
  assert.deepEqual(readClock("6월 22일 · 22시", 2026), { form: "date", value: 622, minutes: 1320 });
  assert.equal(readClock("19:30", 2025), null);
  // A look back at another year is not compared.
  assert.equal(readClock("2023년 4월 27일 13:32", 2025), null);
});

test("only the same form goes back", () => {
  assert.equal(goesBack(readClock("생중계 당일 · 01:10"), readClock("생중계까지 D-5")), true);
  assert.equal(goesBack(readClock("생중계까지 D-5"), readClock("생중계 당일")), false);
  assert.equal(goesBack(readClock("발령까지 46h"), readClock("발령까지 15h")), false);
  assert.equal(goesBack(readClock("발령까지 15h"), readClock("발령까지 46h")), true);
  assert.equal(goesBack(readClock("3월 20일 · 09:35"), readClock("3월 12일 · D-8")), true);
  assert.equal(goesBack(readClock("3월 20일 · 09:35"), readClock("3월 20일")), false);
  assert.equal(goesBack(readClock("3월 20일"), readClock("주주총회까지 D-8")), false);
});

test("edges along `next`, without the reframe cards and the flashbacks", () => {
  const runtime = {
    cases: {
      case13: {
        nodes: {
          c13_live: { clock: "생중계 당일 · 01:10", choices: [{ id: "a", next: "c13_end" }, { id: "reframe", type: "reframe", next: "c13_route" }, { id: "b", next: "c13_memory" }] },
          c13_route: { clock: "생중계까지 D-5", choices: [] },
          c13_memory: { clock: "생중계까지 D-6", choices: [] },
          c13_end: { clock: "생중계 당일 · 00:30", choices: [] },
        },
      },
    },
  };
  assert.deepEqual(backwardEdges(runtime).map((edge) => edge.to), ["c13_end", "c13_memory"]);
  assert.deepEqual(backwardEdges(runtime, { flashbacks: { c13_memory: "회상" } }).map((edge) => edge.to), ["c13_end"]);
});
