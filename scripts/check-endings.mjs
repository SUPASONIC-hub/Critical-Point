import assert from "node:assert/strict";
import { CASE_SEQUENCE, nodes } from "../src/gameData.js";
import { getEndingVariant, LOGIC_SLACK_STREAK, VAULT_SLACK_PER_CASE } from "../src/gameLogic.js";
import { AUDIT_LIMIT, SMOOTH_LIMIT } from "../src/gauntlet/auditRisk.js";
import { FRACTURE_MIN_BURN, getCardBurn, HAND_CAP, resolveWindow } from "../src/gauntlet/gauntletEngine.js";
import { DEFAULT_RELIC_POOL, getRelicPool, getRelicUnlocks, RELIC_IDS, RELIC_SLOTS, RELICS } from "../src/gauntlet/relics.js";
import { SCOUT_NARROW_TRUST, SCOUT_TRUST } from "../src/gauntlet/tableRules.js";
import { STAGED } from "../src/gauntlet/tableUnlocks.js";
import { getQuietClueRate } from "../src/seasonStanding.js";
import { isMarkFifteenOn, isMarkFourteenOn, isMarkNineOn, isMarkTenOn, isMarkThirteenOn, thirtyByDefault, thirtyFourByDefault } from "../src/gauntlet/nextTableRules.js";
import { PAIRED as PAIR_RUN, pairSeed } from "./sim/round-twelve.mjs";
import { formatSideLine } from "./sim/side-play.mjs";
import { formatDocBaselines, isKeepingHand, readDocBaselines } from "./sim/doc-baselines.mjs";
import { addListenCollapse, formatListenCollapse, newListenCollapse } from "./sim/listen-collapse.mjs";
import { cascadeSeason, formatCascadeSplit, formatDraftRow, lateSwaps, newCascadeSplit, toolCombos, topHeldTool } from "./sim/round-eleven.mjs";
import { AUDIT_VALUES, AUDIT_ON, CASCADE_ON, CHIP_MARGIN, createSeasonBot, LINK_VALUES, newLinkTally, POPULATION, RELICS_HELD_AT, SCOUT_EXTRA_TIMINGS, SCOUT_TIMINGS, WEEK_RULE, WEEK_VALUES } from "./sim/season-bot.mjs";

/**
 * Every written ending has to be reachable, and no one of them may be the
 * season's default.
 *
 * This used to walk the scene graph with random choices and then draw the rest
 * of the ending's inputs out of the air: a clue count of `floor(random * 7)`
 * against a season that hides 55 records, 0-16 busts against a season of about
 * 490 windows, no gauntlet multiplier on a single gain, no BUST_EFFECT, no
 * skipped scene, no carryover or legacy between cases, and nothing for the
 * vault or the beat. Every threshold in `getEndingVariant` was tuned against
 * that, and none of them against a season anybody could play.
 *
 * It replays whole seasons now, through the functions the runtime calls in the
 * order it calls them: the opening route and the carryover a closed case
 * leaves, the scene challenge and the clue it can reveal (`createChoiceReaders`
 * is the runtime's own reader), a seeded window on the live board
 * (`createWindow` / `reduceWindow` / `resolveWindow`), the effect a cash or a
 * bust actually applies (`applyGauntletEffect`, `BUST_EFFECT`), the blackout
 * skip, the case summary and the relic draft. The player is a policy: what it
 * values in a card, how hot it cashes, how often it takes 판을 다시 짠다.
 * Two of those policies are named archetypes whose ending the season has to
 * get right -- a player who puts people first does not end in SYSTEM COLLAPSE,
 * and one who spends people for position mostly does.
 *
 * What it does not model: the adaptive and relationship bridge choices (they
 * are runtime-local and rare), stances (FOCUS), and the continuation of a run
 * across a reload.
 *
 * Story mode (the comfort setting) is replayed after all of that, as seasons
 * of its own: see the end of this file.
 */

const SEASONS = Number(process.env.ENDING_SEASONS) || 600;
/** 17차 측정: `PAIR_SEED` reads the paired seasons (PAIR_RUN's population and Q7's hands) off another seed; unset, 20260927 as always. */
const PAIR_SEED = Number(process.env.PAIR_SEED) || 20260927;
const reportMode = process.argv.includes("--report");
/**
 * The seasons are played under the rules each case has, as the runtime deals
 * them (`tableUnlocks`): the prologues turn them on in steps. `--whole` plays
 * every case under everything, the season as it was before the steps, so the
 * two sets of ending bands can be read side by side.
 */
const staged = STAGED && !process.argv.includes("--whole");
const EXPECTED = [
  "collapse",
  "open-oversight",
  "evidence-reform",
  "human-record",
  "profitable-silence",
  "cold-justice",
  "field-pact",
  "quiet-cover",
  "open-question",
];

/**
 * The season player, its archetypes and the seeded stream it draws from, are
 * `scripts/sim/season-bot.mjs`. One stream for the whole file: every season
 * below, and the tool hand's and the draft's draws, take their turn in it.
 */
const bot = createSeasonBot({ seed: 20260927, staged });
const { random, pick, playSeason, reseed, archetypes: ARCHETYPES } = bot;

/**
 * What a season's windows are counted into, for the measurements at the end of
 * this file (`playSeason`'s `watch`). Nothing here is asserted on, and nothing
 * here draws from the seeded stream.
 *
 * `moves` is what each window did to the logic streak (`advanceLogic`'s move),
 * and `wildMoves` the same for the windows that staked 판을 다시 짠다 alone.
 * `bustAt` files every bust under the push it happened on, or under the clock
 * when no push made it ("creep", "timeout"); `pushed` is how many pushes each
 * window made, so the two together say how often push N is the one that busts.
 */
function watchSeason() {
  const seen = { windows: 0, dealtWild: 0, stakedWild: 0, cashed: 0, busts: 0, moves: {}, wildMoves: {}, streakSum: 0, best: 0, bonusSum: 0, capped: 0, pot: 0, logicPot: 0, banked: 0, bustAt: {}, pushed: {}, fractureDealt: 0, fractureBurn: 0, fracturedBoards: 0, overclocked: 0, overclockPot: 0 };
  const count = (map, key) => {
    map[key] = (map[key] ?? 0) + 1;
  };
  seen.watch = ({ verdict, card, dealtWild, board }) => {
    const wild = card.type === "reframe";
    seen.windows += 1;
    if (dealtWild) seen.dealtWild += 1;
    if (wild) seen.stakedWild += 1;
    count(seen.moves, verdict.logic.move);
    if (wild) count(seen.wildMoves, verdict.logic.move);
    seen.streakSum += verdict.logic.streak;
    seen.best = Math.max(seen.best, verdict.logic.streak);
    seen.banked += verdict.secured;
    count(seen.pushed, verdict.pushes);
    if (verdict.outcome === "cash") {
      seen.cashed += 1;
      seen.bonusSum += verdict.logic.bonus;
      if (verdict.logic.bonus >= HAND_CAP) seen.capped += 1;
      seen.pot += verdict.pot;
      seen.logicPot += verdict.logic.pot;
    } else {
      seen.busts += 1;
      count(seen.bustAt, verdict.cause === "push" ? verdict.pushes : verdict.cause);
    }
    // FRACTURE: the card's largest burn reached the line (whatever the case's
    // rules), the next board was dealt cracked, and this one was played cracked.
    if (Math.abs(getCardBurn(card, board)?.value ?? 0) >= FRACTURE_MIN_BURN) seen.fractureBurn += 1;
    if (verdict.nextMutations.some((mutation) => mutation.id === "fracture")) seen.fractureDealt += 1;
    if (board.fracturedAxis) seen.fracturedBoards += 1;
    // G42: the boards played OVERCLOCKed, and the pot they paid.
    if (board.mutations?.includes("overclock")) {
      seen.overclocked += 1;
      if (verdict.outcome === "cash") seen.overclockPot += verdict.pot;
    }
  };
  return seen;
}
/** The watched seasons' counts, added up. */
function addSeen(list) {
  const total = watchSeason();
  for (const seen of list) {
    for (const [key, value] of Object.entries(seen)) {
      if (typeof value === "number") total[key] = key === "best" ? Math.max(total.best, value) : total[key] + value;
      else if (typeof value === "object") for (const [inner, amount] of Object.entries(value)) total[key][inner] = (total[key][inner] ?? 0) + amount;
    }
  }
  return total;
}

const counts = new Map();
const byArchetype = {};
const samples = { busts: [], windows: [], clues: [], skipped: [], legitimacy: [], capital: [], trust: [], seasonLegitimacy: [], seasonCapital: [], seasonTrust: [], sustained: [], peak: [], reframes: [], peopleFirst: [] };
const peopleFirstByArchetype = {};
const perCasePeak = CASE_SEQUENCE.map(() => []);
// The logic streak: the longest each season reached and its hold rate, by archetype.
const logicBest = {};
const logicHold = {};
let doorOpen = 0;
let doorMoved = 0;
// Measured for the report at the end of this file, and asserted nowhere: what
// every window of the population did, how many seasons the slack door could
// move at all, and the tools each season ended holding.
const populationSeen = [];
const populationBuilds = [];
const populationHeldAt = [];
// 11-d: each season's case closes after case10 and the swaps among them (round-eleven.mjs `lateSwaps`).
const populationLateSwaps = [];
// 11-b: the population's CASCADE boards against the others, like with like (round-eleven.mjs `cascadeSeason`).
const populationCascade = newCascadeSplit();
let doorCouldMove = 0;
// G38·G39 (RULES_MARK 11; measured, not asserted): decisions that raise 돈·믿음·공정함 and move none of them, and the record doors.
const marginTally = { gains: 0, dead: 0, records: 0, quiet: 0 };
// G47 (RULES_MARK 13): each archetype's seasons and collapses, by whether its hand listens to the heartbeat.
const listenCollapse = {};
const QUIET_DOOR = getQuietClueRate(0.5);
// The ending funnel at the very end of the report: each row's seasons, kept in
// report mode only (`funnelRow`). Filled by the population below and by the
// wild-card hands; it reads the seasons and draws nothing.
const funnelRows = [];
const dump = [];
// 13-b: each season's side tally (season-bot.mjs, SIDE_PLAY=1 only).
const populationSide = [];
// G33: which archetype each season above was, beside its tools (`populationBuilds`).
const populationArchetypes = [];
// G34: the prices each season above paid its covers at (season-bot.mjs `pays`: money only).
const populationCovers = [];
// 14-b (RECORD_BUY=act, season-bot.mjs `buyRecords`): each season's record prices, and what its vault closed on.
const populationBought = [];
// G40: each standing season's ending under the finale's three answers (`answerEndings`), and its archetype.
const lastAnswers = [];
const ANSWERS = ["witness", "control", "burn"];
/** The season's ending had its finale been answered each way, the rest of the season as played; null with no answer in the log. */
function answerEndings(season) {
  const log = season.final.log;
  const at = log.findLastIndex((entry) => /^f_after_(witness|control|burn)$/.test(entry?.choiceId ?? ""));
  if (at < 0) return null;
  const answered = (answer) => log.map((entry, index) => (index === at ? { ...entry, choiceId: `f_after_${answer}` } : entry));
  return ANSWERS.map((answer) => getEndingVariant({ resources: season.final.resources, discoveredClues: season.discoveredClues, log: answered(answer), ...season.strain }).id);
}
// the audit on (AUDIT=0 turns it off) (B3's test week, season-bot.mjs): the closes the audit took its part of, over the population.
const auditTally = { seasons: 0, caught: 0, lost: 0, secured: 0 };
// the links on (CASCADE=0 turns them off) (B2, season-bot.mjs): the population's links, and what its seasons banked and bust.
const linkTally = { ...newLinkTally(), seasons: 0, vault: 0, windows: 0, seasonBusts: 0 };
const addLinks = (tally, season) => {
  for (const key of Object.keys(season.links)) tally[key] = key === "openingBoards" ? Math.max(tally[key], season.links[key]) : tally[key] + season.links[key];
  if (season.links.boards > 0) tally.seasons += 1;
  tally.vault += season.caseResults.final?.gauntlet?.vault ?? 0;
  tally.windows += season.windows;
  tally.seasonBusts += season.strain.seasonBusts;
};
// 15-a (RULES_MARK 30): which door each archetype's collapses came through.
const collapseCauseOf = {};
for (let index = 0; index < SEASONS; index += 1) {
  const archetype = POPULATION[index % POPULATION.length];
  // Y3 짝 측정: each season on its own seed (round-twelve.mjs `PAIRED`); Q7 below is paired already.
  if (PAIR_RUN) reseed(pairSeed(PAIR_SEED, index));
  const seen = watchSeason();
  const cascade = cascadeSeason();
  const season = playSeason(index, archetype, false, (settled) => {
    seen.watch(settled);
    cascade.watch(settled);
  });
  cascade.close(populationCascade, season.policy?.listens);
  populationSeen.push(seen);
  populationBuilds.push(season.relics);
  populationArchetypes.push(archetype);
  populationCovers.push(season.covers ?? []);
  populationBought.push({ costs: season.bought ?? [], vault: season.caseResults.final?.gauntlet?.vault ?? 0, clues: season.clues });
  populationHeldAt.push(season.relicsAt ?? {});
  populationLateSwaps.push(lateSwaps(season.caseDynamics));
  if (season.audits.caught > 0) auditTally.seasons += 1;
  for (const key of ["caught", "lost", "secured"]) auditTally[key] += season.audits[key];
  addLinks(linkTally, season);
  if (reportMode) funnelRow(archetype).push(funnelSeason(season));
  for (const entry of Object.values(season.caseLogs).flat()) {
    const keys = ["capital", "trust", "legitimacy"].filter((key) => Number(entry.effect?.[key]) > 0);
    if (!keys.length || !entry.resourcesBefore || !entry.resourcesAfter) continue;
    marginTally.gains += 1;
    if (keys.every((key) => entry.resourcesAfter[key] === entry.resourcesBefore[key])) marginTally.dead += 1;
  }
  const clueShare = season.clues / CASE_SEQUENCE.length;
  if (clueShare >= 0.9) marginTally.records += 1;
  if (clueShare < QUIET_DOOR) marginTally.quiet += 1;
  const closesOn = (seasonBestLogic) => getEndingVariant({ resources: season.final.resources, discoveredClues: season.discoveredClues, log: season.final.log, ...season.strain, seasonBestLogic }).id;
  if (closesOn(0) !== closesOn(LOGIC_SLACK_STREAK)) doorCouldMove += 1;
  if (season.ending.id !== "collapse") lastAnswers.push({ archetype, endings: answerEndings(season) });
  counts.set(season.ending.id, (counts.get(season.ending.id) ?? 0) + 1);
  if (season.ending.cause) collapseCauseOf[archetype] = { ...collapseCauseOf[archetype], [season.ending.cause.id]: (collapseCauseOf[archetype]?.[season.ending.cause.id] ?? 0) + 1 };
  const listenRow = (listenCollapse[`${archetype}:${season.policy?.listens ? "listens" : "deaf"}`] ??= { seasons: 0, collapse: 0 });
  listenRow.seasons += 1;
  if (season.ending.id === "collapse") listenRow.collapse += 1;
  byArchetype[archetype] ??= new Map();
  byArchetype[archetype].set(season.ending.id, (byArchetype[archetype].get(season.ending.id) ?? 0) + 1);
  samples.busts.push(season.strain.seasonBusts);
  samples.windows.push(season.windows);
  samples.clues.push(season.clues);
  samples.skipped.push(season.skipped);
  samples.legitimacy.push(season.final.resources.legitimacy);
  samples.capital.push(season.final.resources.capital);
  samples.trust.push(season.final.resources.trust);
  samples.seasonLegitimacy.push(season.strain.seasonResources.legitimacy);
  samples.seasonCapital.push(season.strain.seasonResources.capital);
  samples.seasonTrust.push(season.strain.seasonResources.trust);
  samples.sustained.push(season.strain.sustainedPressure);
  samples.peak.push(season.strain.peakRiskPressure);
  const peopleFirst = Object.values(season.caseResults).reduce((sum, summary) => sum + (summary.peopleFirstCount ?? 0), 0);
  samples.peopleFirst.push(peopleFirst);
  (peopleFirstByArchetype[archetype] ??= []).push(peopleFirst);
  samples.reframes.push(season.strain.seasonReframeRoutes ?? 0);
  (logicBest[archetype] ??= []).push(season.logic.bestLogic ?? 0);
  // The slack door: whether the streak opened it, and whether the ending
  // would be another without it.
  if (season.strain.seasonBestLogic >= LOGIC_SLACK_STREAK) {
    doorOpen += 1;
    const shut = getEndingVariant({ resources: season.final.resources, discoveredClues: season.discoveredClues, log: season.final.log, ...season.strain, seasonBestLogic: 0 });
    if (shut.id !== season.ending.id) doorMoved += 1;
  }
  (logicHold[archetype] ??= []).push(season.logic.logicHold ?? 0);
  season.casePeaks.forEach((peak, caseIndex) => perCasePeak[caseIndex].push(peak));
  if (season.side) populationSide.push(season.side);
  // 13-b: the season's ranking score and each case's, and each case's vault at its close, for a pair read side by side.
  if (process.env.ENDING_DUMP) dump.push({ archetype, ending: season.ending.id, clues: season.clues, final: season.final.resources, strain: season.strain, finalOutcome: season.final.log.at(-1)?.choiceId, score: season.score.momentumScore ?? null, caseScores: CASE_SEQUENCE.map((caseId) => season.caseResults[caseId]?.firstBurstScore ?? season.caseResults[caseId]?.burstScore ?? null), vaults: CASE_SEQUENCE.map((caseId) => season.caseDynamics[caseId]?.vault ?? null), side: season.side ? season.side.carries : null });
}

if (process.env.ENDING_DUMP) (await import("node:fs")).writeFileSync(process.env.ENDING_DUMP, JSON.stringify(dump));
if (populationSide.length) console.log(formatSideLine(populationSide));

const percentile = (values, share) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))];
};
const band = (values) => `${percentile(values, 0.1)}/${percentile(values, 0.5)}/${percentile(values, 0.9)}`;
const share = (map, id, total) => ((map.get(id) ?? 0) / total);
const archetypeTotal = (name) => POPULATION.filter((entry) => entry === name).length * (SEASONS / POPULATION.length);

/**
 * The floors: an ending thins before it vanishes, and the floor is what fails
 * while it is still there to save. Seeded, so the counts are stable.
 */
const FLOOR = Math.max(3, Math.round(SEASONS * 0.01));
/** No ending may be what a season closes on by default. */
const MAX_SHARE = 0.4;

if (!process.env.ENDING_BASELINE) {
  const missing = EXPECTED.filter((id) => !counts.has(id));
  assert.deepEqual(missing, [], `endings never reached in ${SEASONS} replayed seasons: ${missing.join(", ")}`);
  const unexpected = [...counts.keys()].filter((id) => !EXPECTED.includes(id));
  assert.deepEqual(unexpected, [], `unlisted ending ids reached: ${unexpected.join(", ")}`);
  const thin = EXPECTED.filter((id) => (counts.get(id) ?? 0) < FLOOR).map((id) => `${id} reached ${counts.get(id) ?? 0} of ${SEASONS} seasons, under the floor of ${FLOOR}`);
  assert.deepEqual(thin, [], thin.join("\n"));
  const dominant = EXPECTED.filter((id) => share(counts, id, SEASONS) > MAX_SHARE).map((id) => `${id} closes ${(share(counts, id, SEASONS) * 100).toFixed(1)}% of seasons`);
  assert.deepEqual(dominant, [], dominant.join("\n"));
  // Collapse means the season went past what it could carry. A player who put
  // people first every time did not do that; one who spent people did.
  const peopleCollapse = share(byArchetype["people-first"], "collapse", archetypeTotal("people-first"));
  const spendCollapse = share(byArchetype["spend-people"], "collapse", archetypeTotal("spend-people"));
  assert.ok(peopleCollapse <= 0.1, `putting people first collapses ${(peopleCollapse * 100).toFixed(1)}% of seasons`);
  assert.ok(spendCollapse >= 0.5, `spending people for position collapses only ${(spendCollapse * 100).toFixed(1)}% of seasons`);
}

/** 18-f: what the measurements below hand to the notes' baseline table at the end of this file (sim/doc-baselines.mjs). Read only. */
const docBaseline = { endings: EXPECTED.map((id) => ({ id, percent: share(counts, id, SEASONS) * 100 })), seasons: SEASONS, paired: PAIR_RUN };
const spread = EXPECTED.map((id) => `${id} ${(share(counts, id, SEASONS) * 100).toFixed(1)}%`).join(", ");
if (reportMode) {
  console.log(JSON.stringify({
    seasons: SEASONS,
    endings: EXPECTED.map((id) => ({ id, count: counts.get(id) ?? 0, percent: Number((share(counts, id, SEASONS) * 100).toFixed(2)) })),
    byArchetype: Object.fromEntries(Object.entries(byArchetype).map(([name, map]) => [
      name,
      Object.fromEntries(EXPECTED.map((id) => [id, Number((share(map, id, archetypeTotal(name)) * 100).toFixed(1))])),
    ])),
    peopleFirstByArchetype: Object.fromEntries(Object.entries(peopleFirstByArchetype).map(([name, values]) => [name, band(values)])),
    p10p50p90: Object.fromEntries(Object.entries(samples).map(([key, values]) => [key, band(values)])),
    perCasePeakMedian: CASE_SEQUENCE.map((caseId, index) => `${caseId}:${percentile(perCasePeak[index], 0.5)}`).join(" "),
  }, null, 2));
}
console.log(`Ending checks passed (${SEASONS} replayed seasons${PAIR_RUN ? ", paired: a seed a season" : ""}: ${spread})`);
console.log(`Margins (G38·G39, measured): decisions raising 돈·믿음·공정함 that moved none ${((100 * marginTally.dead) / Math.max(1, marginTally.gains)).toFixed(1)}% of ${marginTally.gains}; record door (records ≥0.9) ${((100 * marginTally.records) / SEASONS).toFixed(1)}%, quiet door (records <${QUIET_DOOR}) ${((100 * marginTally.quiet) / SEASONS).toFixed(1)}% of seasons`);
// G44 (RULES_MARK 13, the user's (1) of 2026-11-27): 돈 opened at 70 and the softer gains took the raises that move nothing 22.6% -> 5.7% (target 12% or less).
if (isMarkThirteenOn() && !process.env.ENDING_BASELINE) assert.ok(marginTally.dead <= marginTally.gains * 0.12, `G44: ${((100 * marginTally.dead) / Math.max(1, marginTally.gains)).toFixed(1)}% of the decisions raising 돈·믿음·공정함 moved none of them (target 12%)`);
/**
 * G33 (RULES_MARK 9): the side a case closed on hands one draft card over.
 * Each archetype's most-held tool, at 사건 07's close and at the season's end,
 * measured and not asserted: the bot takes a card at random from each draft,
 * and by the season's end every archetype holds the same five, so the line
 * does not split by play (4 ways at 사건 07, 1 at the end, with or without G33;
 * cp-archive 메모-20261125 g4b g33-held2). What G33 is judged on here is the
 * relic spread of check:pressure (x1.15 or more).
 *
 * 11-d (게임성 11차, 2026-12-02): a tie at the top was settled by name, and
 * auditContact is first by name, so 「every archetype AUDIT CONTACT」 could be
 * every archetype holding all five. A tie now reads 「동점(a=b)」. The line
 * after it counts the five-tool sets the seasons end on and how often a case
 * close after case10 put a tool down for another.
 */
{
  const ofArchetype = (lists, name) => lists.filter((_, index) => populationArchetypes[index] === name);
  const topOf = (lists) => [...new Set(POPULATION)].map((name) => [name, topHeldTool(ofArchetype(lists, name)).label]);
  const line = (tops) => `${tops.map(([name, top]) => `${name} ${top}`).join(", ")}; ${new Set(tops.map(([, top]) => top)).size} different`;
  console.log(`Most-held tool by archetype (G33, measured): at case07's close ${line(topOf(populationHeldAt.map((at) => at.case07 ?? [])))}; at the end ${line(topOf(populationBuilds))}`);
  const draftRows = [...new Set(POPULATION)].map((name) => {
    const swaps = ofArchetype(populationLateSwaps, name).reduce((sum, row) => ({ closes: sum.closes + row.closes, swapped: sum.swapped + row.swapped }), { closes: 0, swapped: 0 });
    return formatDraftRow(name, toolCombos(ofArchetype(populationBuilds, name)), swaps);
  });
  const all = populationLateSwaps.reduce((sum, row) => ({ closes: sum.closes + row.closes, swapped: sum.swapped + row.swapped }), { closes: 0, swapped: 0 });
  console.log(`Late tool draft (11-d, measured; these seasons draft from the ${DEFAULT_RELIC_POOL.length} tools that need no unlock and a full hand puts down the weakest by a fixed order (RELIC_DROP_ORDER) -- report:endings has the same line for the codex rows and the hands that put down the least needed): five-tool sets at the season's end ${toolCombos(populationBuilds).kinds} kinds over ${populationBuilds.length} seasons; ${formatDraftRow("all", toolCombos(populationBuilds), all)}; by archetype ${draftRows.join("; ")}`);
}
// WEEK_RULE (season-bot.mjs): every season above and below was a season begun in that week.
if (WEEK_RULE) console.log(`Week rule (measured): every season under ${WEEK_RULE}, values ${WEEK_VALUES}`);
/**
 * B2's links, measured (the links on (CASCADE=0 turns them off); the design's 3-2 and 3-3). The
 * population's line, then the hands that read the card's link mark: each
 * archetype plays the same seasons three times on the same seeds, as itself,
 * keeping clear of a card that makes a link (season-bot.mjs `avoidsLinks`),
 * and keeping clear unless the card's chips are worth the board
 * (`readsChips`, B2 decision 3 (1)). If reading the mark does not lose less
 * to CASCADE, B2 is a tax, not a decision (design 6, risk 1). The links a case
 * closes on go to the next case (decision 6 (2)). Nothing here is asserted.
 */
if (CASCADE_ON) {
  const boardBusts = (tally) => `${((tally.busts / Math.max(1, tally.boards)) * 100).toFixed(1)}%`;
  const describe = (tally, seasons) => `per season made ${(tally.made / seasons).toFixed(2)}, came back ${(tally.landed / seasons).toFixed(2)} (${(tally.landedIn / seasons).toFixed(2)} carried in), carried ${(tally.carriedOut / seasons).toFixed(2)}, lapsed at the season's end ${(tally.lapsed / seasons).toFixed(2)} and at the cap ${(tally.capped / seasons).toFixed(2)} (${(((tally.lapsed + tally.capped) / Math.max(1, tally.made)) * 100).toFixed(1)}% of made); at most ${tally.openingBoards} of a case's first two boards CASCADE; CASCADE boards ${tally.boards} in ${tally.seasons} of ${seasons} seasons, bust on them ${boardBusts(tally)} (every board ${((tally.seasonBusts / Math.max(1, tally.windows)) * 100).toFixed(1)}%); final vault ${Math.round(tally.vault / seasons)} a season`;
  console.log(`CASCADE (measured, values ${LINK_VALUES}, chip margin ${CHIP_MARGIN}): ${describe(linkTally, SEASONS)}`);
  // 11-b: the line above compares CASCADE boards with every board; this one compares like with like.
  console.log(`CASCADE like with like (11-b, measured): ${formatCascadeSplit(populationCascade)}`);
  const PAIRED = Number(process.env.ENDING_LINK_SEASONS) || 40;
  const reads = createSeasonBot({ seed: 20261020, staged, archetypes: Object.fromEntries(Object.entries(ARCHETYPES).flatMap(([name, base]) => [[name, base], [`${name}+reads`, { ...base, avoidsLinks: true }], [`${name}+chips`, { ...base, avoidsLinks: true, readsChips: true }]])) });
  for (const archetype of [...new Set(POPULATION)]) {
    const side = () => ({ ...newLinkTally(), seasons: 0, vault: 0, windows: 0, seasonBusts: 0 });
    const sides = { plays: side(), reads: side(), chips: side() };
    const playsSplit = newCascadeSplit();
    let moved = 0;
    let movedChips = 0;
    for (let index = 0; index < PAIRED; index += 1) {
      const endings = [];
      for (const [side, name] of [["plays", archetype], ["reads", `${archetype}+reads`], ["chips", `${archetype}+chips`]]) {
        reads.reseed((20261020 + Math.imul(index + 1, 2654435761)) >>> 0);
        const cascade = side === "plays" ? cascadeSeason() : null;
        const season = reads.playSeason(`links:${index}`, name, false, cascade?.watch ?? null);
        cascade?.close(playsSplit, season.policy?.listens);
        addLinks(sides[side], season);
        endings.push(season.ending.id);
      }
      if (endings[0] !== endings[1]) moved += 1;
      if (endings[0] !== endings[2]) movedChips += 1;
    }
    console.log(`CASCADE (measured) ${archetype.padEnd(13)} plays: ${describe(sides.plays, PAIRED)}`);
    console.log(`CASCADE (measured) ${archetype.padEnd(13)} plays, like with like (11-b): ${formatCascadeSplit(playsSplit)}`);
    console.log(`CASCADE (measured) ${archetype.padEnd(13)} reads the mark: ${describe(sides.reads, PAIRED)}; ending differs in ${moved} of ${PAIRED}`);
    console.log(`CASCADE (measured) ${archetype.padEnd(13)} reads the chips: ${describe(sides.chips, PAIRED)}; ending differs in ${movedChips} of ${PAIRED}`);
  }
}

// min / p10 / p50 / p90 / max. The ending's slack door reads the season's best
// streak (`LOGIC_SLACK_STREAK`), so the line after says how many seasons it
// opened for and how many of those it gave a different ending.
const fiveNumbers = (values) => `${Math.min(...values)}/${band(values)}/${Math.max(...values)}`;
const byHand = (samplesByHand) => Object.entries(samplesByHand).map(([name, values]) => `${name} ${fiveNumbers(values)}`).join(", ");
console.log(`Logic streak (season best, min/p10/p50/p90/max: all ${fiveNumbers(Object.values(logicBest).flat())}; ${byHand(logicBest)}; hold rate: all ${fiveNumbers(Object.values(logicHold).flat())}; ${byHand(logicHold)})`);
console.log(`Slack door (a season's best streak of ${LOGIC_SLACK_STREAK} or more): open in ${doorOpen} of ${SEASONS} seasons (${((doorOpen / SEASONS) * 100).toFixed(1)}%); ${doorMoved} of them close on a different ending than they would with the door shut`);
if (process.env.RECORD_BUY) {
  const counts = populationBought.map((row) => row.costs.length);
  const paid = populationBought.map((row) => row.costs.reduce((sum, cost) => sum + cost, 0));
  const shares = populationBought.map((row, index) => Math.round((paid[index] / Math.max(1, paid[index] + row.vault)) * 1000) / 10);
  console.log(`Record buy (14-b, measured, RECORD_BUY=${process.env.RECORD_BUY}): ${fiveNumbers(counts)} records a season, paid ${fiveNumbers(paid)}, ${fiveNumbers(shares)}% of the vault the season made; records ${fiveNumbers(populationBought.map((row) => row.clues))}`);
}
if (AUDIT_ON) console.log(`Audit (measured, values ${AUDIT_VALUES}): ${auditTally.caught} closes caught in ${auditTally.seasons} of ${SEASONS} seasons (${(auditTally.caught / SEASONS).toFixed(2)} a season), ${((auditTally.lost / Math.max(1, auditTally.secured)) * 100).toFixed(1)}% of what the closes moved to the vault`);

/**
 * What the collapse share is made of, and how much of an ending the table's
 * skill moves (measured, not asserted, 2026-10-22: improvement notes C-8, for
 * the 11-02 verdict's 연5). Two lines, after every line above, on a bot of
 * their own, so no season above and no floor moves.
 *
 * The first is the population's collapse share by archetype: the season-wide
 * share is mostly how many of the population's slots spend people or chase
 * money, not how hard the table is.
 *
 * The second plays each slot of the population twice on the same seed: once
 * blind (cashes at its heat, `board: "blind"`), once listening to the
 * heartbeat (`board: "listens"`, which looks with SCOUT on the cases that
 * have it). Same archetype, same values, same draws -- only the table differs,
 * so the cards it picks stay the same until a cash or a bust sends the two
 * seasons to different scenes or resources. The share of pairs whose ending
 * differs is how much of an ending the table's skill decides.
 */
{
  const archetypeNames = [...new Set(POPULATION)];
  const collapseOf = (name) => `${name} ${(share(byArchetype[name], "collapse", archetypeTotal(name)) * 100).toFixed(1)}%`;
  console.log(`Collapse by archetype (measured, the ${SEASONS} seasons above, ${POPULATION.length} population slots, random in 2): ${archetypeNames.map(collapseOf).join(", ")}; all ${(share(counts, "collapse", SEASONS) * 100).toFixed(1)}%`);
  // 15-a (RULES_MARK 30): the door each collapse came through (harm / overreach / reckless, seasons).
  const doorsOf = (name) => `${name} ${["harm", "overreach", "reckless"].map((door) => collapseCauseOf[name]?.[door] ?? 0).join("/")}`;
  console.log(`Collapse by door (measured, harm/overreach/reckless seasons): ${archetypeNames.map(doorsOf).join(", ")}`);
  // 15-a: the third door is what lets a hand that keeps people collapse at all, and only blind.
  const reckless = archetypeNames.reduce((sum, name) => sum + (collapseCauseOf[name]?.reckless ?? 0), 0);
  if (thirtyByDefault() && !process.env.ENDING_BASELINE) assert.ok(reckless > 0, "15-a: no season collapsed through the BUST rate alone (RULES_MARK 30)");
  // G34 보상금 (RULES_MARK 9): the archetypes that pay (season-bot.mjs `pays`), how often and at what share of their vault.
  const payers = archetypeNames.filter((name) => ARCHETYPES[name]?.pays);
  for (const name of payers) {
    const seasons = populationCovers.filter((_, index) => populationArchetypes[index] === name);
    const covers = seasons.map((list) => list.length);
    const spent = seasons.map((list) => list.reduce((sum, cost) => sum + cost, 0));
    console.log(`Covers (G34, measured) ${name}: ${fiveNumbers(covers)} a season (mean ${(covers.reduce((a, b) => a + b, 0) / Math.max(1, covers.length)).toFixed(1)}), paid ${fiveNumbers(spent)}; collapse ${(share(byArchetype[name], "collapse", archetypeTotal(name)) * 100).toFixed(1)}%, profitable-silence ${(share(byArchetype[name], "profitable-silence", archetypeTotal(name)) * 100).toFixed(1)}%`);
    if (isMarkNineOn() && !process.env.ENDING_BASELINE) assert.ok(covers.some((count) => count > 0), `G34: ${name} paid no case off in ${seasons.length} seasons`);
  }
  // G40 마지막 답의 무게 (RULES_MARK 10): how often the finale's answer moves a standing season's ending.
  const answered = lastAnswers.filter((row) => row.endings);
  const moves = answered.filter((row) => new Set(row.endings).size > 1).length;
  const apart = answered.filter((row) => row.endings[0] !== row.endings[1]).length;
  const answerShare = moves / Math.max(1, answered.length);
  console.log(`Last answer (G40, measured): of ${answered.length} standing seasons the ending moves with the answer in ${moves} (${(answerShare * 100).toFixed(1)}%), all three the same ${answered.length - moves} (${(((answered.length - moves) / Math.max(1, answered.length)) * 100).toFixed(1)}%), witness and control apart ${apart} (${((apart / Math.max(1, answered.length)) * 100).toFixed(1)}%)`);
  if (answered.length) docBaseline.lastAnswer = answerShare * 100;
  if (isMarkTenOn() && !process.env.ENDING_BASELINE) assert.ok(answerShare >= 0.75, `G40: the finale's answer moves only ${(answerShare * 100).toFixed(1)}% of standing seasons' endings (target 75%)`);
  // G41 (RULES_MARK 10): the endings the money paths reach, and the second one's share of their standing seasons.
  for (const name of ["money", "spend-people"]) {
    const map = byArchetype[name] ?? new Map();
    const standing = [...map.entries()].filter(([id]) => id !== "collapse").sort((a, b) => b[1] - a[1]);
    const total = standing.reduce((sum, [, count]) => sum + count, 0);
    // G45 (RULES_MARK 13): a burned season of ten covers closes on QUIET COVER, so the people-spending path reaches three endings.
    if (name === "spend-people" && isMarkThirteenOn() && !process.env.ENDING_BASELINE) assert.ok(map.size >= 3, `G45: spend-people reaches ${map.size} endings (target 3)`);
    console.log(`Money path (G41, measured) ${name}: ${map.size} endings (${[...map.entries()].sort((a, b) => b[1] - a[1]).map(([id, count]) => `${id} ${count}`).join(", ")}); second of the standing ${standing[1] ? `${standing[1][0]} ${((standing[1][1] / Math.max(1, total)) * 100).toFixed(1)}%` : "none"}`);
  }
  // G47 (RULES_MARK 13): the collapse of the hands that listen and of those that do not, by archetype; the money hand's gap at least 18 points
  // (the notes' 25 without G45 and G46). Measured 11-27 on 600 seasons, gate 15 / 14 / 13: collapse 15.8 / 17.0 / 20.0%, the finale's answer
  // 73.7 / 74.1 / 76.0%, the money hand listening / deaf 48.4 / 65.9, 51.6 / 72.7, 67.7 / 86.4 (18.7 points at 13, the gate chosen).
  const listenCollapseOf = (key) => listenCollapse[key] ? (100 * listenCollapse[key].collapse) / Math.max(1, listenCollapse[key].seasons) : NaN;
  console.log(`Collapse by listening (G47, measured): ${["money", "spend-people", "min-risk"].map((name) => `${name} ${listenCollapseOf(`${name}:listens`).toFixed(1)} / ${listenCollapseOf(`${name}:deaf`).toFixed(1)}`).join(" · ")} (listens / deaf, %)`);
  if (isMarkThirteenOn() && !isMarkFourteenOn() && !process.env.ENDING_BASELINE) assert.ok(listenCollapseOf("money:deaf") - listenCollapseOf("money:listens") >= 18, `G47: the money hand that listens collapses ${listenCollapseOf("money:listens").toFixed(1)}% against ${listenCollapseOf("money:deaf").toFixed(1)}% deaf (gap under 18 points)`);
  // 게임성 7차 Q7 (RULES_MARK 14): the split above is the population's 75 money seasons drawn into listening and deaf at random, and it
  // swung by more than ten points when the seed's stream moved (18.7 -> 47.9 -> -2.2 points). So the same season is played twice instead,
  // once blind and once on the heartbeat (`board`), PAIR_SEASONS a hand, and the money hand's gap held at PAIR_GAP_LEAST points: G47's 18
  // at 14 (paired, 11-27: 37.5 at 13 and at 14, G50·G51 moving no collapse), the notes' 40 once G48's ×64 quarter lands (48.8).
  const PAIR_SEASONS = Number(process.env.ENDING_PAIR_SEASONS) || 80;
  const PAIR_HANDS = ["money", "spend-people", "min-risk"];
  const PAIR_GAP_LEAST = isMarkFifteenOn() ? 40 : 18;
  const pairBot = createSeasonBot({ seed: 20260927, staged, archetypes: { ...ARCHETYPES, ...Object.fromEntries(PAIR_HANDS.flatMap((name) => ["blind", "listens"].map((board) => [`${name}@${board}`, { ...ARCHETYPES[name], board }]))) } });
  // 21차 21-d (Q21-d (1)): the listening money hand's collapses split by door, act and early / late, beside its standing seasons. Report only.
  const listenMoney = newListenCollapse();
  const pairCollapse = Object.fromEntries(PAIR_HANDS.map((name, handIndex) => {
    const row = { blind: 0, listens: 0 };
    for (let index = 0; index < PAIR_SEASONS; index += 1) {
      for (const board of ["blind", "listens"]) {
        pairBot.reseed(((PAIR_SEED ^ (index * 2654435761)) >>> 0) + handIndex);
        const season = pairBot.playSeason(`pair:${name}:${index}`, `${name}@${board}`, false);
        if (season.ending.id === "collapse") row[board] += 1;
        if (name === "money" && board === "listens") addListenCollapse(listenMoney, season);
      }
    }
    return [name, { blind: (100 * row.blind) / PAIR_SEASONS, listens: (100 * row.listens) / PAIR_SEASONS }];
  }));
  console.log(`Collapse by listening, paired (Q7, measured, ${PAIR_SEASONS} seasons a hand each played blind and on the heartbeat): ${PAIR_HANDS.map((name) => `${name} ${pairCollapse[name].blind.toFixed(1)} / ${pairCollapse[name].listens.toFixed(1)} (${(pairCollapse[name].blind - pairCollapse[name].listens).toFixed(1)} points)`).join(" · ")} (blind / listens, %; 시즌 하나 = ${Number((100 / PAIR_SEASONS).toFixed(2))}p)`);
  for (const line of formatListenCollapse(listenMoney, PAIR_SEASONS)) console.log(line);
  Object.assign(docBaseline, { pairGap: pairCollapse.money.blind - pairCollapse.money.listens, pairSeasons: PAIR_SEASONS });
  if (isMarkFourteenOn() && !process.env.ENDING_BASELINE) assert.ok(pairCollapse.money.blind - pairCollapse.money.listens >= PAIR_GAP_LEAST, `Q7: the money hand collapses ${pairCollapse.money.listens.toFixed(1)}% listening against ${pairCollapse.money.blind.toFixed(1)}% blind on the same seasons (gap under ${PAIR_GAP_LEAST} points)`);
  // G42 OVERCLOCK 문턱 (RULES_MARK 10): the population's boards played OVERCLOCKed, and the share of the pot they paid.
  const watched = addSeen(populationSeen);
  console.log(`OVERCLOCK (G42, measured): ${watched.overclocked} of ${watched.windows} boards (${((watched.overclocked / Math.max(1, watched.windows)) * 100).toFixed(1)}%), paying ${((watched.overclockPot / Math.max(1, watched.pot)) * 100).toFixed(1)}% of the pot`);
  const BOARD_PAIRS = Number(process.env.ENDING_BOARD_SEASONS) || POPULATION.length * 40;
  const boards = createSeasonBot({ seed: 20261022, staged, archetypes: Object.fromEntries(Object.entries(ARCHETYPES).flatMap(([name, base]) => [[`${name}+blind`, { ...base, board: "blind" }], [`${name}+listens`, { ...base, board: "listens" }]])) });
  const tally = () => ({ pairs: 0, moved: 0, collapseMoved: 0, blindCollapse: 0, listensCollapse: 0, blindBusts: 0, listensBusts: 0 });
  const total = tally();
  const byName = Object.fromEntries(archetypeNames.map((name) => [name, tally()]));
  for (let index = 0; index < BOARD_PAIRS; index += 1) {
    const archetype = POPULATION[index % POPULATION.length];
    const [blind, listens] = ["blind", "listens"].map((side) => {
      boards.reseed((20261022 + Math.imul(index + 1, 2654435761)) >>> 0);
      return boards.playSeason(`board:${index}`, `${archetype}+${side}`);
    });
    for (const row of [total, byName[archetype]]) {
      row.pairs += 1;
      if (blind.ending.id !== listens.ending.id) row.moved += 1;
      if ((blind.ending.id === "collapse") !== (listens.ending.id === "collapse")) row.collapseMoved += 1;
      if (blind.ending.id === "collapse") row.blindCollapse += 1;
      if (listens.ending.id === "collapse") row.listensCollapse += 1;
      row.blindBusts += blind.strain.seasonBusts;
      row.listensBusts += listens.strain.seasonBusts;
    }
  }
  const per = (part, whole) => ((100 * part) / Math.max(1, whole)).toFixed(1);
  const describe = (row) => `ending differs in ${row.moved} of ${row.pairs} (${per(row.moved, row.pairs)}%), collapse on one side only ${row.collapseMoved} (${per(row.collapseMoved, row.pairs)}%), collapse blind ${per(row.blindCollapse, row.pairs)}% / heartbeat ${per(row.listensCollapse, row.pairs)}%, busts a season ${(row.blindBusts / Math.max(1, row.pairs)).toFixed(1)} / ${(row.listensBusts / Math.max(1, row.pairs)).toFixed(1)}`;
  Object.assign(docBaseline, { boardPairs: BOARD_PAIRS, listening: archetypeNames.filter((name) => isKeepingHand(name) && byName[name].pairs > 0).map((name) => ({ name, percent: (100 * byName[name].listensCollapse) / byName[name].pairs })) });
  console.log(`Board skill moves the ending (measured, ${BOARD_PAIRS} population slots each played blind and on the heartbeat on one seed): ${describe(total)}; ${archetypeNames.map((name) => `${name}: ${describe(byName[name])}`).join("; ")}`);
}

/**
 * C9, the KD은행 계좌 at the draft (decision 2 (1)): what is paid comes out of
 * the vault and the ending reads what is left, so a season that pays can lose
 * the vault's slack (VAULT_SLACK_PER_CASE a case). Measured, not asserted --
 * that cost is what was decided -- on paired seasons: the same population
 * slot on the same seed, once for each `spend` policy (createSeasonBot), each
 * against the one that never pays. Its own bots, so nothing above moves.
 */
{
  const SPEND_SEASONS = Number(process.env.ENDING_SPEND_SEASONS) || POPULATION.length * 10;
  const policies = ["never", "reroll", "extra", "always", "early"];
  const bots = Object.fromEntries(policies.map((spend) => [spend, createSeasonBot({ seed: 20261104, staged, spend })]));
  const rows = Object.fromEntries(policies.map((spend) => [spend, { endings: new Map(), slack: 0, vault: 0, spent: 0, moved: 0, slackLost: 0, eroded: 0 }]));
  for (let index = 0; index < SPEND_SEASONS; index += 1) {
    const archetype = POPULATION[index % POPULATION.length];
    const seasons = Object.fromEntries(policies.map((spend) => {
      bots[spend].reseed((20261104 + Math.imul(index + 1, 2654435761)) >>> 0);
      return [spend, bots[spend].playSeason(`spend:${index}`, archetype)];
    }));
    const bare = seasons.never;
    for (const spend of policies) {
      const season = seasons[spend];
      const row = rows[spend];
      row.endings.set(season.ending.id, (row.endings.get(season.ending.id) ?? 0) + 1);
      const slack = season.strain.seasonVaultPerCase >= VAULT_SLACK_PER_CASE;
      if (slack) row.slack += 1;
      if (!slack && bare.strain.seasonVaultPerCase >= VAULT_SLACK_PER_CASE) row.slackLost += 1;
      if (season.ending.id !== bare.ending.id) row.moved += 1;
      row.vault += season.strain.seasonVaultPerCase;
      row.spent += season.caseDynamics.final?.seasonSpent ?? 0;
      row.eroded += season.eroded ?? 0;
    }
  }
  const per = (part) => ((100 * part) / SPEND_SEASONS).toFixed(1);
  console.log(`Draft spend and the ending (measured, ${SPEND_SEASONS} population slots, each season played once per policy on one seed; slack = a vault of ${VAULT_SLACK_PER_CASE} a case):`);
  for (const spend of policies) {
    const row = rows[spend];
    console.log(`  ${spend.padEnd(6)} vault ${Math.round(row.vault / SPEND_SEASONS)} a case, paid ${Math.round(row.spent / SPEND_SEASONS)} a season${WEEK_RULE ? `, eroded ${Math.round(row.eroded / SPEND_SEASONS)}` : ""}, slack ${per(row.slack)}% (lost against never ${per(row.slackLost)}%), ending differs from never in ${per(row.moved)}%; ${EXPECTED.map((id) => `${id} ${per(row.endings.get(id) ?? 0)}%`).join(", ")}`);
  }
}

/**
 * B1 (11-05 decision (1)): a look (SCOUT) costs SCOUT_TRUST of 믿음 as well
 * as the clock. The listening hand above looks on every table that sells one,
 * so its 믿음 is where the price lands and the endings 믿음 gates read it
 * (HUMAN RECORD, OPEN OVERSIGHT, PROFITABLE SILENCE, FIELD PACT). Here the
 * same population slot is played on the heartbeat once per timing of the look
 * (createSeasonBot's `scout`: never, before the first push as above, before
 * the third, and when the next push can reach the band), on one seed. Measured,
 * not asserted -- the price is what was decided. Its own bots, so nothing
 * above moves.
 */
{
  const SCOUT_SEASONS = Number(process.env.ENDING_SCOUT_SEASONS) || POPULATION.length * 5;
  // The narrowing hand (B1, 11-18) only with ENDING_SCOUT_NARROW=1: a fifth set of seasons took the CI run past
  // verify:static's 300 s (277.7 s on main). Measured 11-18: 믿음 at the close 72.3 against 79.3, busts 23.6 against 17.1.
  // ENDING_SCOUT_TIMINGS=never,always,narrow,narrowFirst plays exactly those (N43, 11-18); "never" is always played, as the baseline.
  const asked = process.env.ENDING_SCOUT_TIMINGS?.split(",").map((timing) => timing.trim()).filter(Boolean);
  for (const timing of asked ?? []) if (![...SCOUT_TIMINGS, ...SCOUT_EXTRA_TIMINGS].includes(timing)) throw new Error(`ENDING_SCOUT_TIMINGS: ${timing} is not one of ${[...SCOUT_TIMINGS, ...SCOUT_EXTRA_TIMINGS].join(", ")}`);
  const TIMINGS = asked ? ["never", ...asked.filter((timing) => timing !== "never")] : SCOUT_TIMINGS.filter((timing) => timing !== "narrow" || process.env.ENDING_SCOUT_NARROW === "1");
  const bots = Object.fromEntries(TIMINGS.map((scout) => [scout, createSeasonBot({ seed: 20261105, staged, archetypes: Object.fromEntries(Object.entries(ARCHETYPES).map(([name, base]) => [name, { ...base, board: "listens", scout }])) })]));
  const rows = Object.fromEntries(TIMINGS.map((scout) => [scout, { endings: new Map(), looks: 0, free: 0, narrows: 0, trust: 0, busts: 0, moved: 0 }]));
  for (let index = 0; index < SCOUT_SEASONS; index += 1) {
    const archetype = POPULATION[index % POPULATION.length];
    const seasons = Object.fromEntries(TIMINGS.map((scout) => {
      bots[scout].reseed((20261105 + Math.imul(index + 1, 2654435761)) >>> 0);
      let looks = 0;
      let free = 0;
      let narrows = 0;
      const season = bots[scout].playSeason(`scout:${index}`, archetype, false, ({ verdict }) => {
        if (verdict.scouted) looks += 1;
        // 10-b (RULES_MARK 19): the looks a case's record made free (logged at 믿음 0).
        if (verdict.scouted && verdict.scoutTrust === 0) free += 1;
        if (verdict.narrowed) narrows += 1;
      });
      return [scout, { season, looks, free, narrows }];
    }));
    const bare = seasons.never.season;
    for (const scout of TIMINGS) {
      const { season, looks, free, narrows } = seasons[scout];
      const row = rows[scout];
      row.endings.set(season.ending.id, (row.endings.get(season.ending.id) ?? 0) + 1);
      row.looks += looks;
      row.free += free;
      row.narrows += narrows;
      row.trust += season.final.resources.trust;
      row.busts += season.strain.seasonBusts;
      if (season.ending.id !== bare.ending.id) row.moved += 1;
    }
  }
  const per = (part) => ((100 * part) / SCOUT_SEASONS).toFixed(1);
  console.log(`Scout spend and the ending (measured, ${SCOUT_SEASONS} population slots, each season played on the heartbeat once per timing of the look on one seed; a look costs 믿음 ${SCOUT_TRUST}, the second (narrow) ${SCOUT_NARROW_TRUST} more):`);
  for (const scout of TIMINGS) {
    const row = rows[scout];
    console.log(`  ${scout.padEnd(6)} looks ${(row.looks / SCOUT_SEASONS).toFixed(1)}${row.free ? ` (free ${(row.free / SCOUT_SEASONS).toFixed(1)})` : ""}${row.narrows ? ` + narrow ${(row.narrows / SCOUT_SEASONS).toFixed(1)}` : ""} a season, 믿음 at the close ${(row.trust / SCOUT_SEASONS).toFixed(1)}, busts ${(row.busts / SCOUT_SEASONS).toFixed(1)} a season, ending differs from never in ${per(row.moved)}%; ${EXPECTED.map((id) => `${id} ${per(row.endings.get(id) ?? 0)}%`).join(", ")}`);
  }
}

/**
 * The same season in story mode.
 *
 * Story mode changes what the ending reads of the table and nothing of what it
 * reads of the story: the wall stands at 88 and up, so a season has next to no
 * busts and a vault several times the table's, and no bust plays a scene
 * without the player. The endings are judged by the same function on the same
 * thresholds but two (G37, below; story mode gets no endings of its own), so two
 * things have to stay true under that strain. Every ending a season can close
 * on by choosing is still reachable -- a full vault and a clean record must
 * not fold them into one. And SYSTEM COLLAPSE still answers for the people a
 * season spent: the wall being far away is not what it was ever about.
 *
 * Collapse by overreach (harm together with a bust rate) needs busts a story
 * season does not have. It is counted and printed, not required.
 *
 * Two of the endings were thin here: with no bust to take trust and legitimacy
 * down together, COLD JUSTICE closed 3.0% of 600 story seasons and the open
 * question none (it is the fallback, and a story season finds every clue).
 * G37 (2026-11-25, the user's 「전부 1」) moved two gates for story seasons
 * only (`storySeason`, gameLogic.js): the cold gap 12 -> 10, and a burned
 * season whose trust is storyOpenTrust (83; 85 until G31·G33 moved the drafts) or more leaves the question open. Every
 * ending, the collapse and the open question with them, now closes at least
 * STORY_ENDING_FLOOR of story seasons (1,200 on another seed before the
 * change: cold 1.3 -> 3.3%, open question 0.0 -> 2.7%, quiet cover 7.0 -> 3.1%).
 *
 * G43 (2026-11-26, Q7 (1)): a story season plays by hand only each case's
 * 결재 판 and its held last decision (#686, the user's (1)); its other tables are cashed at heat 70 as the page cashes them
 * (storyAutoCash.js). `by hand` is how many tables a season played itself;
 * STORY_PLAY_ALL=1 plays them all by hand, as 「판 모두 직접 치기」 does.
 * Cashed at 70 the tables raise a season's trust (mean 71.7 -> 75.4 on 600),
 * so G37's two gates moved again: the cold gap 10 -> 9 and storyOpenTrust
 * 83 -> 87 (quiet cover 0.5% -> 3.0%, cold 2.7% -> 3.2% on the sim's 600).
 * RULES_MARK 11 (G38 (1), 유지비 on the season's means) reads them after 유지비: 9 -> 6 (a gap over 80 counts
 * two thirds) and 87 -> 85: on 9/87 cold 0.5% and open question 1.7% of the 600 story seasons, on 6/85 2.3% / 3.0% (11-27).
 *
 * Played after everything above, so the seasons above are the ones they always
 * were, and each on a seed of its own, so a rule that moves the seasons above
 * does not move these.
 */
const STORY_SEASONS = Number(process.env.ENDING_STORY_SEASONS) || SEASONS;
const STORY_ENDING_FLOOR = 0.02;
if (!process.env.ENDING_BASELINE) {
  const storyCounts = new Map();
  const collapseCauses = new Map();
  const storySamples = { busts: [], windows: [], hands: [], skipped: [], vaultPerCase: [] };
  for (let index = 0; index < STORY_SEASONS; index += 1) {
    // A seed a story season (17-d, 2026-12-04): a rule story mode never reads (35's eighth) still moved the seasons above, and with them the one
    // stream these drew from, so quiet-cover fell under the floor with no story season changed (seed for seed the 600 are the same with 35 on or off).
    reseed(pairSeed(PAIR_SEED, index));
    const season = playSeason(`story:${index}`, POPULATION[index % POPULATION.length], true);
    storyCounts.set(season.ending.id, (storyCounts.get(season.ending.id) ?? 0) + 1);
    if (season.ending.cause) collapseCauses.set(season.ending.cause.id, (collapseCauses.get(season.ending.cause.id) ?? 0) + 1);
    storySamples.busts.push(season.strain.seasonBusts);
    storySamples.windows.push(season.windows);
    storySamples.hands.push(season.handWindows);
    storySamples.skipped.push(season.skipped);
    storySamples.vaultPerCase.push(Math.round(season.strain.seasonVaultPerCase));
    const unmarked = CASE_SEQUENCE.filter((caseId) => season.caseResults[caseId]?.assistStory !== true);
    assert.deepEqual(unmarked, [], `a story season's case summaries all carry assistStory (season ${index})`);
  }
  assert.equal(Math.max(...storySamples.skipped), 0, "a story season skips no scene");
  const storyMissing = EXPECTED.filter((id) => id !== "collapse" && id !== "open-question" && !storyCounts.has(id));
  assert.deepEqual(storyMissing, [], `endings a story season can no longer reach in ${STORY_SEASONS} replayed seasons: ${storyMissing.join(", ")}`);
  const storyUnexpected = [...storyCounts.keys()].filter((id) => !EXPECTED.includes(id));
  assert.deepEqual(storyUnexpected, [], `unlisted ending ids reached in story mode: ${storyUnexpected.join(", ")}`);
  assert.ok((collapseCauses.get("harm") ?? 0) > 0, `no story season collapsed on the people it spent in ${STORY_SEASONS} replayed seasons`);
  const storyThin = EXPECTED.filter((id) => share(storyCounts, id, STORY_SEASONS) < STORY_ENDING_FLOOR);
  if (STORY_SEASONS >= SEASONS) assert.deepEqual(storyThin, [], `G37: story-mode endings under ${STORY_ENDING_FLOOR * 100}% of ${STORY_SEASONS} seasons: ${storyThin.join(", ")}`);
  const storySpread = EXPECTED.map((id) => `${id} ${(share(storyCounts, id, STORY_SEASONS) * 100).toFixed(1)}%`).join(", ");
  console.log(
    `Story-mode ending checks passed (${STORY_SEASONS} replayed seasons: ${storySpread}; collapse by harm ${collapseCauses.get("harm") ?? 0}, by overreach ${collapseCauses.get("overreach") ?? 0}; busts ${band(storySamples.busts)}, windows ${band(storySamples.windows)}, by hand ${band(storySamples.hands)}, vault a case ${band(storySamples.vaultPerCase)})`,
  );
}

/**
 * G36 (RULES_MARK 9): seasons begun with NEW GAME+, every rule from the first
 * case and the act twists placed by each season's seed (actTwists.js
 * `getTwistShuffle`; RULES_MARK9=0 plays them where the first season has
 * them). A stream of their own, so every season above is the one it was.
 * Printed for the notes' target (collapse 20~25%), not asserted.
 */
// 80 so the run stays inside verify:static's eight minutes beside the other checks; 160 measured collapse 21.9% (11-25).
const VETERAN_SEASONS = Number(process.env.ENDING_VETERAN_SEASONS) || 80;
if (!process.env.ENDING_BASELINE && VETERAN_SEASONS > 0) {
  // 15-d (RULES_MARK 34): each season follows one of the nine endings in turn (`lastEnding`), which places one group of its twists.
  const lastEndingOf = (index) => EXPECTED[index % EXPECTED.length];
  const veteranBot = createSeasonBot({ seed: 20261125, staged, veteran: true, lastEndingFor: (seasonIndex) => lastEndingOf(Number(String(seasonIndex).split(":")[1]) || 0) });
  const veteranCounts = new Map();
  const byLast = new Map();
  for (let index = 0; index < VETERAN_SEASONS; index += 1) {
    const season = veteranBot.playSeason(`veteran:${index}`, POPULATION[index % POPULATION.length]);
    veteranCounts.set(season.ending.id, (veteranCounts.get(season.ending.id) ?? 0) + 1);
    const last = lastEndingOf(index);
    if (!byLast.has(last)) byLast.set(last, new Map());
    byLast.get(last).set(season.ending.id, (byLast.get(last).get(season.ending.id) ?? 0) + 1);
  }
  const veteranSpread = EXPECTED.map((id) => `${id} ${(share(veteranCounts, id, VETERAN_SEASONS) * 100).toFixed(1)}%`).join(", ");
  console.log(`NEW GAME+ seasons (G36, ${VETERAN_SEASONS} replayed, act twists ${isMarkNineOn() ? "placed by each season's seed" : "in the first season's places"}${thirtyFourByDefault() ? ", one group by the last ending (15-d)" : ""}): ${veteranSpread}`);
  // 15-d: the same seasons by the ending the season before reached; with RULES_MARK34=0 the rows differ only by their seeds.
  for (const last of EXPECTED) {
    const counts = byLast.get(last);
    if (!counts) continue;
    const seasons = [...counts.values()].reduce((sum, count) => sum + count, 0);
    console.log(`  after ${last.padEnd(18)} n ${String(seasons).padStart(3)}: ${EXPECTED.map((id) => `${id} ${(share(counts, id, seasons) * 100).toFixed(1)}%`).join(", ")}`);
  }
}

/**
 * Two hands that play for the logic streak, in report mode only: neither is in
 * the population the endings are judged on, and they are played last, so every
 * season above is the season it always was. They are here to say how long a
 * streak a season can hold when a hand means to hold one.
 */
if (reportMode) {
  const LOGIC_SEASONS = Number(process.env.ENDING_LOGIC_SEASONS) || 40;
  // Held on a direction since C-3 (2026-10-25): 사람 쪽, the one on more of the season's tables.
  const hands = { "holds one direction": { logicHand: "hold", holds: "people" }, "switches when the pressure rose": { logicHand: "switch", holds: "people" } };
  const lines = Object.entries(hands).map(([name, hand]) => {
    ARCHETYPES[name] = { values: {}, noise: 0, ...hand };
    const seasons = Array.from({ length: LOGIC_SEASONS }, (_, index) => playSeason(`logic:${name}:${index}`, name).logic);
    return `${name}: best ${fiveNumbers(seasons.map((season) => season.bestLogic ?? 0))}, hold rate ${fiveNumbers(seasons.map((season) => season.logicHold ?? 0))}`;
  });
  console.log(`Logic streak, played for (${LOGIC_SEASONS} seasons a hand, min/p10/p50/p90/max; ${lines.join("; ")})`);
}

/**
 * Measured, not judged (2026-10-13, the plan's "규칙 측정"): report mode only,
 * after everything above, so every season above is the season it always was
 * and no number, floor or exit code moves. Nothing below is asserted.
 *
 * The first part is a hand that stakes 판을 다시 짠다 on every scene that deals
 * it and otherwise picks as the `balanced` archetype does, beside that
 * archetype on the same seasons: the seeded stream is set again before each
 * season, the same for both hands, so the two are the same player (heat, tell,
 * origin) at the same walls and differ in the one habit. The question it is
 * here for is whether the wild card is a way never to lose the logic streak.
 * It is not a free one: the card has a direction of its own
 * (`getLogicDirection`: 사람, as REFRAME_EFFECT leans), so staking it after
 * a 자리 card is a change of direction like any other.
 *
 * The second part reads the population above for the plan's other suspicions:
 * what the streak pays and whether its door moves an ending, which push a bust
 * happens on, how many different sets of tools seasons end with, and how often
 * a card burns enough to crack the next board.
 */
if (reportMode) {
  const WILD_SEASONS = Number(process.env.ENDING_WILD_SEASONS) || 80;
  const per = (part, whole, digits = 1) => ((100 * part) / Math.max(1, whole)).toFixed(digits);
  ARCHETYPES["stakes the wild card"] = { ...ARCHETYPES.balanced, wildOnly: true };
  const hands = { "ordinary (balanced)": "balanced", "stakes the wild card": "stakes the wild card" };
  console.log(`Wild card only (measured, not asserted; ${WILD_SEASONS} seasons a hand, the same players at the same walls; streaks are min/p10/p50/p90/max of a season's longest)`);
  for (const [name, archetype] of Object.entries(hands)) {
    const played = Array.from({ length: WILD_SEASONS }, (_, index) => {
      bot.reseed((20260927 + Math.imul(index + 1, 2654435761)) >>> 0);
      const seen = watchSeason();
      const season = playSeason(`wild:${index}`, archetype, false, seen.watch);
      return { seen, season };
    });
    const total = addSeen(played.map((entry) => entry.seen));
    const endings = new Map();
    for (const { season } of played) endings.set(season.ending.id, (endings.get(season.ending.id) ?? 0) + 1);
    funnelRow(`${name}, the wild-card seasons`).push(...played.map((entry) => funnelSeason(entry.season)));
    const moves = (map) => ["build", "grow", "switch", "keep", "break", "bust", "none"].map((move) => `${move} ${map[move] ?? 0}`).join(", ");
    console.log(
      `  ${name}: windows a season ${(total.windows / WILD_SEASONS).toFixed(0)}, wild card dealt on ${per(total.dealtWild, total.windows)}% and staked on ${per(total.stakedWild, total.windows)}%; longest streak ${fiveNumbers(played.map((entry) => entry.seen.best))}, mean streak over every window ${(total.streakSum / total.windows).toFixed(2)}; streak ended by a change of type on ${per(total.moves.break ?? 0, total.windows)}% of windows (${((total.moves.break ?? 0) / WILD_SEASONS).toFixed(1)} a season) and by a bust on ${per(total.moves.bust ?? 0, total.windows)}% (${((total.moves.bust ?? 0) / WILD_SEASONS).toFixed(1)} a season); hold rate ${fiveNumbers(played.map((entry) => entry.season.logic.logicHold ?? 0))}; pot bonus x${(total.bonusSum / Math.max(1, total.cashed)).toFixed(3)} over cashed windows, at the cap on ${per(total.capped, total.cashed)}%; banked a season ${fiveNumbers(played.map((entry) => entry.seen.banked))} (mean ${Math.round(total.banked / WILD_SEASONS)}), the streak's share of the pots ${per(total.logicPot, total.pot)}%; slack door open in ${played.filter((entry) => entry.season.strain.seasonBestLogic >= LOGIC_SLACK_STREAK).length} seasons`,
    );
    console.log(`    moves: ${moves(total.moves)}${total.stakedWild ? `; on the wild card alone: ${moves(total.wildMoves)}` : ""}`);
    console.log(`    endings: ${EXPECTED.map((id) => `${id} ${endings.get(id) ?? 0}`).join(", ")}`);
  }

  const all = addSeen(populationSeen);
  const meanBonus = all.bonusSum / Math.max(1, all.cashed);
  // The pot doubles every 11 points of heat (`getMultiplier`), so a bonus is worth this much heat.
  const asHeat = (bonus) => (Math.log2(bonus) * 11).toFixed(1);
  console.log(
    `Streak's weight (measured, the ${SEASONS} seasons above): pot bonus x${meanBonus.toFixed(3)} over cashed windows (the heat of ${asHeat(meanBonus)} points; the cap x${HAND_CAP} is ${asHeat(HAND_CAP)} points and the smallest push is 7), at the cap on ${per(all.capped, all.cashed)}% of them; the streak's share of every pot cashed ${per(all.logicPot, all.pot)}%; the slack door would give ${doorCouldMove} of ${SEASONS} seasons a different ending if it were open for all of them (open in ${doorOpen}, moved ${doorMoved})`,
  );
  const pushedAtLeast = (push) => Object.entries(all.pushed).reduce((sum, [pushes, windows]) => sum + (Number(pushes) >= push ? windows : 0), 0);
  const early = [1, 2, 3].reduce((sum, push) => sum + (all.bustAt[push] ?? 0), 0);
  const byClock = (all.bustAt.creep ?? 0) + (all.bustAt.timeout ?? 0);
  console.log(
    `Busts by push (measured, the ${SEASONS} seasons above): ${all.busts} busts in ${all.windows} windows; on push 1-3: ${early} (${per(early, all.busts)}% of busts); ${[1, 2, 3, 4, 5, 6, 7, 8].map((push) => `push ${push}: ${all.bustAt[push] ?? 0} of ${pushedAtLeast(push)} (${per(all.bustAt[push] ?? 0, pushedAtLeast(push))}%)`).join(", ")}; by the clock ${byClock} (creep ${all.bustAt.creep ?? 0}, timeout ${all.bustAt.timeout ?? 0})`,
  );
  const builds = new Map();
  for (const relics of populationBuilds) {
    const key = [...relics].sort().join("+") || "(none)";
    builds.set(key, (builds.get(key) ?? 0) + 1);
  }
  const commonest = [...builds.entries()].sort((a, b) => b[1] - a[1])[0];
  // C-7: what the seasons held as act 1 and act 4 closed -- before the swaps have walked every season to the same five.
  const heldAt = RELICS_HELD_AT.map((caseId) => {
    const sets = new Map();
    for (const relicsAt of populationHeldAt) {
      const key = [...(relicsAt[caseId] ?? [])].sort().join("+") || "(none)";
      sets.set(key, (sets.get(key) ?? 0) + 1);
    }
    const top = Math.max(...sets.values());
    return `at ${caseId}'s close ${sets.size} different sets (the commonest ${top} seasons)`;
  });
  const wholePool = populationBuilds.filter((relics) => DEFAULT_RELIC_POOL.every((id) => relics.includes(id))).length;
  console.log(
    `Tools at the season's end (measured, the ${SEASONS} seasons above; ${RELIC_IDS.length} tools, ${DEFAULT_RELIC_POOL.length} in the draft from the start, one taken at random from each draft, ${RELIC_SLOTS} slots): held ${fiveNumbers(populationBuilds.map((relics) => relics.length))}; ${builds.size} different sets; the commonest set closes ${commonest[1]} seasons (${commonest[0].split("+").length} tools); ${wholePool} seasons hold every tool the draft starts with; ${heldAt.join("; ")}`,
  );
  const cards = Object.values(nodes).flatMap((node) => (node.choices ?? []).filter((choice) => choice.type !== "reframe"));
  const burns = cards.map((choice) => Math.abs(getCardBurn(choice)?.value ?? 0));
  console.log(
    `FRACTURE (measured): ${burns.filter((burn) => burn >= FRACTURE_MIN_BURN).length} of ${cards.length} cards burn ${FRACTURE_MIN_BURN} or more on one axis as written (${[9, 8, 7, 6, 5].map((line) => `${line} or more: ${burns.filter((burn) => burn >= line).length}`).join(", ")}; no burn at all: ${burns.filter((burn) => burn === 0).length}); in the ${SEASONS} seasons above a staked card reached the line on ${all.fractureBurn} of ${all.windows} windows (${per(all.fractureBurn, all.windows, 2)}%), a cracked board was dealt after ${all.fractureDealt} (${per(all.fractureDealt, all.windows, 2)}%) and played on ${all.fracturedBoards}; seasons that never saw one: ${populationSeen.filter((seen) => seen.fractureDealt === 0).length}`,
  );
}

/**
 * Tools the codex unlocks (measured, not judged, 2026-10-13: the plan's
 * question of a cap on tools). Report mode only, after everything above, on a
 * stream set again before each season, so nothing above moves. Nothing below
 * is asserted, and no rule is changed: a cap is tried here by a hand that
 * passes on the draft once it holds that many, which the table already allows.
 *
 * The seasons above draft from the five tools that need no unlock, so every
 * one of them ends with those five. The other seven come from the codex, which
 * outlives a season (`useRelicTable`): a feat proved on a window puts its tool
 * in the pool of every later draft. `toolTable` settles a window the way
 * `settleAgainstCodex` does (it is those lines without the hook's storage),
 * and the brackets are a codex that never learns (the seasons above), one
 * that starts empty and learns, the season after it on what the first left,
 * and a codex that holds everything (a veteran).
 *
 * The hand. The seasons above lock no stance and never run a clock out, so
 * that hand cannot prove four of the seven feats (three charged cashes in a
 * stance, three times; one SILENCE) and holds those four tools for nothing.
 * The tool hand is the same player with two habits added, those of the relic
 * hand in `report-gauntlet-loop.mjs`: one window in two it charges a stance,
 * in a stance that rotates by case, and one window in twenty-five it leaves
 * the clock to run out. It is a different player from the one the ending
 * bands are tuned on, so its rows are read against each other, not against
 * the bands.
 *
 * The draft. `random` takes one of the offered tools at random and never
 * passes, as the seasons above do. Since day 11 the hand holds `RELIC_SLOTS`
 * (5): a full hand swaps, putting down the weakest of what it holds and what
 * it took (`takeIntoSlots`, `RELIC_DROP_ORDER` in the season bot) -- a pass
 * when the taken tool is the weakest. The paragraph below is the uncapped
 * table, the one the cap was decided on. A season offers 51 drafts and has 12 tools,
 * so any hand that never passes ends with every tool in its pool: under no cap
 * the sets a season ends with say nothing about the policy, and "taken of
 * offered" is one in the size of the offer. `need` takes the offered tool the
 * season has had most use for so far (the rule a tool softens, counted as it
 * is dealt; INSURANCE a lost pot, ENCORE a streak a bust ended, METRONOME a
 * streak a change of type ended; C-7's five: AUDIT CONTACT an audit one short
 * of its limit, FIELD NOTES a type held but not yet grown, TESTIMONY a window
 * the clock bust, CARBON COPY and FRONT PAGE the rule they soften). Under a cap
 * the two bracket a player: `random` is the widest the builds can spread,
 * `need` the narrowest a hand that reads its own play would leave them.
 *
 * `pass` (C-7, 2026-10-25) is `need` with the pass as an answer: with a slot
 * free it passes, for 「숨 고르기」, when nothing on offer has been needed yet
 * this season. `roomPasses` counts the passes made with a slot free -- the
 * choice the draft did not have before C-7, when every first draft was taken.
 */
function toolTable({ codex = [], learns = false, hand = false, slots = Infinity, policy = "random", drop = "order" } = {}) {
  const count = (map, key) => {
    map[key] = (map[key] ?? 0) + 1;
  };
  const table = { codex: [...codex], hand, caseNumber: 0, featAt: {}, offered: {}, picked: {}, dropped: {}, drafts: 0, passes: 0, roomPasses: 0, swaps: 0, lastTakeAt: 0, need: {} };
  table.dealHand = () => ({ mode: ["strike", "steady", "strike", "steady", "expose"][table.caseNumber % 5], locks: random() < 0.5, walks: random() < 0.04 });
  table.settle = (settlement) => {
    const settled = resolveWindow(settlement);
    const fresh = settlement.rules.has("relics") ? getRelicUnlocks(settled, Object.keys(table.featAt)) : [];
    for (const id of fresh) table.featAt[id] = table.caseNumber;
    if (learns) table.codex = [...new Set([...table.codex, ...fresh])];
    return settlement.caseClosed && settlement.offerRelics ? resolveWindow({ ...settlement, relicPool: getRelicPool(table.codex) }) : settled;
  };
  table.see = (verdict) => {
    for (const mutation of verdict.nextMutations) count(table.need, mutation.id);
    if (verdict.outcome === "bust" && verdict.lostPot + (verdict.insuredPot ?? 0) > 0) count(table.need, "tool:insurance");
    if (verdict.logic.move === "bust") count(table.need, "tool:encore");
    if (verdict.logic.move === "break") count(table.need, "tool:metronome");
    if (verdict.logic.move === "build" && verdict.logic.held > 1) count(table.need, "tool:fieldNote");
    // G35 (RULES_MARK 9): the level is the ledger's smoothness against SMOOTH_LIMIT.
    if ((verdict.audit?.level ?? verdict.audit?.count ?? 0) >= (verdict.audit?.level === undefined ? AUDIT_LIMIT : SMOOTH_LIMIT) - 1) count(table.need, "tool:auditContact");
    if (verdict.cause === "creep" || verdict.cause === "timeout") count(table.need, "tool:testimony");
  };
  const needOf = (id) => table.need[RELICS[id].softens?.mutation ?? `tool:${id}`] ?? 0;
  table.draft = (run) => {
    table.drafts += 1;
    for (const id of run.relicOffer) count(table.offered, id);
    if (run.relics.length >= slots) {
      table.passes += 1;
      return null;
    }
    const taken = policy === "random" ? pick(run.relicOffer) : run.relicOffer.reduce((best, id) => (needOf(id) > needOf(best) ? id : best));
    if (policy === "pass" && needOf(taken) === 0) {
      table.passes += 1;
      table.roomPasses += 1;
      return null;
    }
    count(table.picked, taken);
    table.lastTakeAt = table.caseNumber;
    return taken;
  };
  // A full hand's swap: by the bot's fixed order (`RELIC_DROP_ORDER`), or `need`, the tool this season has had least use for.
  if (drop === "need") table.weakest = (ids) => ids.reduce((low, id) => (needOf(id) < needOf(low) ? id : low));
  // The slots were full (`takeIntoSlots`): the taken tool went in for `dropped`, or was itself put back.
  table.swapped = (taken, dropped) => {
    if (dropped === taken) {
      table.picked[taken] -= 1;
      table.passes += 1;
      return;
    }
    table.swaps += 1;
    count(table.dropped, dropped);
  };
  return table;
}

if (reportMode) {
  const TOOL_SEASONS = Number(process.env.ENDING_TOOL_SEASONS) || 80;
  const per = (part, whole, digits = 1) => ((100 * part) / Math.max(1, whole)).toFixed(digits);
  const UNLOCKABLE = RELIC_IDS.filter((id) => RELICS[id].unlock);
  const startSet = [...DEFAULT_RELIC_POOL].sort().join("+");
  const nameSet = (ids) => (ids.length === 0 ? "(none)" : ids.length === RELIC_IDS.length ? `all ${RELIC_IDS.length}` : ids.join("+") === startSet ? `the ${DEFAULT_RELIC_POOL.length} from the start` : ids.join("+"));
  const playTools = (name, options, codexOf = () => options.codex ?? []) => {
    const played = Array.from({ length: TOOL_SEASONS }, (_, index) => {
      bot.reseed((20261013 + Math.imul(index + 1, 2654435761)) >>> 0);
      const seen = watchSeason();
      const table = toolTable({ ...options, codex: codexOf(index) });
      const watch = (settled) => {
        seen.watch(settled);
        table.see(settled.verdict);
      };
      const season = playSeason(`tools:${index}`, POPULATION[index % POPULATION.length], false, watch, table);
      return { seen, table, season };
    });
    const total = addSeen(played.map((entry) => entry.seen));
    const sum = (read) => played.reduce((all, entry) => all + read(entry), 0);
    const tally = (read) => {
      const map = new Map();
      for (const entry of played) map.set(read(entry), (map.get(read(entry)) ?? 0) + 1);
      return map;
    };
    const sets = [...tally((entry) => nameSet([...entry.season.relics].sort())).entries()].sort((a, b) => b[1] - a[1]);
    const held = [...tally((entry) => entry.season.relics.length).entries()].sort((a, b) => a[0] - b[0]);
    const endings = tally((entry) => entry.season.ending.id);
    const whole = played.filter((entry) => getRelicPool(entry.table.codex).every((id) => entry.season.relics.includes(id))).length;
    console.log(
      `  ${name}: ${sets.length} different sets in ${TOOL_SEASONS} seasons; tools held at the end ${held.map(([size, seasons]) => `${size}: ${seasons}`).join(", ")}; every tool of its pool held in ${whole} seasons; the last tool is taken as case ${fiveNumbers(played.map((entry) => entry.table.lastTakeAt))} of ${CASE_SEQUENCE.length} closes; drafts with a tool on offer ${(sum((entry) => entry.table.drafts) / TOOL_SEASONS).toFixed(1)} a season, passed ${(sum((entry) => entry.table.passes) / TOOL_SEASONS).toFixed(1)} (with a slot free ${(sum((entry) => entry.table.roomPasses) / TOOL_SEASONS).toFixed(1)}), swapped ${(sum((entry) => entry.table.swaps) / TOOL_SEASONS).toFixed(1)}; banked a season ${fiveNumbers(played.map((entry) => entry.seen.banked))} (mean ${Math.round(total.banked / TOOL_SEASONS)}); windows a season ${(total.windows / TOOL_SEASONS).toFixed(0)}, bust on ${per(total.busts, total.windows)}%`,
    );
    console.log(`    sets: ${sets.slice(0, 5).map(([key, seasons]) => `${key} ${per(seasons, TOOL_SEASONS)}%`).join("; ")}`);
    const earlySets = RELICS_HELD_AT.map((caseId) => `${caseId} ${tally((entry) => nameSet([...(entry.season.relicsAt?.[caseId] ?? [])].sort())).size}`);
    console.log(`    different sets held as an act closes (C-7): ${earlySets.join(", ")}`);
    console.log(`    endings: ${EXPECTED.map((id) => `${id} ${endings.get(id) ?? 0}`).join(", ")}`);
    // 11-d: the same row's seasons by archetype: the sets they end on, and the case closes after case10 that put a tool down.
    const addSwaps = (entries) => entries.map((entry) => lateSwaps(entry.season.caseDynamics)).reduce((all, row) => ({ closes: all.closes + row.closes, swapped: all.swapped + row.swapped }), { closes: 0, swapped: 0 });
    const draftRows = [...new Set(POPULATION)].map((archetype) => {
      const mine = played.filter((_, index) => POPULATION[index % POPULATION.length] === archetype);
      return formatDraftRow(archetype, toolCombos(mine.map((entry) => entry.season.relics)), addSwaps(mine));
    });
    console.log(`    late draft (11-d): ${formatDraftRow("all", toolCombos(played.map((entry) => entry.season.relics)), addSwaps(played))}; by archetype ${draftRows.join("; ")}`);
    const offeredOf = (id) => sum((entry) => entry.table.offered[id] ?? 0);
    console.log(`    taken of offered: ${RELIC_IDS.filter((id) => offeredOf(id) > 0).map((id) => `${id} ${sum((entry) => entry.table.picked[id] ?? 0)}/${offeredOf(id)}`).join(", ")}`);
    const droppedOf = (id) => sum((entry) => entry.table.dropped[id] ?? 0);
    if (RELIC_IDS.some((id) => droppedOf(id) > 0)) console.log(`    put down in a swap: ${RELIC_IDS.filter((id) => droppedOf(id) > 0).map((id) => `${id} ${droppedOf(id)}`).join(", ")}`);
    const feats = UNLOCKABLE.map((id) => {
      const cases = played.map((entry) => entry.table.featAt[id]).filter(Boolean);
      return `${id} ${cases.length}${cases.length ? ` (${fiveNumbers(cases)})` : ""}`;
    });
    console.log(`    feats proved (seasons, and the case each is first proved in, min/p10/p50/p90/max): ${feats.join(", ")}`);
    return played;
  };
  console.log(
    `Tools the codex unlocks (measured, not asserted; ${TOOL_SEASONS} seasons a row, the population's players in turn and the same players in every row; ${RELIC_IDS.length} tools, ${UNLOCKABLE.length} of them unlocked by a feat; a draft as each case from ${CASE_SEQUENCE[3]} to the one before ${CASE_SEQUENCE[CASE_SEQUENCE.length - 1]} closes, ${CASE_SEQUENCE.length - 4} a season)`,
  );
  console.log(" the hand of the seasons above (no stance, no clock run out), random draft:");
  playTools("nothing unlocked, and nothing learned", {});
  playTools("nothing unlocked, need draft that passes on what it has not needed", { policy: "pass" });
  playTools("everything unlocked", { codex: UNLOCKABLE });
  console.log(" the tool hand (a stance charged one window in two, one window in twenty-five run out), random draft:");
  playTools("nothing unlocked, and nothing learned", { hand: true });
  const first = playTools("a new codex, first season", { hand: true, learns: true });
  playTools("the same codex, second season", { hand: true, learns: true }, (index) => first[index].table.codex);
  playTools("everything unlocked", { hand: true, codex: UNLOCKABLE });
  console.log(` the swap at ${RELIC_SLOTS} slots read another way (the tool hand, everything unlocked; the rows above put down by the bot's fixed order):`);
  for (const policy of ["random", "need"]) playTools(`${policy} draft, the least-needed put down`, { hand: true, codex: UNLOCKABLE, policy, drop: "need" });
  console.log(` a cap tried by passing (the tool hand, everything unlocked; no swap: the first tools taken are the ones kept; the table swaps at ${RELIC_SLOTS}, so a cap above it is not tried):`);
  for (const slots of [3, 5]) {
    for (const policy of ["random", "need"]) playTools(`${slots} slots, ${policy} draft`, { hand: true, codex: UNLOCKABLE, slots, policy });
  }
}

/**
 * The ending funnel (measured, not asserted, 2026-10-14: improvement notes C2,
 * for day 10): for each archetype of the population above, and for the two
 * wild-card hands, how its seasons spread over the endings, which answer the
 * finale took, and -- where `src/judgementHabit.js` exists -- which of the
 * judgement habits the result card would name the season. It is the last thing
 * the report prints and it plays no season and draws nothing from the stream,
 * so every line above is the line it was and a before/after diff of a rule
 * change only grows at the bottom.
 *
 * The finale's answer is read as `getEndingVariant` reads it (the last
 * `f_after_*` card of the final case): witness keeps every record and goes
 * outside (폭로), control changes the consent rules from inside (개혁), burn
 * seals everything away (봉인). "none" is a final case closed without one of
 * the three, which the wild card's route can do.
 *
 * The habits are what the card would print for a bot, so `marathon` and
 * `lightning` read the bot's seconds (its think time and pushes), not a
 * person's. Without the module the line says so once and is skipped.
 */
function funnelRow(name) {
  let row = funnelRows.find((entry) => entry.name === name);
  if (!row) funnelRows.push((row = { name, seasons: [] }));
  return row.seasons;
}
function funnelSeason(season) {
  const answer = [...(season.final?.log ?? [])].reverse().find((entry) => /^f_after_(witness|control|burn)$/.test(entry?.choiceId ?? ""));
  return { ending: season.ending.id, finale: answer ? answer.choiceId.slice("f_after_".length) : "none", caseResults: season.caseResults };
}
if (reportMode) {
  const per = (part, whole) => ((100 * part) / Math.max(1, whole)).toFixed(1);
  const tally = (seasons, read) => {
    const map = new Map();
    for (const season of seasons) map.set(read(season), (map.get(read(season)) ?? 0) + 1);
    return map;
  };
  const spreadOf = (map, ids, total) => ids.map((id) => `${id} ${map.get(id) ?? 0} (${per(map.get(id) ?? 0, total)}%)`).join(", ");
  const FINALE = [["witness", "폭로"], ["control", "개혁"], ["burn", "봉인"], ["none", "none"]];
  let habits = null;
  try {
    habits = await import("../src/judgementHabit.js");
  } catch (error) {
    if (error?.code !== "ERR_MODULE_NOT_FOUND" || !String(error.message).includes("judgementHabit")) throw error;
  }
  console.log(`Ending funnel by player (measured, not asserted; each archetype's seasons of the ${SEASONS} above, then the wild-card hands' ${Number(process.env.ENDING_WILD_SEASONS) || 80} seasons each; counts, and the share of that row's seasons)`);
  if (!habits) console.log("  judgement habits: skipped, src/judgementHabit.js is not on this branch");
  for (const { name, seasons } of funnelRows) {
    const total = seasons.length;
    console.log(`  ${name} (${total} seasons): ${spreadOf(tally(seasons, (season) => season.ending), EXPECTED, total)}`);
    const finale = tally(seasons, (season) => season.finale);
    console.log(`    finale: ${FINALE.map(([id, word]) => `${id === "none" ? id : `${id}/${word}`} ${finale.get(id) ?? 0} (${per(finale.get(id) ?? 0, total)}%)`).join(", ")}`);
    if (habits) {
      const named = tally(seasons, (season) => habits.getJudgementHabit(season.caseResults)?.id ?? "(too few windows)");
      console.log(`    habits: ${spreadOf(named, [...habits.JUDGEMENT_HABITS.map((habit) => habit.id), "(too few windows)"], total)}`);
    }
  }
}

/**
 * 18-f (게임성 18차, 12-04 후보 1안): the notes' five baselines against this run, last of all so that every line above is
 * the line it was. A warning only -- nothing is asserted and no exit code moves (sim/doc-baselines.mjs).
 */
for (const line of formatDocBaselines(readDocBaselines(docBaseline))) console.log(line);
