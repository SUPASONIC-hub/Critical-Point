import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import resultCopy from "../../src/copy/result.js";
import { getHallOfFameLine, runTagOf, stampTotals } from "../../src/seasonHonour.js";

/**
 * D2 1안 (12-02): the season's last report's hall of fame line and the
 * device's stamp total (src/seasonHonour.js, SeasonHonour.jsx). Display only.
 */
const words = resultCopy.honour;
const RUN = "1f2e3d4c-0000-4000-8000-00000abc1234";

test("the run tag is the run_tag column's: the last eight letters and digits, upper-cased", () => {
  assert.equal(runTagOf(RUN), "00ABC1234".slice(-8));
  assert.equal(runTagOf(null), "");
});

test("this run in the hall of fame: its places, the table's board named as on the ranking", () => {
  const rows = [
    { board: "table-19", place: 1, run_tag: runTagOf(RUN), settled_on: null, checked_seasons: 7 },
    { board: "2026-W49", place: 2, run_tag: runTagOf(RUN), settled_on: "2026-12-30", checked_seasons: 6 },
    { board: "table-19", place: 2, run_tag: "OTHERRUN", settled_on: null, checked_seasons: 7 },
  ];
  assert.equal(getHallOfFameLine(rows, words, { runId: RUN, week: "2026-W49" }), "명예의 전당 · 본 판 1위 (잠정) · 명예의 전당 · 2026-W49 2위");
});

test("a board still filling: how far it is from its first three, the table's board first", () => {
  const rows = [
    { board: "2026-W49", place: null, run_tag: null, settled_on: null, checked_seasons: 1 },
    { board: "table-19", place: null, run_tag: null, settled_on: null, checked_seasons: 3 },
  ];
  assert.equal(getHallOfFameLine(rows, words, { runId: RUN, week: "2026-W49" }), "명예의 전당 · 본 판: 첫 세 자리는 5시즌이 모이면 열립니다 (지금 3/5)");
  assert.equal(getHallOfFameLine(rows.slice(0, 1), words, { week: "2026-W49" }), "명예의 전당 · 2026-W49: 첫 세 자리는 5시즌이 모이면 열립니다 (지금 1/5)");
});

test("nothing to say: no rows, a failed read, or every board keeping places this run is not in", () => {
  assert.equal(getHallOfFameLine(null, words, { runId: RUN }), null);
  assert.equal(getHallOfFameLine([], words, { runId: RUN }), null);
  assert.equal(getHallOfFameLine([{ board: "table-19", place: 1, run_tag: "OTHERRUN", settled_on: null, checked_seasons: 9 }], words, { runId: RUN }), null);
  assert.equal(getHallOfFameLine([{ board: "table-19", place: 1, run_tag: "OTHERRUN", settled_on: null, checked_seasons: 9 }], words), null, "no run id");
});

test("the stamp total counts the season's cases only, three a case", () => {
  const cases = ["case01", "case02", "final"];
  assert.deepEqual(stampTotals({ case01: ["people", "clean"], final: ["bold"], "side-a": ["people"] }, cases, 3), { count: 3, total: 9 });
  assert.deepEqual(stampTotals({ case01: ["people", "clean", "bold", "bold"] }, cases, 3), { count: 3, total: 9 }, "never above a case's three");
  assert.deepEqual(stampTotals(null, cases, 3), { count: 0, total: 9 });
  assert.deepEqual(stampTotals({ case02: "pc" }, cases, 3), { count: 0, total: 9 }, "only the read record's lists");
});

test("the report reads the line on its last page only, and hides the hall line offline", () => {
  const view = readFileSync("src/components/SeasonHonour.jsx", "utf8");
  assert.match(view, /caseId === "final"/);
  assert.match(view, /navigator\?\.onLine !== false/);
  for (const lang of ["en", "ja"]) {
    const table = readFileSync(`src/locales/${lang}/screens/result.js`, "utf8");
    for (const key of ["hallBadge", "hallMainBoard", "hallProvisional", "hallProgress", "stamps"]) assert.match(table, new RegExp(`${key}:`), `${lang} ${key}`);
  }
});
