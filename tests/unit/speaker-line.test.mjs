import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { nodes } from "../../src/gameData.js";
import { markLines, markProse } from "../../src/components/proseMarks.js";
import { captionSentences, getOtherSpeakers, getSpeakerLine, speechSpans } from "../../src/gauntlet/speakerLine.js";
import { SPEAKER_NAMES } from "../../src/speakerPortraits.js";

/**
 * The briefing's balloon is the speaker's own speech and the question is a box
 * of its own, 「당신의 판단」 (A-2 = D-2). The reveal's voice is a decision,
 * not a quote (A-10).
 */

const source = (file) => readFileSync(new URL(`../../src/${file}`, import.meta.url), "utf8");
const scene = (speaker, text, lead) => ({ speaker, text, lead });

test("a speech goes to the speaker the narration last named, not to the first after the name", () => {
  const node = scene("한서윤", "한서윤 과장이 일어섭니다. 진세라가 안경을 올립니다. '첨부 7이 반대 의견으로 돼 있던데요.' 한서윤이 고개를 숙입니다. '안건에 영향 없습니다.'");
  assert.deepEqual(getSpeakerLine(node, ["한서윤", "진세라"]), { line: "안건에 영향 없습니다.", fromLead: false, whoAt: [4] });
});

test("a phrase cited in quotes is not said; with nothing said the lead is told, and with no lead nothing", () => {
  const node = scene("강태민", "강태민은 문가을에게 '힘만 세다'는 평을 듣습니다. 강태민이 웃습니다.", "떡집입니다.");
  assert.deepEqual(getSpeakerLine(node, ["강태민", "문가을"]), { line: "떡집입니다.", fromLead: true, whoAt: [] });
  assert.equal(getSpeakerLine({ ...node, lead: undefined }, ["강태민"]).line, "");
});

test("a long speech gives its first whole sentences, and a name in a speech names no one", () => {
  const long = "가".repeat(50);
  const node = scene("오진우", `오진우가 말합니다. '${long}. ${long}. 한서윤 씨는 압니다.' 그가 웁니다. '두 번째 말입니다.'`);
  const { line, whoAt } = getSpeakerLine(node, ["오진우", "한서윤"]);
  assert.equal(line, `${long}.`);
  // 「…압니다.' 그가 웁니다.」 is two sentences: a closed speech ends one (proseSentences.js).
  assert.deepEqual(whoAt, [1, 5]);
});

test("every scene's balloon is words of its own text or its lead", () => {
  for (const [id, node] of Object.entries(nodes)) {
    if (!node.speaker || !node.text) continue;
    const { line, fromLead } = getSpeakerLine(node, SPEAKER_NAMES);
    if (!line) continue;
    assert.ok(fromLead ? line === node.lead : node.text.includes(line), `${id}: "${line}" is not the scene's`);
    assert.ok(fromLead || line.length <= 80 || !line.includes(". "), `${id}: the balloon is one line, not a speech`);
  }
});

test("its speech and its boxes are the speech marks' and the caption boxes' own, in every scene", () => {
  for (const [id, node] of Object.entries(nodes)) {
    const text = node.text ?? "";
    const said = markProse(text).filter((segment) => segment.marks.includes("say"));
    const marked = said.map((segment) => segment.text).join("");
    assert.equal(speechSpans(text).map(({ start, end }) => text.slice(start, end)).join(""), marked, `${id}: the speech is the marks' speech`);
    const sentences = captionSentences(text);
    assert.equal(markLines(sentences).length, sentences.length, id);
  }
  // One cut for all three (caption-split): the boxes, their sentence counts and the balloon's box numbers.
  assert.match(source("components/Prose.jsx"), /captionBoxes\(text\)/, "ProseCaptions counts the boxes' own sentences");
  assert.doesNotMatch(source("components/Prose.jsx"), /\.split\(/, "ProseCaptions cuts nothing of its own");
  assert.match(source("gauntlet/speakerLine.js"), /return sentenceTexts\(text\);/, "the balloon counts proseSentences.js's sentences");
  assert.match(source("components/proseMarks.js"), /for \(const sentence of proseSentences\(source\)\)/, "the boxes are proseSentences.js's sentences");
});

test("the briefing prints the question as 당신의 판단 and the reveal prints the voice without quotes", () => {
  // The words are the screens' copy tables (src/copy/briefing.js, src/copy/reveal.js), read by key.
  assert.match(source("gauntlet/SceneBriefing.jsx"), /<b>\{briefingCopy\.yourCall\}<\/b>\s+<p><Prose text=\{question\} \/><\/p>/);
  assert.match(source("copy/briefing.js"), /yourCall: "당신의 판단"/);
  const reveal = source("components/DecisionReveal.jsx");
  assert.doesNotMatch(reveal, /"\{decisionReveal\.spokenChoice\}"/);
  assert.match(reveal, /revealCopy\.yourCall/);
  assert.match(source("copy/reveal.js"), /yourCall: "당신의 판단"/);
  // The witness records' labels are the ending's copy table (src/copy/ending.js, 다국어 틀).
  const result = source("screens/ResultScreen.jsx");
  for (const key of ["first", "longest", "branch"]) assert.ok(result.includes(`label: endingCopy.endingWords.witness.${key}`), key);
  const endingWords = source("copy/ending.js");
  for (const label of ["처음 내린 판단", "가장 오래 붙잡은 판단", "판을 흔든 판단"]) assert.match(endingWords, new RegExp(`: "${label}"`));
});

// A-2 후반, Q-A2-안 (1), 2026-12-08: other people's speech gets a chip only where it is sure.
test("another person's speech is named when the name acts in that sentence or the one before", () => {
  const node = scene("한서윤", "위원장 진세라가 안건을 부릅니다. 진세라가 묻습니다. '첨부 7은요?' 한서윤이 고개를 숙입니다. '반려했습니다.' 진세라가 화면을 넘깁니다. '다음.'");
  assert.deepEqual(getOtherSpeakers(node, ["한서윤", "진세라"]), [{ at: 2, who: "진세라" }, { at: 6, who: "진세라" }]);
});

test("a name further back, a name spoken to, and words cited keep no chip", () => {
  const far = scene("도윤하", "정해린이 전화합니다. 신호가 갑니다. 그가 말을 꺼냅니다. '늦는 건 견뎌요.'");
  assert.deepEqual(getOtherSpeakers(far, ["도윤하", "정해린"]), []);
  const object = scene("오진우", "당신이 서류를 권도현에게 내밉니다. '이거 왜 이래요?'");
  assert.deepEqual(getOtherSpeakers(object, ["오진우", "권도현"]), []);
  const cited = scene("오진우", "강태민은 문가을에게서 '힘만 세다'는 평을 듣습니다.");
  assert.deepEqual(getOtherSpeakers(cited, ["오진우", "강태민", "문가을"]), []);
  // The speaker's own speech is the filled chip (whoAt), not this one.
  const own = scene("진세라", "진세라가 묻습니다. '첨부 7은요?'");
  assert.deepEqual(getOtherSpeakers(own, ["진세라"]), []);
});

test("titles, a message's sender, and English and Japanese names are read the same way", () => {
  assert.deepEqual(getOtherSpeakers(scene("오진우", "한서윤 과장이 펜을 듭니다. '이름이 남아요.'"), ["오진우", "한서윤"]), [{ at: 1, who: "한서윤" }]);
  assert.deepEqual(getOtherSpeakers(scene("오진우", "이민서의 메시지가 옵니다. '연락 왔어요.'"), ["오진우", "이민서"]), [{ at: 1, who: "이민서" }]);
  assert.deepEqual(getOtherSpeakers(scene("Han Seoyun", "Jin Sera asks. 'Attachment 7?' You hand it to Jin Sera. 'Here.'"), ["Han Seoyun", "Jin Sera"]), [{ at: 1, who: "Jin Sera" }]);
  assert.deepEqual(getOtherSpeakers(scene("ハン・ソユン", "チン・セラが尋ねる。'添付7は？'"), ["ハン・ソユン", "チン・セラ"]), [{ at: 1, who: "チン・セラ" }]);
});

test("the briefing draws other people's chips outlined, and only where the speaker has none", () => {
  assert.match(source("components/Prose.jsx"), /data-who-other=\{other\}/);
  assert.match(source("gauntlet/SceneBriefing.jsx"), /others=\{speech\.others\}/);
  assert.match(readFileSync(new URL("../../src/styles/app/briefing.css", import.meta.url), "utf8"), /\.gx-caption\[data-who-other\]::before \{[^}]*border: 1px solid/);
});
