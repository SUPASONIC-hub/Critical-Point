import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { convert } from "fontverter";
import * as hb from "harfbuzzjs";
import { FONT_OUTPUT, REST_FONT_OUTPUT } from "./font-charset.mjs";

/**
 * `npm run check:notice-width`: every edge notice fits its one-line pill on a
 * 360px phone, in every language, with no ellipsis.
 *
 * On a phone the notice is a one-line pill (edge-pill.css, Q-E1알림en 3안,
 * 2026-12-09) and a line longer than the pill ends in 「…」. Linux CI found
 * English 사건 49 6-31px over and Japanese 사건 19 37-45px over (E1 오후 스윕,
 * run 48272382893); the user's choice Q-E1말줄임 (1) was to shorten the
 * lines and keep them short with a check that needs no browser.
 *
 * The widths are shaped here with HarfBuzz from the font the page ships
 * (src/assets/fonts, Pretendard as Critical Point Sans), the sender bold
 * (700, the browser's `b`) at 12px and the line regular at 13px in the corner,
 * 12px and 12px on the top band. Japanese is set in the system's CJK face
 * (src/locales/ja/index.js), whose kana, kanji and full-width marks are one
 * em each; anything else in a Japanese line is measured with Pretendard.
 * Measured against that CI run: 사건 19 ja 45px over at 360 here and there,
 * Korean within 5px (wider here); Latin see LATIN_SLACK.
 *
 * The room is edge-pill.css's and messages.css's at 360px wide:
 * - corner: max-width 100vw - 16px (344), face 24 + gap 6, the bubble's
 *   padding 10+10 and border 1+1, the sender, a gap 6, then the line;
 * - top band (over a card): 360 less padding 12+12, face 18 + gap 6, the
 *   sender, a gap 6, then the line.
 * The screen-reader-only kind label takes no room. A change to those rules
 * changes ROOM below.
 */

const WIDTH = 360;
export const ROOM = Object.freeze({
  corner: { line: 13, name: 12, room: WIDTH - 16 - 24 - 6 - 22 - 6 },
  top: { line: 12, name: 12, room: WIDTH - 24 - 18 - 6 - 6 },
});
export const LANGUAGES = Object.freeze(["ko", "en", "ja"]);
/**
 * Latin and marks are read this much wider than HarfBuzz sets them. Chrome on
 * Linux drew the English pill 2-5% wider than the font's own advances in that
 * CI run (Hangul and kana came out as shaped), so the check takes the most it saw.
 */
export const LATIN_SLACK = 1.05;

/** A Hangul syllable or jamo, drawn as the font shapes it. */
const isHangul = (code) => (code >= 0xac00 && code <= 0xd7a3) || (code >= 0x1100 && code <= 0x11ff) || (code >= 0x3130 && code <= 0x318f);

/** A kana, kanji or full-width mark, set one em wide by the Japanese system face. */
export function isFullWidth(char) {
  const code = char.codePointAt(0);
  return (code >= 0x3000 && code <= 0x30ff) || (code >= 0x3400 && code <= 0x9fff) || (code >= 0xff01 && code <= 0xff60) || (code >= 0xffe0 && code <= 0xffe6);
}

/** The two shipped font files as HarfBuzz faces, with the characters each carries. */
export async function loadFaces(root = process.cwd()) {
  const faces = [];
  for (const file of [FONT_OUTPUT, REST_FONT_OUTPUT]) {
    const sfnt = await convert(readFileSync(path.resolve(root, file)), "sfnt");
    const face = new hb.Face(new hb.Blob(sfnt));
    faces.push({ face, upem: face.upem, has: new Set(face.collectUnicodes()), fonts: new Map() });
  }
  return faces;
}

function fontAt(entry, weight) {
  if (!entry.fonts.has(weight)) {
    const font = new hb.Font(entry.face);
    font.setScale(entry.upem, entry.upem);
    font.setVariations([new hb.Variation("wght", weight)]);
    entry.fonts.set(weight, font);
  }
  return entry.fonts.get(weight);
}

function shapeRun(entry, text, size, weight) {
  const buffer = new hb.Buffer();
  buffer.addText(text);
  buffer.guessSegmentProperties();
  hb.shape(fontAt(entry, weight), buffer);
  const advance = buffer.getGlyphPositions().reduce((sum, glyph) => sum + glyph.xAdvance, 0);
  buffer.destroy?.();
  return (advance / entry.upem) * size;
}

/** The width in px of `text` at `size` and `weight`, set as `language` sets it. */
export function measure(faces, text, { size, weight, language }) {
  let width = 0;
  let run = "";
  let runKey = null;
  let runFace = null;
  let runSlack = 1;
  const flush = () => {
    if (run) width += shapeRun(runFace, run, size, weight) * runSlack;
    run = "";
  };
  for (const char of text) {
    if (language === "ja" && isFullWidth(char)) {
      flush();
      runKey = null;
      width += size;
      continue;
    }
    const code = char.codePointAt(0);
    const face = faces.find((entry) => entry.has.has(code)) ?? faces[0];
    const slack = isHangul(code) ? 1 : LATIN_SLACK;
    const key = `${faces.indexOf(face)}:${slack}`;
    if (key !== runKey) flush();
    runKey = key;
    runFace = face;
    runSlack = slack;
    run += char;
  }
  flush();
  return width;
}

async function readNotices(root, language) {
  const file = language === "ko" ? "src/copy/edgeNotices.js" : `src/locales/${language}/screens/edgeNotices.js`;
  return (await import(pathToFileURL(path.resolve(root, file)).href)).default.notices;
}

/** The room a line has left beside its sender, in px, where it is tightest (negative = cut). */
export function spareOf(faces, language, from, line) {
  const spare = Object.entries(ROOM).map(([place, { line: lineSize, name: nameSize, room }]) => {
    const name = measure(faces, from, { size: nameSize, weight: 700, language });
    const text = measure(faces, line, { size: lineSize, weight: 400, language });
    return { place, spare: room - name - text };
  });
  return spare.reduce((a, b) => (b.spare < a.spare ? b : a));
}

/** Every line of every notice with its tightest room left, in px (negative = cut). */
export async function measureNotices(root = process.cwd()) {
  const faces = await loadFaces(root);
  const rows = [];
  for (const language of LANGUAGES) {
    const notices = await readNotices(root, language);
    for (const [caseId, kinds] of Object.entries(notices)) {
      kinds.forEach(([from, ...lines], kind) => {
        lines.forEach((line, index) => {
          const { place, spare } = spareOf(faces, language, from, line);
          rows.push({ language, caseId, kind: kind ? "mail" : "messenger", index, from, line, place, spare });
        });
      });
    }
  }
  return rows;
}

async function main() {
  const argv = process.argv.slice(2);
  const rows = await measureNotices();
  const cut = rows.filter((row) => row.spare < 0);
  if (argv.includes("--list")) {
    for (const row of [...rows].sort((a, b) => a.spare - b.spare).slice(0, Number(argv[argv.indexOf("--list") + 1]) || 20)) {
      console.log(`${row.spare.toFixed(1).padStart(6)}px  ${row.language} ${row.caseId} ${row.kind}[${row.index}] (${row.place}) ${row.from}: ${row.line}`);
    }
  }
  if (cut.length) {
    console.error(`check:notice-width: ${cut.length} edge notice line(s) end in an ellipsis on a ${WIDTH}px phone (src/copy/edgeNotices.js, src/locales/*/screens/edgeNotices.js):`);
    for (const row of cut) console.error(`  ${row.language} ${row.caseId} ${row.kind}[${row.index}] ${(-row.spare).toFixed(1)}px over (${row.place}): ${row.from}: ${row.line}`);
    process.exit(1);
  }
  const least = rows.reduce((a, b) => (b.spare < a.spare ? b : a));
  console.log(`check:notice-width: ${rows.length} edge notice lines fit the ${WIDTH}px pill; least room ${least.spare.toFixed(1)}px (${least.language} ${least.caseId}).`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
