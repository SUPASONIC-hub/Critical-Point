import { useEffect, useState } from "react";
import { captionBoxes, markLines, markProse } from "./proseMarks.js";
import { markGlossesSeen, readSeenGlosses } from "./seenGlosses.js";

/**
 * Scene prose with its reading marks (proseMarks.js): speech, figures and
 * glossed words set apart by spans, and nothing else. The words, their order
 * and their punctuation are the string's own, so a screen reader reads what it
 * read before; base-intro-ranking.css draws the marks.
 *
 * A glossed word this save has already seen explained (seenGlosses.js, B-7)
 * is drawn with its bracket folded: the word keeps its dotted underline and
 * becomes a button that unfolds it. The bracket stays in the page, hidden from
 * the eye only, so a screen reader still reads it where it always did.
 */
function FoldedGloss({ term, note }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="pr-term pr-fold" aria-expanded={open} onClick={() => setOpen(!open)}>
        {term.text}
      </button>
      <span className={open ? undefined : "sr-only"}>
        <Marked segments={note} />
      </span>
    </>
  );
}

function Marked({ segments, seen = null }) {
  const out = [];
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    if (seen && segment.marks.includes("term") && seen.has(segment.text)) {
      let end = index + 1;
      while (segments[end]?.marks.includes("note")) end += 1;
      if (end > index + 1) {
        out.push(<FoldedGloss key={index} term={segment} note={segments.slice(index + 1, end)} />);
        index = end - 1;
        continue;
      }
    }
    out.push(
      segment.marks.length ? (
        <span key={index} className={segment.marks.map((mark) => `pr-${mark}`).join(" ")}>
          {segment.text}
        </span>
      ) : (
        segment.text
      ),
    );
  }
  return out;
}

/**
 * What the save had seen explained when this text first drew, and the terms
 * it explains written down once it has: a term explained twice on one page is
 * open in both places, and folded on every page after.
 */
function useSeenGlosses(text, segmentLists) {
  const [seen] = useState(readSeenGlosses);
  useEffect(() => {
    markGlossesSeen(segmentLists.flat().filter((segment, index, all) => segment.marks.includes("term") && all[index + 1]?.marks.includes("note")).map((segment) => segment.text));
    // The segments are made from `text` on every render; `text` is what changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  return seen;
}

export function Prose({ text }) {
  const segments = markProse(text);
  const seen = useSeenGlosses(text, [segments]);
  return <Marked segments={segments} seen={seen} />;
}

/** A list's items, one fact to an item: the case file on the briefing and the table. */
export function ProseItems({ items }) {
  return (items ?? []).map((item) => (
    <li key={item}>
      <Prose text={item} />
    </li>
  ));
}

/**
 * Narration as a strip of caption boxes, two or three sentences to a box (the
 * briefing page; `captionBoxes` says where a box breaks). The boxes are
 * marked as one paragraph, so speech that runs across a break is speech in
 * both boxes. It lives beside the marks rather than in the briefing so the
 * table's chunk carries only the call.
 *
 * `who` names the speaker of the sentences in `whoAt` (their indexes, as
 * speakerLine.js's captionSentences cuts them): a box holding one of them
 * wears a small name chip, drawn from `data-who` so it adds nothing to the
 * box's text. `others` (`[{ at, who }]`, speakerLine.js getOtherSpeakers)
 * are other people's speech: a box with one and none of the speaker's wears
 * their name in an outlined chip, `data-who-other`.
 */
export function ProseCaptions({ text = "", who, whoAt = [], others = [] }) {
  const boxes = captionBoxes(text);
  const lines = markLines(boxes.map((box) => box.text));
  const seen = useSeenGlosses(text, lines);
  // Each box's first sentence and the one after its last, as whoAt counts them.
  const spans = boxes.map((box) => [box.first, box.first + box.count]);
  const inBox = (index) => (at) => at >= spans[index][0] && at < spans[index][1];
  return lines.map((segments, index) => {
    const theirs = who && whoAt.some(inBox(index));
    const other = theirs ? undefined : others.find(({ at }) => inBox(index)(at))?.who;
    return (
      <p key={index} className="gx-caption" data-who={theirs ? who : undefined} data-who-other={other}>
        <Marked segments={segments} seen={seen} />
      </p>
    );
  });
}
