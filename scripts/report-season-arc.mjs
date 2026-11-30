import { parseArgs } from "node:util";
import { ENDING_GATES } from "../src/gameConstants.js";
import { STAGED } from "../src/gauntlet/tableUnlocks.js";
import { SEASON_STANDING_NEAR } from "../src/seasonStanding.js";
import { addArcSeason, newArcTally, readArcPoint, seasonAt } from "./sim/round-nine.mjs";
import { createSeasonBot, POPULATION } from "./sim/season-bot.mjs";

/**
 * The season's arc, by play style (게임성 9차 9-c and 9-d): read only.
 *
 * 9-c: at case 18 and case 36, the share of seasons whose harm stands at
 * SEASON_STANDING_NEAR (0.8) or more of the collapse line (mean human harm a
 * case over ENDING_GATES.collapseHarmPerCase), and how many of those still end
 * NOT collapsed -- the way back from the line. 9-d: the share of seasons
 * whose nearest other ending at that point (nearestEnding, the act card's
 * line) is the ending the season finally reaches, and the share whose ending
 * as ruled at that point already is.
 *
 * It plays the population `check-endings.mjs` plays (`season-bot.mjs`) on seeds
 * of its own, as report-near-miss.mjs does, so it moves nothing either prints.
 * It asserts nothing and is not run in CI.
 *
 *   node scripts/report-season-arc.mjs [--seasons N] [--seed S]
 */

const { values } = parseArgs({ options: { seasons: { type: "string", default: "40" }, seed: { type: "string", default: "20261130" } } });
const SEASONS = Math.max(1, Number(values.seasons) || 40);
const SEED = Number(values.seed) || 20261130;
const POINTS = ["case18", "case36"];

const { playSeason } = createSeasonBot({ seed: SEED, staged: STAGED });
const groups = new Map();
const group = (name) => {
  if (!groups.has(name)) groups.set(name, newArcTally());
  return groups.get(name);
};

const started = Date.now();
for (let index = 0; index < SEASONS; index += 1) {
  const archetype = POPULATION[index % POPULATION.length];
  const season = playSeason(index, archetype);
  const points = Object.fromEntries(POINTS.map((caseId) => [caseId, readArcPoint(seasonAt(season, caseId))]));
  addArcSeason(group("all"), points, season.ending.id);
  addArcSeason(group(archetype), points, season.ending.id);
}
const seconds = (Date.now() - started) / 1000;

const pct = (part, whole) => (whole ? `${((part / whole) * 100).toFixed(1)}%` : "-");
const header = ["group".padEnd(14), "n".padStart(5), "collapse".padStart(9), ...POINTS.flatMap((caseId) => [
  `${caseId}:near`.padStart(12), "near→ok".padStart(8), "far→coll".padStart(9), "same".padStart(7), "nearest=end".padStart(12),
])].join(" ");

function row(name, tally) {
  return [name.padEnd(14), String(tally.seasons).padStart(5), pct(tally.collapsed, tally.seasons).padStart(9), ...POINTS.flatMap((caseId) => {
    // addArcSeason opens every point for every season, read or not.
    const at = tally.at[caseId];
    return [
      `${pct(at.near, at.read)} ${String(at.near).padStart(3)}`.padStart(12),
      pct(at.nearSurvived, at.near).padStart(8),
      pct(at.farCollapsed, at.far).padStart(9),
      pct(at.sameEnding, at.read).padStart(7),
      pct(at.nearestIsFinal, at.nearestRead).padStart(12),
    ];
  })].join(" ");
}

console.log(`Season arc report: ${SEASONS} seasons, seed ${SEED}, ${STAGED ? "staged" : "whole"} rules, ${seconds.toFixed(1)}s.`);
console.log(`near = harm per case at ${SEASON_STANDING_NEAR} or more of the collapse line (${ENDING_GATES.collapseHarmPerCase}) when the case closed (share, count).`);
console.log("near→ok = of those, share that end NOT collapsed. far→coll = of the rest, share that collapse anyway.");
console.log("same = ending as ruled at that point is the final one. nearest=end = the act card's nearest other ending is the final one (seasons with a nearest line).");
console.log("");
console.log(header);
for (const name of ["all", ...new Set(POPULATION)]) {
  if (groups.has(name)) console.log(row(name, groups.get(name)));
}
