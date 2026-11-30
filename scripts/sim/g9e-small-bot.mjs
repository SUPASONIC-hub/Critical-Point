/**
 * 9-e design (2026-11-30): check:endings' headline numbers on a small count,
 * for one unlock ladder at a time (UNLOCK_VARIANT=g9e1, or none for main's).
 *   node scripts/sim/g9e-small-bot.mjs [seasons=100]
 * Same seed and population as check-endings.mjs; asserts nothing.
 */
import { STAGED, UNLOCK_VARIANT } from "../../src/gauntlet/tableUnlocks.js";
import { createSeasonBot, POPULATION } from "./season-bot.mjs";

const SEASONS = Math.min(100, Number(process.argv[2]) || 100);
const bot = createSeasonBot({ seed: 20260927, staged: STAGED });
const counts = new Map();
const byArchetype = {};
let busts = 0;
let windows = 0;
let earlyBusts = 0;
let earlyWindows = 0;
const offStrike = {};
const seenCase = {};
const vault = {};
for (let index = 0; index < SEASONS; index += 1) {
  const archetype = POPULATION[index % POPULATION.length];
  const season = bot.playSeason(index, archetype, false);
  counts.set(season.ending.id, (counts.get(season.ending.id) ?? 0) + 1);
  const row = (byArchetype[archetype] ??= { seasons: 0, collapse: 0 });
  row.seasons += 1;
  if (season.ending.id === "collapse") row.collapse += 1;
  busts += season.strain.seasonBusts;
  windows += season.windows;
  for (const caseId of ["case01", "case02", "case03", "case04"]) {
    for (const entry of season.caseLogs?.[caseId] ?? []) {
      earlyWindows += 1;
      if (entry.threshold?.busted) earlyBusts += 1;
      if (entry.threshold?.focus?.mode && entry.threshold.focus.mode !== "strike") offStrike[caseId] = (offStrike[caseId] ?? 0) + 1;
      if (entry.threshold) seenCase[caseId] = (seenCase[caseId] ?? 0) + 1;
      vault[caseId] = (vault[caseId] ?? 0) + (entry.threshold?.pot ?? 0);
    }
  }
}
const pct = (n, d) => `${((100 * n) / Math.max(1, d)).toFixed(1)}%`;
const spread = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([id, n]) => `${id} ${pct(n, SEASONS)}`).join(", ");
console.log(`variant ${UNLOCK_VARIANT ?? "main"} · ${SEASONS} seasons`);
console.log(`endings: ${spread}`);
console.log(`collapse ${pct(counts.get("collapse") ?? 0, SEASONS)}; by archetype ${Object.entries(byArchetype).map(([name, row]) => `${name} ${pct(row.collapse, row.seasons)}`).join(", ")}`);
console.log(`season busts ${(busts / SEASONS).toFixed(2)}/season over ${(windows / SEASONS).toFixed(1)} windows; case01-04 logged entries ${earlyWindows}, busts ${pct(earlyBusts, earlyWindows)}`);
console.log(`case01-04 tables: ${["case01", "case02", "case03", "case04"].map((caseId) => `${caseId} non-STRIKE ${pct(offStrike[caseId] ?? 0, seenCase[caseId] ?? 0)}, mean pot ${Math.round((vault[caseId] ?? 0) / Math.max(1, seenCase[caseId] ?? 0))}`).join("; ")}`);
