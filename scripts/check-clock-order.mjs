import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * `npm run check:clock-order` (F3 X3, 2026-12-02): scene clocks that go
 * backwards along the story.
 *
 * It reads the assembled graph the app ships (scripts/season-split.mjs
 * `buildRuntimeData`), reads each scene's Korean `clock` as one of four forms
 * -- a date (「3월 12일 · 09:35」), a countdown (「주주총회까지 D-9」), the day
 * itself (「생중계 당일 · 01:10」, D-0) or hours to go (「발령까지 46h」) -- and
 * follows every `next` of every card. Where both ends read in the same form
 * (the same event, for a countdown) and the scene a card leads to is earlier
 * than the one it leaves, that edge is listed.
 *
 * Passed by:
 *   - a 「판을 다시 짠다」 card (`type: "reframe"`): the hidden route it opens
 *     takes the clock of the scene it was entered from
 *     (src/state/caseRoutes.js `withEnteredClock`, decision Q4 of 12-02);
 *   - a date with a year other than its case's (a look back at 2023);
 *   - the scenes in `FLASHBACKS`, which are set earlier on purpose.
 *
 * Warnings only, for now: the exit code is 0 whatever it finds. The data is
 * left as it is.
 */

/** Scenes set before the scene that leads to them on purpose: id -> why. */
export const FLASHBACKS = {};

const TIME = /(\d{1,2}):(\d{2})|(?<![\d])(\d{1,2})시(?: (\d{1,2})분)?/;
const minutesOf = (clock) => {
  const match = clock.match(TIME);
  if (!match) return null;
  return match[1] !== undefined ? Number(match[1]) * 60 + Number(match[2]) : Number(match[3]) * 60 + Number(match[4] ?? 0);
};

/**
 * One clock read as `{ form, value, minutes }`, or null for a clock none of the
 * forms fit (「19:30」, 「같은 날 밤」). A larger value is later; `minutes` is the
 * time of day when it says one, for two clocks on the same day.
 */
export function readClock(clock, caseYear) {
  const text = String(clock ?? "");
  const year = text.match(/(\d{4})년/);
  if (year && caseYear && Number(year[1]) !== caseYear) return null;
  const date = text.match(/(\d{1,2})월 (\d{1,2})일/);
  if (date) return { form: "date", value: Number(date[1]) * 100 + Number(date[2]), minutes: minutesOf(text.replace(date[0], "")) };
  const countdown = text.match(/([가-힣]+?)(?:까지)? D-(\d+)/);
  if (countdown) return { form: `D ${countdown[1]}`, value: -Number(countdown[2]), minutes: minutesOf(text) };
  const today = text.match(/([가-힣]+) 당일/);
  if (today) return { form: `D ${today[1]}`, value: 0, minutes: minutesOf(text) };
  const hours = text.match(/([가-힣]+?)(?:까지)? (\d+)h\b/);
  if (hours) return { form: `h ${hours[1]}`, value: -Number(hours[2]), minutes: null };
  return null;
}

/** Whether `to` is earlier than `from` in the same form. */
export function goesBack(from, to) {
  if (!from || !to || from.form !== to.form) return false;
  if (to.value !== from.value) return to.value < from.value;
  return from.minutes !== null && to.minutes !== null && to.minutes < from.minutes;
}

const yearOf = (caseId) => (/^prologue01$/.test(caseId) ? 2022 : /^prologue/.test(caseId) ? 2023 : caseId === "final" || Number(caseId.slice(4)) > 18 ? 2026 : 2025);

/** Every edge of the runtime data whose clock goes back: { caseId, from, to, choice, fromClock, toClock }. */
export function backwardEdges(runtime, { flashbacks = FLASHBACKS } = {}) {
  const found = [];
  for (const [caseId, bucket] of Object.entries(runtime.cases)) {
    const year = yearOf(caseId);
    for (const [from, scene] of Object.entries(bucket.nodes)) {
      const fromClock = readClock(scene.clock, year);
      if (!fromClock) continue;
      for (const choice of scene.choices ?? []) {
        if (choice.type === "reframe" || !choice.next || choice.next in flashbacks) continue;
        const target = bucket.nodes[choice.next];
        if (!target) continue;
        if (goesBack(fromClock, readClock(target.clock, year))) found.push({ caseId, from, to: choice.next, choice: choice.id, fromClock: scene.clock, toClock: target.clock });
      }
    }
  }
  // One line per scene pair: several cards often lead the same way.
  const seen = new Set();
  return found.filter((edge) => {
    const key = `${edge.from}>${edge.to}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function main() {
  const { buildRuntimeData, loadSeasonTables } = await import("./season-split.mjs");
  const edges = backwardEdges(buildRuntimeData(await loadSeasonTables()));
  console.log(`check:clock-order (경고만, 실패하지 않음): 시각이 거꾸로 가는 간선 ${edges.length}개`);
  for (const edge of edges) console.log(`  ${edge.caseId} ${edge.from} 「${edge.fromClock}」 -> ${edge.to} 「${edge.toClock}」 (${edge.choice})`);
  process.exitCode = 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
