import { CASE_SEQUENCE } from "../../src/gameCases.js";

/**
 * The pure pieces of the 게임성 12차 measurements (cp-archive 메모-20261202
 * 게임성-12차-후보.md, 12-f): the boards after a BUST by act and the first
 * hour's BUSTs in a row (report-near-miss.mjs). Read only: nothing here
 * plays, draws or writes.
 */

/** 12-a: the first hour, 프롤로그 01 to 사건 05 (inclusive), as the case's place in the season (1-based). */
export const FIRST_HOUR_LAST = "case05";
export const FIRST_HOUR_CASES = CASE_SEQUENCE.indexOf(FIRST_HOUR_LAST) + 1;

const newCount = () => ({ boards: 0, busts: 0 });

/**
 * The boards after a BUST and the rest, by act. `sequence` is a season's
 * settled windows in order, `{ caseNumber, bust }` (caseNumber 1-based in
 * CASE_SEQUENCE); `actOfCase` maps a case id to its act. A board is "after"
 * when the board before it in the same case went BUST -- the board BLACKOUT
 * deals -- and "fresh" otherwise (a case's first board is fresh). Adds into
 * `into` (act -> { after, fresh }) and returns it.
 */
export function addAfterBust(sequence = [], actOfCase = () => null, into = new Map()) {
  let previous = null;
  for (const entry of sequence) {
    const act = actOfCase(CASE_SEQUENCE[entry.caseNumber - 1]);
    if (!into.has(act)) into.set(act, { after: newCount(), fresh: newCount() });
    const row = into.get(act)[previous && previous.caseNumber === entry.caseNumber && previous.bust ? "after" : "fresh"];
    row.boards += 1;
    if (entry.bust) row.busts += 1;
    previous = entry;
  }
  return into;
}

/** The longest run of BUSTs in a row among the windows of cases 1..`lastCase` (season order, across cases). */
export function longestBustRun(sequence = [], lastCase = FIRST_HOUR_CASES) {
  let longest = 0;
  let run = 0;
  for (const entry of sequence) {
    if (entry.caseNumber > lastCase) continue;
    run = entry.bust ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  return longest;
}

/**
 * Y3 짝 측정 (결정 12-02 Q-Y): `PAIR_RUN=1` starts every season of
 * report-near-miss.mjs and check-endings.mjs on a seed of its own
 * (`pairSeed`), not on where the season before left the bot's stream. A rule
 * that moves one draw then moves only its own season: the hand each season is
 * dealt (listens or not, the heat it cashes at) stays the same under both
 * rules, so two runs differ by the rule alone (scripts/pair-measure.mjs runs
 * the two and prints the lines that differ). Off, the runs are as before.
 */
export const PAIRED = process.env.PAIR_RUN === "1";

/** The seed season `index` starts on in a paired run, from the run's `base` seed. */
export const pairSeed = (base, index) => (base ^ Math.imul(index + 1, 2654435761)) >>> 0;

/**
 * The lines two runs' outputs differ on, in order: `[{ line, a, b }]` (line
 * 1-based; a run that printed fewer lines gives "" there).
 */
export function differingLines(a = "", b = "") {
  const left = a.split(/\r?\n/);
  const right = b.split(/\r?\n/);
  const rows = [];
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const one = left[index] ?? "";
    const two = right[index] ?? "";
    if (one !== two) rows.push({ line: index + 1, a: one, b: two });
  }
  return rows;
}

/** `KEY=VALUE,KEY=VALUE` (empty: nothing) as an env object. */
export function parseEnvList(text = "") {
  return Object.fromEntries(
    text
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const at = part.indexOf("=");
        if (at <= 0) throw new Error(`pair-measure: "${part}" is not KEY=VALUE`);
        return [part.slice(0, at), part.slice(at + 1)];
      }),
  );
}
