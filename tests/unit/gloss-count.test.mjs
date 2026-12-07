import assert from "node:assert/strict";
import { test } from "node:test";

import { crowdedSentences, glossCount } from "../../scripts/check-gloss-count.mjs";

test("a Korean gloss is a parenthesis opened right after a word, with Hangul in it", () => {
  assert.equal(glossCount("시설자금(기계나 설비를 사는 데 쓰는 돈) 대출입니다.", "ko"), 1);
  // An aside after a space and a bare figure are not glosses (proseMarks.js).
  assert.equal(glossCount("KD은행 (대출 잔액 310억)과 요약표(2021.3)를 봅니다.", "ko"), 0);
});

test("only a sentence with more than one gloss is listed", () => {
  const split = "계열사(같은 그룹에 속한 회사)부터 봅니다. 그 회사의 부채비율(회사 빚이 자기 돈의 몇 배인지 보는 숫자)은 높습니다.";
  assert.deepEqual(crowdedSentences(split, "ko"), []);
  const crowded = "계열사(같은 그룹에 속한 회사)와 부채비율(회사 빚이 자기 돈의 몇 배인지 보는 숫자)을 봅니다. 다음 문장입니다.";
  assert.deepEqual(crowdedSentences(crowded, "ko"), [{ sentence: crowded.slice(0, crowded.indexOf(" 다음")), glosses: 2 }]);
});

test("English counts a parenthesis after a space, Japanese either width of bracket", () => {
  assert.equal(crowdedSentences("The PF (project financing) list names an officetel (live-work studio). Next one.", "en").length, 1);
  assert.equal(crowdedSentences("負債比率(会社の借金が自己資本の何倍かを見る数字)と辞令（勤務地を移れという人事命令）を見る。次の文だ。", "ja").length, 1);
  assert.equal(crowdedSentences("負債比率(会社の借金が自己資本の何倍かを見る数字)を見る。辞令(勤務地を移れという人事命令)が出た。", "ja").length, 0);
});

test("missing text lists nothing", () => {
  assert.deepEqual(crowdedSentences(undefined, "ko"), []);
});
