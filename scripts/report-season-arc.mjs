import { parseArgs } from "node:util";
import { ENDING_GATES } from "../src/gameConstants.js";
import { STAGED } from "../src/gauntlet/tableUnlocks.js";
import { SEASON_STANDING_NEAR } from "../src/seasonStanding.js";
import { addArcSeason, newArcTally, readArcPoint, seasonAt } from "./sim/round-nine.mjs";
import { ARCHETYPES, createSeasonBot, POPULATION, TURNING_HANDS } from "./sim/season-bot.mjs";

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
 * 9-c (12-01): --turns N plays N paired seasons for each hand in TURNING_HANDS
 * (season-bot.mjs): the same season (same stream, reseeded) as the fixed hand
 * and as the hand that turns to people-first at the act card when its line
 * stands at 0.8 or more. The two are one season up to case 18, so the near
 * seasons are the same ones; the rows show how many of them get back.
 * --turn-from F starts the pairs at F (CI shards). --seasons 0 skips the population.
 *
 *   node scripts/report-season-arc.mjs [--seasons N] [--seed S] [--turns N] [--turn-from F]
 */

const { values } = parseArgs({ options: { seasons: { type: "string", default: "40" }, seed: { type: "string", default: "20261130" }, turns: { type: "string", default: "0" }, "turn-from": { type: "string", default: "0" }, json: { type: "string" } } });
const count = (text, fallback) => (Number.isFinite(Number(text)) && text !== "" ? Math.max(0, Math.floor(Number(text))) : fallback);
const SEASONS = count(values.seasons, 40);
const TURNS = count(values.turns, 0);
const TURN_FROM = count(values["turn-from"], 0);
const SEED = Number(values.seed) || 20261130;
const POINTS = ["case18", "case36"];

const { playSeason, reseed } = createSeasonBot({ seed: SEED, staged: STAGED, archetypes: { ...ARCHETYPES, ...TURNING_HANDS } });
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
// 9-c: the pairs. Season indexes from 1,000,000 keep their tables apart from the population's.
const pairs = [];
for (let index = TURN_FROM; index < TURN_FROM + TURNS; index += 1) {
  for (const turning of Object.keys(TURNING_HANDS)) {
    const fixed = turning.split("→")[0];
    const seasonIndex = 1_000_000 + index;
    const pairSeed = (Math.imul(SEED ^ seasonIndex, 2654435761) >>> 0) || 1;
    const played = {};
    for (const name of [fixed, turning]) {
      reseed(pairSeed);
      const season = playSeason(seasonIndex, name);
      const points = Object.fromEntries(POINTS.map((caseId) => [caseId, readArcPoint(seasonAt(season, caseId))]));
      addArcSeason(group(`pair:${name}`), points, season.ending.id);
      played[name] = { line18: points.case18?.line ?? null, line36: points.case36?.line ?? null, ending: season.ending.id, turned: season.policy.turned ?? null };
    }
    pairs.push({ index, hand: fixed, ...Object.fromEntries(Object.entries(played).map(([name, value]) => [name === fixed ? "fixed" : "turning", value])) });
  }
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
if (pairs.length) {
  const same = pairs.filter((pair) => pair.fixed.line18 === pair.turning.line18).length;
  console.log("");
  console.log(`9-c paired seasons ${TURN_FROM}..${TURN_FROM + TURNS - 1}: the fixed hand and the hand that turns (same season to case 18: ${same}/${pairs.length}).`);
  console.log(header);
  for (const turning of Object.keys(TURNING_HANDS)) {
    for (const name of [turning.split("→")[0], turning]) {
      const key = `pair:${name}`;
      if (groups.has(key)) console.log(row(key, groups.get(key)));
    }
    const turned = pairs.filter((pair) => `${pair.hand}→turns` === turning && pair.turning.turned);
    console.log(`  ${turning}: turned ${turned.length} (at case18 ${turned.filter((p) => p.turning.turned === "case18").length}, at case36 ${turned.filter((p) => p.turning.turned === "case36").length})`);
  }
}
if (values.json) {
  const { writeFileSync } = await import("node:fs");
  writeFileSync(values.json, JSON.stringify({ seed: SEED, seasons: SEASONS, turns: TURNS, turnFrom: TURN_FROM, seconds, pairs }, null, 1));
}
