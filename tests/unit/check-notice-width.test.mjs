import assert from "node:assert/strict";
import test from "node:test";
import { isFullWidth, loadFaces, measure, measureNotices, spareOf } from "../../scripts/check-notice-width.mjs";

const faces = await loadFaces();

test("kana, kanji and full-width marks count one em in Japanese", () => {
  assert.equal(isFullWidth("あ"), true);
  assert.equal(isFullWidth("荷"), true);
  assert.equal(isFullWidth("？"), true);
  assert.equal(isFullWidth("A"), false);
  assert.equal(measure(faces, "おじいちゃん", { size: 13, weight: 400, language: "ja" }), 78);
});

test("a bold sender is wider than the same words regular", () => {
  const regular = measure(faces, "Investigations Desk", { size: 12, weight: 400, language: "en" });
  const bold = measure(faces, "Investigations Desk", { size: 12, weight: 700, language: "en" });
  assert.ok(bold > regular && regular > 90, `${regular} ${bold}`);
});

test("the line Linux CI saw cut is cut here, and the shorter one fits", () => {
  // run 48272382893: ja 사건 19 45px over at 360px in the corner.
  const old = spareOf(faces, "ja", "イム・ソユル", "おじいちゃんの荷物、どこに移すんですか？");
  assert.equal(old.place, "corner");
  assert.ok(old.spare < -40 && old.spare > -50, String(old.spare));
  assert.ok(spareOf(faces, "en", "Yoon Sanghyuk", "Now let’s talk about the blank signature.").spare < 0);
  assert.ok(spareOf(faces, "ja", "イム・ソユル", "おじいちゃんの荷物、どこへ？").spare >= 0);
});

test("every edge notice line fits the 360px pill", async () => {
  const cut = (await measureNotices()).filter((row) => row.spare < 0);
  assert.deepEqual(cut.map((row) => `${row.language} ${row.caseId} ${row.line}`), []);
});
