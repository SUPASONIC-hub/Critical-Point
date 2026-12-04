/**
 * The README's hall of fame line (D2 「명예 보상」, the owner's Q-사 (1) of
 * 2026-12-04): one line near the top of the README with the hall of fame's
 * first place, rewritten by .github/workflows/readme-hall-of-fame.yml.
 *
 * What the line may show is what the game's ranking screen already shows of
 * the public view (`public_hall_of_fame`, src/hallOfFame.js): the run number
 * (`RUN` and eight characters), the judgment style, the score and the grade.
 * No name, no run id, no time of play: the view holds none, and the line adds
 * none. Every value is held to its shape before it is written, because the
 * line lands in a public Markdown page: a row that does not fit is refused and
 * the README stays as it was.
 *
 * Three lines:
 *   - a first place: the newest board that keeps one (the table's boards
 *     newest first, then the weeks', as readHallOfFame orders them);
 *   - no board with a place yet, a table board still filling: the ranking
 *     screen's own sentence, 「첫 세 자리는 5시즌이 모이면 열립니다 (지금 n/5)」;
 *   - nothing in the view: that sentence without a count.
 *
 * The line sits between two HTML comments (START, END), one line, and only
 * that line is rewritten. A README without exactly one pair is refused.
 *
 *   node scripts/readme-hall-of-fame.mjs --rows <view.json> [--readme README.md]
 *       rewrite the line from the view's rows (an array, or { rows: [...] });
 *       rows that cannot be read leave the README as it was and exit 0 with a
 *       warning (the next day's run reads again). `changed`, `read` and `line`
 *       go to $GITHUB_OUTPUT when it is set.
 *   node scripts/readme-hall-of-fame.mjs --current [--readme README.md]
 *       print the line the README holds now (empty when it has no block).
 */
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

import { HALL_OF_FAME_MIN_SEASONS, readHallOfFame } from "../src/hallOfFame.js";

export const START = "<!-- hall-of-fame:start -->";
export const END = "<!-- hall-of-fame:end -->";

const RUN_TAG = /^[A-Z0-9]{1,8}$/; // the table's own check (20261106010000_hall_of_fame.sql)
const STYLE = /^[A-Z]+(?: [A-Z]+){0,3}$/; // BOARD BREAKER, RISK CUTTER, SYSTEM THINKER, FIELD DECIDER (src/ranking.js)
const RANK = /^[SABC]$/;
const WEEK = /^[0-9]{4}-W[0-9]{2}$/;

const WAITING = `**명예의 전당** · 첫 세 자리는 ${HALL_OF_FAME_MIN_SEASONS}시즌이 모이면 열립니다`;

/** The view's rows out of a JSON export: an array, or an object holding one under `rows`. Throws on anything else. */
export function readViewRows(text) {
  const parsed = JSON.parse(text);
  const rows = Array.isArray(parsed) ? parsed : parsed?.rows;
  if (!Array.isArray(rows)) throw new TypeError("the export holds no array of rows");
  return rows;
}

/** The line for the view's rows. Throws when a first place does not have the shape the view gives it. */
export function hallOfFameLine(viewRows) {
  if (!Array.isArray(viewRows)) throw new TypeError("the view's rows are not an array");
  const boards = readHallOfFame(viewRows);
  const board = boards.find((entry) => entry.places[0]?.place === 1);
  if (board) {
    const { runTag, style, score, rank } = board.places[0];
    const isTable = board.kind === "table";
    if (!RUN_TAG.test(runTag) || !STYLE.test(style ?? "") || !RANK.test(rank ?? "") || !Number.isFinite(score) || score < 0 || !(isTable || WEEK.test(board.board))) {
      throw new TypeError(`board ${JSON.stringify(board.board)}: its first place is not a run number, a style, a score and a grade`);
    }
    const shown = Number.isInteger(score) ? String(score) : score.toFixed(1);
    const where = [isTable ? "본 판" : board.board, ...(board.settledOn ? [] : ["잠정"])].join(" · ");
    return `**명예의 전당 1위** · RUN ${runTag} · ${style} · ${shown}점 · ${rank}랭크 (${where})`;
  }
  // No place anywhere: the newest table board still filling says how far it is, as the ranking screen does.
  const filling = boards.find((entry) => entry.kind === "table" && !entry.settledOn && Number.isInteger(entry.checked) && entry.checked >= 0 && entry.checked < HALL_OF_FAME_MIN_SEASONS);
  return filling ? `${WAITING} (지금 ${filling.checked}/${HALL_OF_FAME_MIN_SEASONS})` : WAITING;
}

/** Where the block's markers sit, or null unless the README has exactly one START with one END after it. */
function findBlock(readme) {
  const start = readme.indexOf(START);
  const end = readme.indexOf(END);
  if (start < 0 || end < start || readme.indexOf(START, start + 1) >= 0 || readme.indexOf(END, end + 1) >= 0) return null;
  return { from: start + START.length, to: end };
}

/** The line the README's block holds now, or null without a block. */
export function readBlock(readme) {
  const block = findBlock(readme);
  return block ? readme.slice(block.from, block.to).trim() : null;
}

/** The README with `line` in its block and nothing else touched. Throws without exactly one block, or on a line that could break out of it. */
export function rewriteBlock(readme, line) {
  const block = findBlock(readme);
  if (!block) throw new Error(`the README needs exactly one ${START} … ${END} block`);
  if (typeof line !== "string" || !line.trim() || /[\r\n<>]/.test(line)) throw new TypeError("the line is one line of text with no tag in it");
  const newline = readme.includes("\r\n") ? "\r\n" : "\n";
  return `${readme.slice(0, block.from)}${newline}${line.trim()}${newline}${readme.slice(block.to)}`;
}

/**
 * The whole step, never throwing: `readme` with the line the rows give, or
 * `readme` itself when the rows cannot be read (a failed query, a row out of
 * shape, a README without its block). `{ text, changed, read, line, reason }`.
 */
export function refreshReadme(readme, rowsText) {
  try {
    const line = hallOfFameLine(readViewRows(rowsText));
    const text = rewriteBlock(readme, line);
    return { text, changed: text !== readme, read: true, line, reason: null };
  } catch (error) {
    return { text: readme, changed: false, read: false, line: null, reason: error?.message ?? String(error) };
  }
}

function main(args) {
  const valueOf = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const readmeFile = valueOf("--readme") ?? "README.md";
  if (args.includes("--current")) {
    console.log(readBlock(readFileSync(readmeFile, "utf8")) ?? "");
    return;
  }
  const rowsFile = valueOf("--rows");
  if (!rowsFile) {
    console.error("Usage: node scripts/readme-hall-of-fame.mjs --rows <view.json> [--readme README.md] | --current [--readme README.md]");
    process.exit(2);
  }
  const readme = readFileSync(readmeFile, "utf8");
  let rowsText = "";
  try {
    rowsText = readFileSync(rowsFile, "utf8");
  } catch {
    // An unread view is a missing file here: refreshReadme says so below.
  }
  const result = refreshReadme(readme, rowsText);
  if (result.changed) writeFileSync(readmeFile, result.text);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `changed=${result.changed}\nread=${result.read}\nline=${result.line ?? ""}\n`);
  if (!result.read) console.log(`::warning title=README의 명예의 전당 줄을 그대로 둡니다::${result.reason}`);
  else console.log(`${result.changed ? "Rewritten" : "Unchanged"}: ${result.line}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
