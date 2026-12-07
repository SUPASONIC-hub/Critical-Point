/**
 * `npm run check:gloss-count`: the sentences that carry more than one
 * parenthesised gloss, counted per case and language (19-c, 2026-12-07).
 *
 * docs/writing-a-case.md has said since 10-22 that a sentence holds one gloss
 * ("한 문장에 괄호 풀이는 하나") and that no check counts it. The page folds a
 * gloss a save has already seen (src/components/seenGlosses.js), so the
 * sentences that still read as two or three brackets are the ones a new
 * player meets -- the first hour, 프롤로그 01 to 사건 05.
 *
 * This only counts. It always exits 0, it is not in verify:static's CHECKS
 * (scripts/verify-static.mjs), and it holds no ceiling: the season outside the
 * first hour is rewritten in its own pull requests, and the list is what they
 * start from.
 *
 *   node scripts/check-gloss-count.mjs               the table: every case, ko / en / ja
 *   node scripts/check-gloss-count.mjs --list        the sentences too
 *   node scripts/check-gloss-count.mjs --first-hour  프롤로그 01 ~ 사건 05 only (with either)
 *
 * What is read: a scene's `lead` and `text`, the narration check:plain-language
 * reads, cut into sentences the way the page cuts them
 * (src/components/proseSentences.js). Korean scenes are the built season's
 * (src/gameData.js), the other languages their case files
 * (src/locales/<lang>/nodes/<caseId>.js) under the same scene ids.
 *
 * What counts as a gloss: a parenthesis opened after a word, with a letter of
 * the language in it -- the page's `note` mark (src/components/proseMarks.js).
 *   ko  right after the word: 시설자금(기계나 설비를 사는 데 쓰는 돈). A
 *       parenthesis after a space, "(대출 잔액 310억)", is an aside there and
 *       is not counted.
 *   ja  the same, with either width of bracket.
 *   en  after the word or one space, since English writes "term (gloss)"; an
 *       aside written the same way, "(about US$22 million)", counts too.
 *
 * KEPT names the sentences the owner chose to leave (2026-12-07): they are
 * listed on their own line every run and stay out of the table and the warning.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { CASE_SEQUENCE, nodes } from "../src/gameData.js";
import { sentenceTexts } from "../src/components/proseSentences.js";

/** 첫 시간: 프롤로그 01 ~ 사건 05 (19차-후보 19-c). */
const FIRST_HOUR = CASE_SEQUENCE.slice(0, CASE_SEQUENCE.indexOf("case05") + 1);
const LANGS = ["ko", "en", "ja"];
const FIELDS = ["lead", "text"];

/**
 * Sentences left as they are, by `<lang> <scene id>.<field>`. 사건 35's line is
 * the screening system's reason quoted as the screen prints it, so cutting it
 * in two would change the quotation.
 */
const KEPT = new Map([
  ["ko c35_route_system.text", "the screening system's reason, quoted verbatim"],
  ["en c35_route_system.text", "the screening system's reason, quoted verbatim"],
]);

const GLOSS = {
  ko: /[가-힣A-Za-z0-9·]\([^()\n]*[가-힣][^()\n]*\)/g,
  en: /[A-Za-z0-9’'"] ?\([^()\n]*[A-Za-z][^()\n]*\)/g,
  ja: /[^\s(（][(（][^()（）\n]*[\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Han}][^()（）\n]*[)）]/gu,
};

export function glossCount(sentence, lang) {
  return [...String(sentence).matchAll(GLOSS[lang])].length;
}

/** The sentences of one prose string that hold more than one gloss. */
export function crowdedSentences(text, lang) {
  return sentenceTexts(text)
    .map((sentence) => ({ sentence, glosses: glossCount(sentence, lang) }))
    .filter(({ glosses }) => glosses > 1);
}

async function scenesOf(caseId, lang) {
  if (lang === "ko") {
    return Object.keys(nodes)
      .filter((id) => nodes[id].caseId === caseId)
      .sort()
      .map((id) => [id, nodes[id]]);
  }
  const file = path.resolve("src/locales", lang, "nodes", `${caseId}.js`);
  if (!existsSync(file)) return null;
  const words = (await import(pathToFileURL(file).href)).default;
  return Object.entries(words?.nodes ?? {}).sort(([a], [b]) => a.localeCompare(b));
}

async function main() {
  const firstHourOnly = process.argv.includes("--first-hour");
  const list = process.argv.includes("--list");
  const cases = firstHourOnly ? FIRST_HOUR : CASE_SEQUENCE;
  const rows = [];
  const found = [];
  const kept = [];
  for (const caseId of cases) {
    const row = { caseId };
    for (const lang of LANGS) {
      const scenes = await scenesOf(caseId, lang);
      if (!scenes) {
        row[lang] = null;
        continue;
      }
      row[lang] = 0;
      for (const [id, scene] of scenes) {
        for (const field of FIELDS) {
          for (const { sentence, glosses } of crowdedSentences(scene?.[field], lang)) {
            const why = KEPT.get(`${lang} ${id}.${field}`);
            if (why) {
              kept.push({ caseId, lang, id, field, glosses, sentence, why });
              continue;
            }
            row[lang] += 1;
            found.push({ caseId, lang, id, field, glosses, sentence });
          }
        }
      }
    }
    rows.push(row);
  }

  const sum = (subset, lang) => subset.reduce((total, row) => total + (row[lang] ?? 0), 0);
  const cell = (value) => String(value ?? "-").padStart(4);
  console.log("Sentences with more than one parenthesised gloss (lead + text), per case:");
  console.log(`${"case".padEnd(12)}${LANGS.map((lang) => lang.padStart(4)).join("")}`);
  for (const row of rows) console.log(`${row.caseId.padEnd(12)}${LANGS.map((lang) => cell(row[lang])).join("")}`);
  const firstHourRows = rows.filter((row) => FIRST_HOUR.includes(row.caseId));
  console.log(`${"first hour".padEnd(12)}${LANGS.map((lang) => cell(sum(firstHourRows, lang))).join("")}`);
  if (!firstHourOnly) console.log(`${"season".padEnd(12)}${LANGS.map((lang) => cell(sum(rows, lang))).join("")}`);

  if (list) {
    console.log("");
    for (const { caseId, lang, id, field, glosses, sentence } of found) console.log(`${caseId} ${lang} ${id}.${field} (${glosses}): ${sentence}`);
  }
  if (kept.length) {
    console.log("");
    console.log(`Listed exceptions, left as they are and not counted above (${kept.length}):`);
    for (const { caseId, lang, id, field, glosses, sentence, why } of kept) console.log(`  ${caseId} ${lang} ${id}.${field} (${glosses}; ${why}): ${sentence}`);
  }
  const total = LANGS.reduce((all, lang) => all + sum(rows, lang), 0);
  if (total > 0) {
    console.log(
      `warning: ${total} sentences hold more than one gloss (first hour: ${LANGS.map((lang) => `${lang} ${sum(firstHourRows, lang)}`).join(", ")}). ` +
        "docs/writing-a-case.md asks for one a sentence; this check only counts" +
        (list ? "." : "; --list prints them."),
    );
  } else {
    console.log("No sentence holds more than one gloss.");
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
