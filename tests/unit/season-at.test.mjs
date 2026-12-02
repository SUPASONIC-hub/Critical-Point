import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

/**
 * F3 (2026-12-02): scripts/season-at.mjs, the season at another commit for
 * check:case's branch warnings. The 판 데이터 지문 has to stay the same when
 * only words change and move when a link, a number or a gate does.
 */
const { boardOf, boardFingerprints, changedUnits, extractTree, staleTranslations } = await import("../../scripts/season-at.mjs");

const scene = (overrides = {}) => ({
  title: "반재욱의 수첩",
  text: "캐비닛에서 나온 것은 검은 수첩입니다.",
  memo: ["수첩에 적힌 이름 47명"],
  place: "트리거랩 2층 감사팀 자료실",
  clock: "발령까지 46h",
  mood: "dread",
  caseId: "case07",
  choices: [
    { id: "c7_take", label: "수첩을 받는다", effect: { trust: 6 }, cognition: { risk: 2 }, next: "c7_receipt" },
    { id: "c7_gate", label: "순서를 연다", next: "c7_turn", requiredAuthority: "FIELD ACCESS" },
  ],
  ...overrides,
});
const season = (nodes) => ({ runtime: { index: { nodeOrders: { case07: Object.keys(nodes) } }, cases: { case07: { nodes } } }, sides: {} });

test("the board keeps ids, links, numbers and gates and drops the words", () => {
  const board = boardOf(scene());
  assert.equal(board.title, undefined);
  assert.equal(board.text, undefined);
  assert.equal(board.memo, undefined);
  assert.equal(board.place, undefined);
  assert.equal(board.mood, undefined);
  assert.equal(board.caseId, "case07");
  assert.deepEqual(board.choices[0], { cognition: { risk: 2 }, effect: { trust: 6 }, id: "c7_take", next: "c7_receipt" });
  assert.equal(board.choices[1].requiredAuthority, "FIELD ACCESS");
});

test("words only: the same fingerprint; a link, a number or a gate: another", () => {
  const before = boardFingerprints(season({ a: scene() }));
  const worded = boardFingerprints(season({ a: scene({ text: "다시 쓴 글", clock: "발령까지 45h" }) }));
  assert.deepEqual(changedUnits(before, worded), []);
  const relinked = scene();
  relinked.choices[0].next = "c7_other";
  assert.deepEqual(changedUnits(before, boardFingerprints(season({ a: relinked }))), ["case07"]);
  const renumbered = scene();
  renumbered.choices[0].effect.trust = 7;
  assert.deepEqual(changedUnits(before, boardFingerprints(season({ a: renumbered }))), ["case07"]);
  const regated = scene();
  regated.choices[1].requiredAuthority = "ARCHIVE ACCESS";
  assert.deepEqual(changedUnits(before, boardFingerprints(season({ a: regated }))), ["case07"]);
  assert.deepEqual(changedUnits(before, { ...before, side01: "x" }), ["side01"]);
});

test("extractTree writes a commit's files byte for byte", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "cp-season-at-test-"));
  try {
    assert.equal(extractTree(process.cwd(), "HEAD", ["scripts/season-split.mjs", "package.json"], dir), 2);
    const shown = spawnSync("git", ["show", "HEAD:scripts/season-split.mjs"], { maxBuffer: 1 << 26 }).stdout;
    assert.deepEqual(readFileSync(path.join(dir, "scripts/season-split.mjs")), shown);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("다시 볼 것: Korean changed and the translation of the same path did not", () => {
  const koBefore = { "nodes.a.text": "옛 글", "nodes.a.title": "제목", "nodes.b.text": "그대로" };
  const koAfter = { "nodes.a.text": "새 글", "nodes.a.title": "새 제목", "nodes.b.text": "그대로", "nodes.c.text": "새 장면" };
  const before = { "nodes.a.text": "Old", "nodes.a.title": "Title", "nodes.b.text": "Same" };
  const after = { "nodes.a.text": "Old", "nodes.a.title": "New title", "nodes.b.text": "Same", "nodes.c.text": "New scene" };
  // a.title was re-translated, b did not change in Korean, c is new (check:case calls it missing if it is).
  assert.deepEqual(staleTranslations({ koBefore, koAfter, before, after }), ["nodes.a.text"]);
  assert.deepEqual(staleTranslations({ koBefore, koAfter, before, after: { ...after, "nodes.a.text": "New" } }), []);
});
