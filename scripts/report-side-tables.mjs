import { parseArgs } from "node:util";
import { CASE_SEQUENCE } from "../src/gameData.js";
import { getAuthorityGate } from "../src/gameLogic.js";
import { getTableRules, STAGED } from "../src/gauntlet/tableUnlocks.js";
import { normalizeRunState } from "../src/gauntlet/gauntletEngine.js";
import { countNarrows, countScouts, isMarkSevenOn, isNextOn, narrowTrustAt, scoutTrustAt } from "../src/gauntlet/nextTableRules.js";
import { SCOUT_NARROW_TRUST, SCOUT_TRUST } from "../src/gauntlet/tableRules.js";
import { SIDE_START_RULE, sideStartResources } from "../src/sideStart.js";
import { advanceSideRun, createSideRun, prepareSidePack } from "../src/state/sideRun.js";
import { createSeasonBot, POPULATION } from "./sim/season-bot.mjs";

/**
 * 게임성 10차 10-a (2026-12-01, 3안): the stories between cases (사건 17-1,
 * side01-side11) start from the run's resources -- what the case before them
 * closed on -- instead of the pack's own. This report plays them that way and
 * says whether the table got harder. Read only: it asserts nothing, is not
 * run in CI and moves nothing check:pressure or check:endings prints.
 *
 * It plays the population `check-endings.mjs` plays (`season-bot.mjs`). For
 * each season and each story, the story is played three times on one paired
 * stream (the same draws, so only the start differs) by the season's own
 * policy: from the pack's resources (`fixed`), from the closing resources of
 * the case before it (`run`) and from the midpoint of the two (`mid`). Each
 * window is played as the season bot plays one (`playWindow`, the trust the
 * run holds paying for a look) and settled by the side screen's own
 * arithmetic (state/sideRun.js `advanceSideRun`).
 *
 * `slot` is the BUST share of the season's own windows in the two cases the
 * story sits between (사건 17 and 18 for 17-1). The guard (user, 12-01): if
 * `run` busts more than 10 percentage points over `slot`, the story starts
 * from the midpoint instead (src/sideStart.js `SIDE_START_RULE`).
 *
 *   node scripts/report-side-tables.mjs [--seasons N] [--seed S]
 */

const { values } = parseArgs({ options: { seasons: { type: "string", default: "40" }, seed: { type: "string", default: "20261201" } } });
const SEASONS = Math.max(1, Number(values.seasons) || 40);
const SEED = Number(values.seed) || 20261201;
const MODES = ["fixed", "run", "mid"];
const SIDE_IDS = ["side10", "side03", "side04", "side01", "side02", "side05", "side06", "side07", "side08", "side09", "side11"];

const packs = new Map();
for (const id of SIDE_IDS) {
  const module = await import(`../src/nodes/${id}.js`);
  packs.set(id, prepareSidePack(module[id]));
}
const { SIDE_CASES } = await import("../src/nodes/sidePacks.js");
const afterOf = new Map(SIDE_CASES.map((entry) => [entry.id, entry.unlockAfter]));

const seasonBot = createSeasonBot({ seed: SEED, staged: STAGED });
const sideBot = createSeasonBot({ seed: SEED ^ 0x5eed, staged: STAGED });

/** One story played to its ending by `policy` from `resources`; the bot's stream is reseeded first, so the modes are paired. */
function playStory(pack, policy, resources, streamSeed, seasonIndex) {
  sideBot.reseed(streamSeed);
  let state = createSideRun(pack, { runId: `bot-${seasonIndex}`, resources });
  let windows = 0;
  let busts = 0;
  for (let step = 0; step < 40 && !state.outcomeChoiceId; step += 1) {
    const node = pack.nodes[state.nodeId];
    const standing = { clueCount: 0, trust: state.resources.trust, legitimacy: state.resources.legitimacy, casesOpened: 0 };
    const open = node.choices.filter((card) => getAuthorityGate(card, standing).unlocked);
    const cards = open.length ? open : node.choices;
    const choice = cards.reduce((best, card) => {
      const score = sideBot.scoreCard(policy, card, state.resources);
      return !best || score > best.score ? { card, score } : best;
    }, null).card;
    const run = normalizeRunState(state.run);
    const rules = getTableRules(pack.id, run, STAGED);
    const window = sideBot.playWindow(
      policy,
      run,
      `side:${seasonIndex}:${run.windowIndex}:${state.nodeId}`,
      rules,
      null,
      state.resources.trust,
      isNextOn(rules) ? narrowTrustAt(countNarrows(state.log)) : SCOUT_NARROW_TRUST,
      isMarkSevenOn(rules) ? scoutTrustAt(countScouts(state.log)) : SCOUT_TRUST,
    );
    const next = advanceSideRun(pack, state, { choice, window });
    if (next === state) break;
    windows += 1;
    if (next.log.at(-1)?.busted) busts += 1;
    state = next;
  }
  return { windows, busts, ending: state.outcomeChoiceId, harm: state.resources.humanCost };
}

const tally = new Map(SIDE_IDS.map((id) => [id, {
  slot: { windows: 0, busts: 0 },
  ...Object.fromEntries(MODES.map((mode) => [mode, { windows: 0, busts: 0, endings: new Map(), stories: 0, harmIn: 0 }])),
}]));

const caseBusts = (log = []) => ({ windows: log.length, busts: log.filter((entry) => entry.threshold?.busted).length });

const started = Date.now();
for (let index = 0; index < SEASONS; index += 1) {
  const archetype = POPULATION[index % POPULATION.length];
  const season = seasonBot.playSeason(index, archetype);
  for (const id of SIDE_IDS) {
    const before = afterOf.get(id);
    const after = CASE_SEQUENCE[CASE_SEQUENCE.indexOf(before) + 1];
    const closed = season.caseResults[before]?.finalResources;
    if (!closed) continue;
    const row = tally.get(id);
    for (const caseId of [before, after]) {
      const counted = caseBusts(season.caseLogs[caseId]);
      row.slot.windows += counted.windows;
      row.slot.busts += counted.busts;
    }
    const pack = packs.get(id);
    for (const mode of MODES) {
      const start = sideStartResources(pack, closed, mode);
      const played = playStory(pack, season.policy, start, (SEED + index * 131 + SIDE_IDS.indexOf(id) * 7919) >>> 0, index);
      const at = row[mode];
      at.stories += 1;
      at.windows += played.windows;
      at.busts += played.busts;
      at.harmIn += start.humanCost;
      at.endings.set(played.ending, (at.endings.get(played.ending) ?? 0) + 1);
    }
  }
}
const seconds = (Date.now() - started) / 1000;

const rate = ({ busts, windows }) => (windows ? (busts / windows) * 100 : null);
const pct = (value) => (value === null ? "-" : `${value.toFixed(1)}%`);
const signed = (value) => (value === null ? "-" : `${value >= 0 ? "+" : ""}${value.toFixed(1)}`);

console.log(`Side tables report: ${SEASONS} seasons, seed ${SEED}, ${STAGED ? "staged" : "whole"} rules, ${seconds.toFixed(1)}s. Rule in the build: ${SIDE_START_RULE}.`);
console.log("slot = BUST share of the season's windows in the case before and the case after the story.");
console.log("fixed/run/mid = BUST share of the story's windows from the pack's resources, the closing resources, their midpoint. Δ = run − slot (pp). endings = endings reached of 3.");
console.log("");
console.log(["story".padEnd(8), "after".padEnd(7), "slot".padStart(7), "fixed".padStart(7), "run".padStart(7), "mid".padStart(7), "Δrun".padStart(7), "Δmid".padStart(7), "harm f/r".padStart(10), "endings f/r/m".padStart(14)].join(" "));
const all = { slot: { windows: 0, busts: 0 }, fixed: { windows: 0, busts: 0 }, run: { windows: 0, busts: 0 }, mid: { windows: 0, busts: 0 } };
let worst = -Infinity;
for (const id of SIDE_IDS) {
  const row = tally.get(id);
  for (const key of Object.keys(all)) {
    all[key].windows += row[key].windows;
    all[key].busts += row[key].busts;
  }
  const slot = rate(row.slot);
  const delta = rate(row.run) === null || slot === null ? null : rate(row.run) - slot;
  const deltaMid = rate(row.mid) === null || slot === null ? null : rate(row.mid) - slot;
  if (delta !== null) worst = Math.max(worst, delta);
  const harm = (mode) => (row[mode].stories ? Math.round(row[mode].harmIn / row[mode].stories) : "-");
  console.log([
    id.padEnd(8), afterOf.get(id).padEnd(7), pct(slot).padStart(7), pct(rate(row.fixed)).padStart(7), pct(rate(row.run)).padStart(7), pct(rate(row.mid)).padStart(7),
    signed(delta).padStart(7), signed(deltaMid).padStart(7), `${harm("fixed")}/${harm("run")}`.padStart(10),
    MODES.map((mode) => row[mode].endings.size).join("/").padStart(14),
  ].join(" "));
}
const allDelta = rate(all.run) - rate(all.slot);
console.log("");
console.log(`all      slot ${pct(rate(all.slot))}, fixed ${pct(rate(all.fixed))}, run ${pct(rate(all.run))} (Δ ${signed(allDelta)}pp), mid ${pct(rate(all.mid))} (Δ ${signed(rate(all.mid) - rate(all.slot))}pp). Worst story Δrun ${signed(worst)}pp.`);
console.log(`guard (+10pp over slot, overall or any story): ${allDelta > 10 || worst > 10 ? "OVER -> start from the midpoint" : "within -> start from the run's resources"}.`);
