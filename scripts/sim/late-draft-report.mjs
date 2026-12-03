import { STAGED } from "../../src/gauntlet/tableUnlocks.js";
import { DEFAULT_RELIC_POOL, RELIC_SLOTS } from "../../src/gauntlet/relics.js";
import { createNeedDrop, DROP_MODES, formatDraftRow, lateSwaps, toolCombos, topHeldTool } from "./round-eleven.mjs";
import { createSeasonBot, POPULATION, RELIC_DROP_ORDER } from "./season-bot.mjs";

/**
 * 11-d 재측정 (게임성 11차, 결정 Q-J (1), 2026-12-02). check:endings' 11-d line
 * found one five-tool set at the season's end for every archetype, and 0.4% of
 * the closes after case10 swapping a tool; its bot puts a tool down by a fixed
 * order (RELIC_DROP_ORDER). This plays check:endings' population (the same
 * archetypes in turn, the tools that need no unlock) once per way of putting
 * a tool down (round-eleven.mjs `createNeedDrop`) and prints 11-d's numbers
 * for each. Not a check -- it asserts nothing and no CI step runs it; the
 * checks keep the fixed order.
 *
 *   node scripts/sim/late-draft-report.mjs              order, season, act
 *   node scripts/sim/late-draft-report.mjs act          one mode
 *   LATE_DRAFT_SEASONS=80 node scripts/sim/late-draft-report.mjs
 *
 * Every mode plays the same seasons on the same seeds (one reseed a season),
 * so a row differs from "order" only by what its drops changed.
 */
const SEASONS = Number(process.env.LATE_DRAFT_SEASONS) || 600;
const modes = process.argv.slice(2).filter((arg) => DROP_MODES.includes(arg));
const ARCHETYPE_NAMES = [...new Set(POPULATION)];
const pct = (part, whole) => (whole ? `${((100 * part) / whole).toFixed(1)}%` : "-");

function playMode(mode) {
  const bot = createSeasonBot({ seed: 20260927, staged: STAGED, drop: createNeedDrop(mode, RELIC_DROP_ORDER) });
  const rows = [];
  for (let index = 0; index < SEASONS; index += 1) {
    bot.reseed((20261202 + Math.imul(index + 1, 2654435761)) >>> 0);
    const archetype = POPULATION[index % POPULATION.length];
    // 12-f: the times each tool worked (a verdict's `relicProcs`), read off the windows; watching draws nothing.
    const worked = {};
    const watch = ({ verdict }) => {
      for (const id of verdict.relicProcs ?? []) worked[id] = (worked[id] ?? 0) + 1;
    };
    const season = bot.playSeason(`late:${index}`, archetype, false, watch);
    rows.push({ archetype, relics: season.relics, at07: season.relicsAt?.case07 ?? [], late: lateSwaps(season.caseDynamics), worked });
  }
  return rows;
}

/** 12-f: the times the tools worked, a season: all of them, and the three that worked most. */
function formatWorked(rows) {
  const byTool = {};
  for (const row of rows) for (const [id, times] of Object.entries(row.worked)) byTool[id] = (byTool[id] ?? 0) + times;
  const total = Object.values(byTool).reduce((sum, times) => sum + times, 0);
  const per = (times) => (rows.length ? (times / rows.length).toFixed(1) : "-");
  const top = Object.entries(byTool).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, times]) => `${id} ${per(times)}`).join(", ");
  return `tools worked ${per(total)} a season (${top || "none"})`;
}

const addLate = (rows) => rows.reduce((sum, row) => ({ closes: sum.closes + row.late.closes, swapped: sum.swapped + row.late.swapped }), { closes: 0, swapped: 0 });

console.log(`11-d 재측정: ${SEASONS} seasons a mode, the population in turn (${POPULATION.join(", ")}); ${DEFAULT_RELIC_POOL.length} tools in the draft, ${RELIC_SLOTS} slots; ties at the top read 동점(a=b)`);
for (const mode of modes.length ? modes : DROP_MODES) {
  const started = Date.now();
  const rows = playMode(mode);
  const combos = toolCombos(rows.map((row) => row.relics));
  console.log(`drop ${mode}: ${formatDraftRow("all", combos, addLate(rows))}; commonest set ${combos.top}; most held at the end ${topHeldTool(rows.map((row) => row.relics)).label}; ${formatWorked(rows)} (${((Date.now() - started) / 1000).toFixed(0)}s)`);
  for (const name of ARCHETYPE_NAMES) {
    const mine = rows.filter((row) => row.archetype === name);
    const late = addLate(mine);
    console.log(`  ${name}: ${formatDraftRow(name, toolCombos(mine.map((row) => row.relics)), late)}; most held at case07 ${topHeldTool(mine.map((row) => row.at07)).label}, at the end ${topHeldTool(mine.map((row) => row.relics)).label}; seasons ${mine.length}, swapped ${late.swapped} (${pct(late.swapped, late.closes)}); ${formatWorked(mine)}`);
  }
}
