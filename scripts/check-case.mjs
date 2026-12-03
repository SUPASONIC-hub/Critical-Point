import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { caseSource, compareWords, flatten, sideSource } from "./locale-words.mjs";
import {
  CASE_DOCS,
  allStrings,
  canonProblems,
  duplicateHeadings,
  findDollar,
  findDuplicateBlocks,
  findLongText,
  findTodo,
  portraitProblems,
  sideNumber,
  speakersOf,
  unnamedSpeakers,
} from "./case-kit.mjs";
import { staleTranslations } from "./season-at.mjs";

/**
 * `npm run check:case -- [ids...] [--docs-only] [--summary | --json]`: writing-a-case.md's
 * checklist for one case, as warnings (N29, scripts/case-kit.mjs). Without
 * ids it reads every side case the release lists. It never fails: the exit
 * code is 0 whatever it finds, and check:changed runs it after its checks
 * for the case files a branch touched, outside the pass/fail count.
 */
const root = process.cwd();
const argv = process.argv.slice(2);
const docsOnly = argv.includes("--docs-only");
const LANGS = ["en", "ja"];

const read = (file) => {
  try {
    return readFileSync(path.join(root, file), "utf8");
  } catch {
    return null;
  }
};
const load = async (file) => (existsSync(path.join(root, file)) ? import(pathToFileURL(path.join(root, file)).href) : null);

const warnings = [];
const warn = (unit, kind, items) => {
  for (const item of items) warnings.push({ unit, kind, item });
};

async function checkCase(id, runtime, base) {
  const side = sideNumber(id) !== null;
  let nodes;
  let words;
  let strings;
  let pack = null;
  if (side) {
    pack = (await load(`src/nodes/${id}.js`))?.[id];
    if (!pack) return warn(id, "파일", [`src/nodes/${id}.js 없음 또는 export const ${id} 없음`]);
    nodes = pack.nodes;
    words = sideSource(pack);
    strings = allStrings({ nodes: pack.nodes, outcomes: pack.outcomes });
  } else {
    const data = (await runtime())?.cases?.[id];
    if (!data) return warn(id, "파일", [`시즌에 ${id} 없음`]);
    nodes = data.nodes;
    words = caseSource(await runtime(), id);
    strings = allStrings(words);
  }
  const speakers = speakersOf(nodes);
  const { getSpeakerPortrait } = await import(pathToFileURL(path.join(root, "src/speakerPortraits.js")).href);
  warn(id, "초상", portraitProblems(speakers, { portraitOf: getSpeakerPortrait, fileExists: (src) => existsSync(path.join(root, "public", src)) }));
  warn(id, "$", findDollar(strings).map((entry) => `한국어 ${entry}`));
  warn(id, "길이", findLongText(nodes));
  warn(id, "TODO", findTodo(strings).map((entry) => `한국어 ${entry}`));
  for (const lang of LANGS) {
    const file = `src/locales/${lang}/nodes/${id}.js`;
    const answer = (await load(file))?.default;
    if (!answer) {
      warn(id, `${lang} 키`, [`${file} 없음`]);
      continue;
    }
    const compared = compareWords(words, answer, lang);
    // F3 X2: Korean changed on this branch, the translation of the same path did not.
    const was = base ? (side ? base.sides[id] && sideSource(base.sides[id]) : base.runtime.cases[id] && caseSource(base.runtime, id)) : null;
    if (was && base.locales[lang][id]) {
      const stale = staleTranslations({ koBefore: flatten(was), koAfter: flatten(words), before: flatten(base.locales[lang][id]), after: flatten(answer) });
      warn(id, `${lang} 다시 볼 것`, stale.map((entry) => `한국어가 바뀜 ${entry}`));
    }
    warn(id, `${lang} 키`, compared.missing.map((entry) => `빠짐 ${entry}`));
    warn(id, `${lang} 키`, compared.stale.map((entry) => `원문에 없음 ${entry}`));
    const answered = allStrings(answer);
    warn(id, "$", findDollar(answered).map((entry) => `${lang} ${entry}`));
    warn(id, "TODO", findTodo(answered).map((entry) => `${lang} ${entry}`));
    const dictionary = await load(`src/locales/${lang}/index.js`);
    warn(id, `${lang} 이름`, unnamedSpeakers(speakers, dictionary?.speakers).map((name) => `speakers에 「${name}」 없음`));
  }
  if (side) warn(id, "canon", canonProblems({ id, pack, canon: read("docs/canon.md") ?? "" }));
}

let runtimeData = null;
const runtime = async () => {
  if (!runtimeData) {
    const { buildRuntimeData, loadSeasonTables } = await import("./season-split.mjs");
    runtimeData = buildRuntimeData(await loadSeasonTables());
  }
  return runtimeData;
};

/**
 * F3 X2 (2026-12-02): the season at the merge-base (scripts/season-at.mjs),
 * for the 「[en 다시 볼 것]」/「[ja 다시 볼 것]」 warnings. No merge-base, or a
 * copy that will not load, and the warnings are simply not given.
 */
async function baseSeason(ids) {
  try {
    const { loadSeasonAt, mergeBase } = await import("./season-at.mjs");
    const sha = mergeBase(root);
    return sha ? await loadSeasonAt(root, sha, { localeIds: ids }) : null;
  } catch {
    return null;
  }
}

let ids = argv.filter((arg) => !arg.startsWith("--"));
if (!ids.length && !docsOnly) {
  const { SIDE_CASES } = await import(pathToFileURL(path.join(root, "src/nodes/sidePacks.js")).href);
  ids = SIDE_CASES.map((entry) => entry.id);
}
if (!docsOnly) {
  const base = await baseSeason(ids);
  for (const id of ids) {
    try {
      await checkCase(id, runtime, base);
    } catch (error) {
      warn(id, "읽기", [String(error?.message ?? error).split("\n")[0]]);
    }
  }
}
for (const doc of CASE_DOCS) {
  const text = read(doc);
  if (text === null) continue;
  const blocks = findDuplicateBlocks(text);
  warn(doc, "중복", blocks.map(({ from, to, firstAt, lines }) => `줄 ${from}~${to}(${lines}줄)이 줄 ${firstAt}부터와 같음`));
  // A heading inside a block already reported is that block, not a second finding.
  const inBlock = (line) => blocks.some(({ from, to }) => line >= from && line <= to);
  const headings = duplicateHeadings(text).filter(({ at }) => !at.slice(1).every(inBlock));
  warn(doc, "중복", headings.map(({ heading, at }) => `같은 제목 ${heading} (줄 ${at.join(", ")})`));
}
const credits = read("docs/portrait-credits.md") ?? "";
warn("docs/portrait-credits.md", "TODO", credits.split(/\r?\n/).filter((line) => line.startsWith("|") && /\bTODO\b/.test(line)).map((line) => line.slice(0, 60)));

/**
 * F3 X5 (2026-12-02): the 판 데이터 지문. The assembled graph and the listed
 * side packs with their words taken out (scripts/season-at.mjs `boardOf`: ids,
 * `next`, `effect`, `cognition`, gates, plans), hashed per case and compared
 * with the merge-base's. 「같음」 says a branch changed words only; 「다름」
 * names the cases whose board moved -- a warning, never a failure.
 */
async function boardLine() {
  try {
    const { boardFingerprints, changedUnits, loadSeasonAt, loadSeasonIn, mergeBase } = await import("./season-at.mjs");
    const base = mergeBase(root);
    if (!base) return "판 데이터 지문: 기준 없음 (merge-base를 찾지 못함)";
    const changed = changedUnits(boardFingerprints(await loadSeasonAt(root, base)), boardFingerprints(await loadSeasonIn(root)));
    const at = `merge-base ${base.slice(0, 8)}`;
    if (!changed.length) return `판 데이터 지문: 같음 (${at}, 글만 바뀜)`;
    return `판 데이터 지문: 다름 (${at}) — 판이 바뀐 곳 ${changed.length}: ${changed.slice(0, 12).join(", ")}${changed.length > 12 ? " …" : ""}`;
  } catch (error) {
    return `판 데이터 지문: 기준 없음 (${String(error?.message ?? error).split("\n")[0]})`;
  }
}

// N47 (2026-11-18): `--json` is what report:season-ready reads, `--summary`
// the one line a case that a side case PR gets (.github/workflows/case-check.yml).
if (argv.includes("--json")) {
  console.log(JSON.stringify({ ids, warnings }));
} else if (argv.includes("--summary")) {
  const { summaryLines } = await import("./season-ready.mjs");
  console.log([...summaryLines(ids, warnings), await boardLine()].join("\n"));
} else {
  const units = [...new Set(warnings.map((entry) => entry.unit))];
  console.log(`check:case (경고만, 실패하지 않음): ${ids.length ? ids.join(", ") : "문서만"} — 경고 ${warnings.length}개`);
  for (const unit of units) {
    const mine = warnings.filter((entry) => entry.unit === unit);
    console.log(`  ${unit} (${mine.length})`);
    const kinds = [...new Set(mine.map((entry) => entry.kind))];
    for (const kind of kinds) {
      const items = mine.filter((entry) => entry.kind === kind).map((entry) => entry.item);
      const shown = items.slice(0, 8);
      console.log(`    [${kind}] ${shown.join(" / ")}${items.length > shown.length ? ` / … +${items.length - shown.length}` : ""}`);
    }
  }
}
process.exitCode = 0;
