import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";

import rankingWords from "../../src/copy/ranking.js";
import { HALL_OF_FAME_MIN_SEASONS } from "../../src/hallOfFame.js";
import { readmeProblems } from "../../scripts/check-readme.mjs";
import { END, hallOfFameLine, readBlock, readViewRows, refreshReadme, rewriteBlock, START } from "../../scripts/readme-hall-of-fame.mjs";

/**
 * The README's hall of fame line (scripts/readme-hall-of-fame.mjs, the owner's
 * Q-사 (1) of 2026-12-04): what it says for each state of the public view,
 * that only the marked line is rewritten, and that a read that failed leaves
 * the README as it was.
 */

const SCRIPT = fileURLToPath(new URL("../../scripts/readme-hall-of-fame.mjs", import.meta.url));
const README = fileURLToPath(new URL("../../README.md", import.meta.url));
const WORKFLOW = fileURLToPath(new URL("../../.github/workflows/readme-hall-of-fame.yml", import.meta.url));

const WAITING = "**명예의 전당** · 첫 세 자리는 5시즌이 모이면 열립니다";
const page = (line) => `# 임계점\n\n소개\n\n${START}\n${line}\n${END}\n\n## 어떤 게임인가\n\n- 짧게.\n`;

/** A board's rows as the view gives them: one row with no place below the threshold, one row a place above it. */
const filling = (board, checked) => ({ board, kind: board.startsWith("table-") ? "table" : "week", checked_seasons: checked, settled_on: null, updated_on: "2026-12-03", place: null, run_tag: null, score: null, rank: null, style: null, tags: null });
const place = (board, at, runTag, score, { rank = "S", style = "BOARD BREAKER", settled = null, checked = 7 } = {}) => ({ ...filling(board, checked), settled_on: settled, place: at, run_tag: runTag, score, rank, style, tags: [] });

test("nothing in the view: the sentence without a count", () => {
  assert.equal(hallOfFameLine([]), WAITING);
});

test("a table board still filling: the ranking screen's own sentence, with its n/5", () => {
  assert.equal(hallOfFameLine([filling("table-34", 3)]), `${WAITING} (지금 3/5)`);
  // The newest table board's count, whatever order the rows come in; a week's board alone gives no count.
  assert.equal(hallOfFameLine([filling("table-9", 4), filling("table-34", 1), filling("2026-W49", 2)]), `${WAITING} (지금 1/5)`);
  assert.equal(hallOfFameLine([filling("2026-W49", 2)]), WAITING);
  // The sentence is the one the game shows (src/copy/ranking.js `hallProgress`), threshold and all.
  const shown = rankingWords.hallProgress.split(": ")[1].replaceAll("{min}", String(HALL_OF_FAME_MIN_SEASONS)).replace("{count}", "3");
  assert.equal(`${WAITING} (지금 3/5)`, `**명예의 전당** · ${shown}`);
});

test("a first place: run number, style, score and grade, and nothing else of the row", () => {
  const rows = [place("table-34", 2, "SECOND02", 80, { rank: "A" }), place("table-34", 1, "7K2M9QXD", 92), place("table-34", 3, "THIRD003", 71, { rank: "B" })];
  assert.equal(hallOfFameLine(rows), "**명예의 전당 1위** · RUN 7K2M9QXD · BOARD BREAKER · 92점 · S랭크 (본 판 · 잠정)");
  // Settled drops 「잠정」; a score with a fraction keeps one place; the settle date is never written (docs/readme-rules.md 3).
  const settled = hallOfFameLine([place("table-34", 1, "7K2M9QXD", 91.25, { settled: "2026-12-10" })]);
  assert.equal(settled, "**명예의 전당 1위** · RUN 7K2M9QXD · BOARD BREAKER · 91.3점 · S랭크 (본 판)");
  assert.doesNotMatch(settled, /20\d\d-\d\d-\d\d/);
});

test("which board: the newest with a place, tables before weeks, over any board still filling", () => {
  const rows = [filling("table-35", 2), place("2026-W48", 1, "WEEKRUN1", 77, { rank: "A", style: "RISK CUTTER" }), place("table-33", 1, "OLDTABLE", 88, { settled: "2026-12-02" })];
  assert.equal(hallOfFameLine(rows), "**명예의 전당 1위** · RUN OLDTABLE · BOARD BREAKER · 88점 · S랭크 (본 판)");
  assert.equal(hallOfFameLine(rows.slice(0, 2)), "**명예의 전당 1위** · RUN WEEKRUN1 · RISK CUTTER · 77점 · A랭크 (2026-W48 · 잠정)");
});

test("a first place out of shape is refused, not written", () => {
  const bad = [
    place("table-34", 1, "lower123", 92),
    place("table-34", 1, "TOOLONG123", 92),
    place("table-34", 1, "7K2M9QXD", 92, { style: "<b>BOARD</b>" }),
    place("table-34", 1, "7K2M9QXD", 92, { style: "[x](http://example.com)" }),
    place("table-34", 1, "7K2M9QXD", 92, { rank: "S+" }),
    place("table-34", 1, "7K2M9QXD", "many"),
    place("table-34", 1, "7K2M9QXD", -1),
    place("<img>", 1, "7K2M9QXD", 92),
  ];
  for (const row of bad) assert.throws(() => hallOfFameLine([row]), TypeError, JSON.stringify(row));
  assert.throws(() => hallOfFameLine(null), TypeError);
});

test("only the marked line is rewritten", () => {
  const before = page("옛 줄");
  const after = rewriteBlock(before, WAITING);
  assert.equal(after, page(WAITING));
  assert.equal(readBlock(after), WAITING);
  assert.equal(rewriteBlock(after, WAITING), after, "the same line again changes nothing");
  // CRLF pages keep their line ends.
  assert.equal(rewriteBlock(before.replaceAll("\n", "\r\n"), WAITING), page(WAITING).replaceAll("\n", "\r\n"));
});

test("a README without exactly one block, or a line that could leave it, is refused", () => {
  for (const readme of ["# 임계점\n", `${START}\n줄\n`, `${END}\n줄\n${START}\n`, page("줄") + page("줄")]) {
    assert.equal(readBlock(readme), null);
    assert.throws(() => rewriteBlock(readme, WAITING), /exactly one/);
  }
  for (const line of ["", "  ", "두\n줄", `줄 ${END}`, "<b>줄</b>", null]) assert.throws(() => rewriteBlock(page("줄"), line), TypeError);
});

test("refreshReadme: each state of the read", () => {
  const readme = page("옛 줄");
  // No data.
  assert.deepEqual(refreshReadme(readme, "[]"), { text: page(WAITING), changed: true, read: true, line: WAITING, reason: null });
  // n/5, from the Management API's { rows: [...] } as well as a bare array.
  const waiting = refreshReadme(readme, JSON.stringify({ rows: [filling("table-34", 3)] }));
  assert.equal(waiting.line, `${WAITING} (지금 3/5)`);
  assert.equal(waiting.text, page(`${WAITING} (지금 3/5)`));
  // A first place.
  const first = refreshReadme(readme, JSON.stringify([place("table-34", 1, "7K2M9QXD", 92)]));
  assert.equal(readBlock(first.text), "**명예의 전당 1위** · RUN 7K2M9QXD · BOARD BREAKER · 92점 · S랭크 (본 판 · 잠정)");
  // The same answer the next day: nothing to write.
  assert.equal(refreshReadme(first.text, JSON.stringify([place("table-34", 1, "7K2M9QXD", 92)])).changed, false);
});

test("refreshReadme: a read that failed leaves the README as it was", () => {
  const readme = page(`${WAITING} (지금 3/5)`);
  // Nothing came back, an error page came back, an error object came back, a row out of shape came back.
  for (const answer of ["", "<html>502 Bad Gateway</html>", JSON.stringify({ message: "connection refused" }), JSON.stringify([place("table-34", 1, "bad tag", 92)])]) {
    const result = refreshReadme(readme, answer);
    assert.equal(result.text, readme, answer);
    assert.equal(result.changed, false);
    assert.equal(result.read, false);
    assert.equal(result.line, null);
    assert.ok(result.reason);
  }
  // And a README that lost its block is left alone too, whatever the view says.
  assert.equal(refreshReadme("# 임계점\n", "[]").changed, false);
  assert.throws(() => readViewRows("{}"), TypeError);
});

test("the command: writes the file only on a change, and a failed read exits 0 with the file untouched", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "readme-hof-"));
  try {
    const readme = path.join(dir, "README.md");
    const rows = path.join(dir, "view.json");
    const output = path.join(dir, "output.txt");
    const run = (...args) => execFileSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8", env: { ...process.env, GITHUB_OUTPUT: output } });
    writeFileSync(readme, page("옛 줄"));
    writeFileSync(rows, JSON.stringify({ rows: [filling("table-34", 3)] }));
    assert.match(run("--rows", rows, "--readme", readme), /^Rewritten: /);
    assert.equal(readFileSync(readme, "utf8"), page(`${WAITING} (지금 3/5)`));
    assert.equal(run("--current", "--readme", readme).trim(), `${WAITING} (지금 3/5)`);
    assert.match(readFileSync(output, "utf8"), /^changed=true\nread=true\nline=\*\*명예의 전당\*\*/);
    assert.match(run("--rows", rows, "--readme", readme), /^Unchanged: /);
    // The query failed: no file at all, then an error page in its place.
    writeFileSync(output, "");
    assert.match(run("--rows", path.join(dir, "missing.json"), "--readme", readme), /^::warning title=/);
    writeFileSync(rows, "upstream connect error");
    assert.match(run("--rows", rows, "--readme", readme), /^::warning title=/);
    assert.equal(readFileSync(readme, "utf8"), page(`${WAITING} (지금 3/5)`));
    assert.match(readFileSync(output, "utf8"), /^changed=false\nread=false\nline=\n/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the README carries the block, in the header, and still keeps its rules with every line the script can write", () => {
  const readme = readFileSync(README, "utf8");
  const held = readBlock(readme);
  assert.ok(held, "README.md has its hall of fame block");
  assert.ok(readme.indexOf(START) < readme.indexOf("## 어떤 게임인가"), "the line sits above the first section");
  const lines = [hallOfFameLine([]), hallOfFameLine([filling("table-34", 3)]), hallOfFameLine([place("2026-W48", 1, "WWWWWWWW", 100, { style: "SYSTEM THINKER" })])];
  assert.ok(lines.includes(held) || /^\*\*명예의 전당 1위\*\* · RUN [A-Z0-9]{1,8} · /.test(held), `the block holds a line the script writes (got ${held})`);
  const imageBytes = () => 1;
  const before = readmeProblems(readme, { imageBytes }).problems;
  for (const line of lines) assert.deepEqual(readmeProblems(rewriteBlock(readme, line), { imageBytes }).problems, before, line);
});

test("the workflow: main is never written, and the secret and the write permission stay where they are needed", () => {
  const text = readFileSync(WORKFLOW, "utf8");
  const workflow = parseYaml(text);
  assert.deepEqual(workflow.permissions, { contents: "read" });
  const job = workflow.jobs.refresh;
  assert.deepEqual(job.permissions, { contents: "write", "pull-requests": "write" });
  // One push, to the line's own branch; nothing pushes to main and nothing merges.
  const pushes = text.split("\n").filter((line) => /\bgit\b.*\bpush\b/.test(line));
  assert.equal(pushes.length, 1);
  assert.ok(pushes[0].trimEnd().endsWith('"HEAD:refs/heads/$LINE_BRANCH"'), pushes[0]);
  assert.equal(job.env.LINE_BRANCH, "auto/readme-hall-of-fame");
  assert.doesNotMatch(text, /gh pr merge|--auto|refs\/heads\/main/);
  // The database token reaches the read step only, and the read is the view's one SELECT.
  const withToken = job.steps.filter((step) => step.env && "SUPABASE_ACCESS_TOKEN" in step.env).map((step) => step.name);
  assert.deepEqual(withToken, ["See whether an access token is configured", "Read the hall of fame"]);
  assert.match(job.steps.find((step) => step.name === "Read the hall of fame").run, /--hall-of-fame-read-sql/);
  // Actions pinned to a commit, as everywhere.
  for (const step of job.steps.filter((entry) => entry.uses && !entry.uses.startsWith("./"))) assert.match(step.uses, /@[0-9a-f]{40}$/);
});
