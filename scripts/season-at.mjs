import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

/**
 * F3 (2026-12-02): the season as another commit wrote it, for check:case's
 * branch warnings -- the 판 데이터 지문 (X5) and the 「다시 볼 것」 lines (X2).
 *
 * `loadSeasonAt(root, rev)` copies `src/` and `scripts/season-split.mjs` of
 * `rev` out of git (`git cat-file --batch`, no checkout, no tar) into a fresh
 * folder under the OS temp directory, builds the runtime data there
 * (`buildRuntimeData`, the graph the app ships) and the listed side packs, and
 * removes the folder. Nothing in it is a link, so removing it touches nothing
 * else. Every caller treats a failure (a shallow clone, no merge-base) as
 * 「기준 없음」 and goes on: check:case never fails.
 */
const git = (root, args, input) => {
  const result = spawnSync("git", args, { cwd: root, input, maxBuffer: 1 << 30 });
  if (result.status !== 0) throw new Error(`git ${args[0]}: ${String(result.stderr).trim().split("\n")[0]}`);
  return result.stdout;
};

/** The merge-base of HEAD and the first of `bases` that exists, or null. */
export function mergeBase(root, bases = ["origin/main", "main"]) {
  for (const base of bases) {
    try {
      const sha = String(git(root, ["merge-base", "HEAD", base])).trim();
      if (sha) return sha;
    } catch {
      // try the next name
    }
  }
  return null;
}

/** Writes `prefixes` of `rev` into `dir`, file by file, from one `git cat-file --batch`. */
export function extractTree(root, rev, prefixes, dir) {
  const names = String(git(root, ["ls-tree", "-r", "--name-only", rev, "--", ...prefixes])).split("\n").filter(Boolean);
  const out = git(root, ["cat-file", "--batch"], names.map((name) => `${rev}:${name}`).join("\n") + "\n");
  let at = 0;
  for (const name of names) {
    const headerEnd = out.indexOf(10, at);
    const size = Number(String(out.subarray(at, headerEnd)).trim().split(" ")[2]);
    const body = out.subarray(headerEnd + 1, headerEnd + 1 + size);
    at = headerEnd + 1 + size + 1;
    const file = path.join(dir, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, body);
  }
  return names.length;
}

/**
 * The shipped runtime data and the side packs listed in `dir`'s
 * `src/nodes/sidePacks.js`, and for each id of `localeIds` its en/ja word file
 * (`src/locales/<lang>/nodes/<id>.js`, default export; absent ones left out).
 */
export async function loadSeasonIn(dir, { localeIds = [] } = {}) {
  const url = (file) => pathToFileURL(path.join(dir, file)).href;
  const { buildRuntimeData, loadSeasonTables } = await import(url("scripts/season-split.mjs"));
  const runtime = buildRuntimeData(await loadSeasonTables());
  const sides = {};
  // An older commit may have no side list yet: then no side packs.
  const { SIDE_CASES = [] } = await import(url("src/nodes/sidePacks.js")).catch(() => ({}));
  for (const { id } of SIDE_CASES) {
    const pack = (await import(url(`src/nodes/${id}.js`)))[id];
    if (pack) sides[id] = pack;
  }
  const locales = { en: {}, ja: {} };
  for (const lang of Object.keys(locales)) {
    for (const id of localeIds) {
      const words = await import(url(`src/locales/${lang}/nodes/${id}.js`)).then((module) => module.default, () => undefined);
      if (words) locales[lang][id] = words;
    }
  }
  return { runtime, sides, locales };
}

/** `loadSeasonIn` for the commit `rev`, from a temporary copy. */
export async function loadSeasonAt(root, rev, options = {}) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "cp-season-at-"));
  try {
    extractTree(root, rev, ["src", "scripts/season-split.mjs"], dir);
    // src/*.js are ES modules by the repository's own package.json.
    writeFileSync(path.join(dir, "package.json"), '{ "type": "module" }\n');
    return await loadSeasonIn(dir, options);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// The words of a scene: what a writer changes when the board does not change.
const PROSE_KEYS = new Set(["title", "text", "memo", "label", "question", "lead", "speaker", "phase", "place", "clock", "mood", "clue", "summary", "line", "body", "name", "role", "headline", "note"]);
const ID_LIKE = /^[A-Za-z0-9_.:-]+$/;
// A gate or a link is kept whatever it holds (`requiredAuthority: "FIELD ACCESS"`).
const isBoardKey = (key) => key === "next" || key === "gate" || key.startsWith("required") || /Next$/.test(key);

/**
 * The board without its words: every string dropped unless it reads as an id
 * (`c7_receipt`, `reframe`) or sits under a key no prose uses, and the known
 * word keys dropped whatever they hold. What is left is the ids, `next`,
 * `effect`, `cognition`, the gates (`required*`) and the plans.
 */
export function boardOf(value, key = "") {
  if (PROSE_KEYS.has(key)) return undefined;
  if (typeof value === "string") return isBoardKey(key) || ID_LIKE.test(value) ? value : undefined;
  if (Array.isArray(value)) return value.map((item) => boardOf(item)).filter((item) => item !== undefined);
  if (value && typeof value === "object") {
    const kept = {};
    for (const child of Object.keys(value).sort()) {
      const board = boardOf(value[child], child);
      if (board !== undefined) kept[child] = board;
    }
    return kept;
  }
  return value;
}

const hash = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 12);

/**
 * One fingerprint per unit: each season case (its scenes), each side case (its
 * scenes and endings' effects), and `index` (orders, openings, plans, packs).
 */
export function boardFingerprints({ runtime, sides }) {
  const prints = { index: hash(boardOf({ ...runtime.index, characterProfiles: undefined, roleSpans: undefined, characterOverrides: undefined, sharedEcho: undefined })) };
  for (const [id, bucket] of Object.entries(runtime.cases)) prints[id] = hash(boardOf(bucket.nodes));
  for (const [id, pack] of Object.entries(sides ?? {})) prints[id] = hash(boardOf({ nodes: pack.nodes, outcomes: pack.outcomes, startNode: pack.startNode, startState: pack.startState }));
  return prints;
}

/** The units whose fingerprint differs (added and removed ones too), sorted. */
export function changedUnits(before, after) {
  const units = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...units].filter((unit) => before[unit] !== after[unit]).sort();
}

/**
 * F3 X2: the paths whose Korean changed between two commits while the
 * translation at the same path did not -- the 「다시 볼 것」 of check:case.
 * Each argument is a flat path -> string table (scripts/locale-words.mjs
 * `flatten`). A path new in Korean is not here: check:case already says it is
 * missing. A translation that changed too, or went away, is taken as seen.
 */
export function staleTranslations({ koBefore, koAfter, before, after }) {
  return Object.keys(koAfter)
    .filter((key) => typeof koBefore[key] === "string" && koBefore[key] !== koAfter[key])
    .filter((key) => typeof after[key] === "string" && after[key] === before[key])
    .sort();
}
