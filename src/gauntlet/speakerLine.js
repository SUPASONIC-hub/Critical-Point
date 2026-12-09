import { pairedQuotes, sentenceTexts } from "../components/proseSentences.js";

/**
 * What the speaker's balloon on the briefing page says (A-2 = D-2, 2026-10-23).
 *
 * The balloon beside the portrait held the scene's `question`, and 1,118 of the
 * 1,129 questions are the narrator asking the player ("…하겠습니까?"), some of
 * them naming the very speaker in the third person ("오진우가 묻습니다"). So
 * the question is now its own box, 「당신의 판단」, with no tail, and the
 * balloon carries what the speaker says in the scene. Nothing is rewritten:
 * the words are the scene's own, without their quotes, and a long speech gives
 * only its first sentences (the whole of it stays in the story's boxes).
 *
 * Nothing in the data says who speaks a line, so a speech ('…') is given to
 * the person the narration last named before it (`names`, every speaker,
 * SPEAKER_NAMES; a
 * name inside a speech does not count). The balloon is the first speech given
 * to the scene's speaker that is said rather than cited. A scene where none is gives its `lead` instead
 * (`fromLead`, drawn as a caption, not a balloon), and one with neither gives
 * no balloon: a wrong mouth is worse than none.
 *
 * `whoAt` are the caption boxes (captionSentences of `text`) that hold the
 * speaker's speech. They wear a name chip. Speech given to anyone else keeps
 * no chip. scripts/report-speaker-lines.mjs lists the scenes to read.
 *
 * The file is a chunk of its own (SPEAKER_LINE in vite.config.js). It imports
 * only proseSentences.js, which imports nothing, so neither proseMarks.js nor
 * speakerPortraits.js is pulled out of the chunks they live in. The caption
 * boxes' sentences are that one shared cut (caption-split, 2026-11-03); the
 * speech marks' quotes are written here again, and
 * tests/unit/speaker-line.test.mjs holds them equal.
 */
export function getSpeakerLine(node, names = []) {
  const text = String(node?.text ?? "");
  const spans = speechSpans(text);
  const owners = speechOwners(text, spans, names);
  const theirs = spans.filter((span, index) => node?.speaker && owners[index] === node.speaker);
  const said = theirs.find((span) => isSaid(text, span));
  if (!said) return { line: node?.lead ?? "", fromLead: Boolean(node?.lead), whoAt: [] };

  const boxOf = sentenceOf(text);
  const whoAt = [...new Set(theirs.map((span) => boxOf(span.start)))];
  const { start, end } = said;
  return { line: firstSentences(text.slice(start + 1, end - 1).trim()), fromLead: false, whoAt };
}

/**
 * Where the speech in a prose string is: `{ start, end }`, quotes included,
 * `end` past the closing one. The quotes are proseSentences.js's (pairedQuotes):
 * an apostrophe in a word or a plural possessive is not a quote, and an
 * unmatched last quote opens nothing.
 */
export function speechSpans(text = "") {
  const quotes = pairedQuotes(text);
  const spans = [];
  for (let pair = 0; pair + 1 < quotes.length; pair += 2) spans.push({ start: quotes[pair], end: quotes[pair + 1] + 1 });
  return spans;
}

/** The scene's sentences, as the caption boxes count them (proseSentences.js, Prose.jsx ProseCaptions). */
export function captionSentences(text = "") {
  return sentenceTexts(text);
}

/**
 * Speech given to someone other than the scene's speaker, where that is sure
 * (A-2 후반, Q-A2-안 (1), 2026-12-08): `[{ at, who }]`, `at` the caption
 * sentence the speech starts in (captionSentences, as `whoAt` counts) and
 * `who` the name. Sure means the name is in that sentence or the one just
 * before it ("진세라가 묻습니다. '…'"); a name further back may have handed
 * the line to a "그가" or to someone unnamed, and a wrong mouth is worse than
 * none, so those keep no chip. The name must also be the one acting -- "진세라가",
 * "한서윤 과장은", "도윤하의 문자" -- and not the one spoken to ("권도현에게",
 * "오진우를"): namesTheSpeaker. Words cited in quotes are not speech here
 * either. The briefing draws these as an outlined chip (ProseCaptions
 * `others`), the speaker's own staying the filled one.
 */
export function getOtherSpeakers(node, names = []) {
  const text = String(node?.text ?? "");
  const spans = speechSpans(text);
  if (spans.length === 0) return [];
  const mentions = speechMentions(text, spans, names);
  const at = sentenceOf(text);
  const others = [];
  spans.forEach((span, index) => {
    const mention = mentions[index];
    if (!mention || mention.name === node?.speaker || !isSaid(text, span)) return;
    const sentence = at(span.start);
    if (sentence - at(mention.at) > 1 || !namesTheSpeaker(text, mention)) return;
    others.push({ at: sentence, who: mention.name });
  });
  return others;
}

// Titles that may stand between a name and its particle ("한서윤 과장이"). The Japanese is written as code points: the Korean face has no kanji or kana, and check:fonts reads strings.
const ja = (...points) => String.fromCodePoint(...points);
const TITLES = ["대표|과장|팀장|지점장|부행장|대리|조사역|실장|상무|이사장|위원장|회장|부장|차장|국장|기자|변호사|검사|감독|의원|교수|선배|씨|님", ja(0x4EE3, 0x7406), ja(0x8AB2, 0x9577), ja(0x30C1, 0x30FC, 0x30E0, 0x9577), ja(0x4EE3, 0x8868), ja(0x526F, 0x982D, 0x53D6), ja(0x8ABF, 0x67FB, 0x5F79), ja(0x652F, 0x5E97, 0x9577), ja(0x5BA4, 0x9577), ja(0x5E38, 0x52D9), ja(0x90E8, 0x9577), ja(0x8A18, 0x8005), ja(0x3055, 0x3093)].join("|");
// Korean: the name as subject or topic, or the sender of a message. Japanese: ga, wa, mo, or no + a message.
const JA_SUBJECT = `[${ja(0x304C, 0x306F, 0x3082)}]|${ja(0x306E)}(?:${[ja(0x30E1, 0x30C3, 0x30BB, 0x30FC, 0x30B8), ja(0x30E1, 0x30FC, 0x30EB), ja(0x96FB, 0x8A71), ja(0x58F0), ja(0x30E1, 0x30E2), ja(0x8FD4, 0x4FE1)].join("|")})`;
const SUBJECT = new RegExp(`^\\s?(?:${TITLES})?(?:[이가은는도](?=[\\s,.]|$)|의 (?:문자|메시지|전화|쪽지|알림|혼잣말|목소리|답장|메일)|${JA_SUBJECT})`);
// English: the name opens its sentence (after a title) or says something.
const SAYS = /^(?:’s (?:message|text|note|voice|call)|,? (?:says|asks|adds|answers|replies|writes|whispers|mutters|calls out|cuts in|goes on)\b)/;

/** Whether the name at `mention` is the one acting in its sentence, not the one acted on. */
function namesTheSpeaker(text, { at, name }) {
  const after = text.slice(at + name.length, at + name.length + 16);
  if (SUBJECT.test(after) || SAYS.test(after)) return true;
  if (!/[A-Za-z]/.test(name)) return false;
  const before = text.slice(0, at);
  const opening = before.slice(Math.max(before.lastIndexOf(". "), before.lastIndexOf("' "), before.lastIndexOf("? "), before.lastIndexOf("! ")) + 1);
  return /^\s*(?:[A-Z][\w-]*\s+){0,3}$/.test(opening);
}

// Words in quotes run straight into a particle are a phrase cited, not said:
// '확인되지 않은 위험'으로, '은행 총각'으로 불리며. Speech ends a sentence or a clause.
function isSaid(text, span) {
  return /[.?!…~]$/.test(text.slice(span.start + 1, span.end - 1).trim()) || /^(\s|$)/.test(text.slice(span.end, span.end + 1));
}

// Which caption sentence an offset of the paragraph falls in.
function sentenceOf(text) {
  const starts = [];
  let cursor = 0;
  for (const sentence of captionSentences(text)) {
    cursor = text.indexOf(sentence, cursor);
    starts.push(cursor);
    cursor += sentence.length;
  }
  return (offset) => starts.findLastIndex((start) => start <= offset);
}

/** For each speech, the name the narration last gave before it, or null. */
function speechOwners(text, spans, names) {
  return speechMentions(text, spans, names).map((mention) => mention?.name ?? null);
}

/** For each speech, where the narration last named someone before it: `{ at, name }`, or null. */
function speechMentions(text, spans, names) {
  const inSpeech = (offset) => spans.some((span) => offset >= span.start && offset < span.end);
  const mentions = [];
  for (const name of names) {
    for (let at = text.indexOf(name); at >= 0; at = text.indexOf(name, at + name.length)) {
      if (!inSpeech(at)) mentions.push({ at, name });
    }
  }
  mentions.sort((a, b) => a.at - b.at);
  return spans.map((span) => mentions.findLast((mention) => mention.at < span.start) ?? null);
}

// A balloon is a line, not a speech: the whole sentences of it that fit in
// BALLOON_CHARACTERS, and at least the first. The rest is in the story's boxes.
const BALLOON_CHARACTERS = 80;

function firstSentences(speech) {
  let line = "";
  for (const sentence of captionSentences(speech)) {
    if (line && line.length + 1 + sentence.length > BALLOON_CHARACTERS) break;
    line = line ? `${line} ${sentence}` : sentence;
  }
  return line;
}
