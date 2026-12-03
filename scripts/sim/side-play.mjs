/**
 * 게임성 13차 13-b (결정 12-03 Q3 (1)): the stories between cases (사건 17-1,
 * src/sideCases.js) played by the season bot, for measurement only.
 *
 * Off by default (`SIDE_PLAY=1` turns it on), so every script that plays
 * seasons prints what it printed before. On, a season plays each story right
 * after the case it follows (`unlockAfter`), once the case's close and its
 * 보상금 are done -- where the result page offers it -- and before the next
 * case opens. It plays it as the app does: the run opens on the season's vault
 * and the closing row's resources (state/sideRun.js `createSideRun`,
 * sideStart.js), each scene is settled by `advanceSideRun`, and the close's
 * net (`sideCarryOf`) goes into the season's vault once (gauntletEngine.js
 * `carrySideCase`). Only the money comes back; the story's resources and log
 * stay in the story, as on the page.
 *
 * The hand is the season's own: the card its policy scores best, the table
 * played by its `playWindow` (heat, heartbeat, look). The story draws from a
 * stream of its own (`sideSeed`), and the season's stream is put back after
 * it, so a season with the stories deals every one of its own boards as the
 * season without them: a pair differs by the carry alone.
 */
export const SIDE_PLAY = process.env.SIDE_PLAY === "1";

/** The modules and the eleven packs, loaded only when the stories are played. */
export async function loadSideKit() {
  const [{ SIDE_CASES }, sideRun, { sideStartResources }, { getSettlementRules }, { carrySideCase, normalizeRunState }] = await Promise.all([
    import("../../src/nodes/sidePacks.js"),
    import("../../src/state/sideRun.js"),
    import("../../src/sideStart.js"),
    import("../../src/state/settleChoice.js"),
    import("../../src/gauntlet/gauntletEngine.js"),
  ]);
  const stories = await Promise.all(SIDE_CASES.filter((entry) => !entry.fixture && entry.unlockAfter).map(async (entry) => ({ entry, pack: sideRun.prepareSidePack(await entry.load()) })));
  const after = new Map();
  for (const story of stories) after.set(story.entry.unlockAfter, [...(after.get(story.entry.unlockAfter) ?? []), story]);
  return { ...sideRun, sideStartResources, getSettlementRules, carrySideCase, normalizeRunState, stories, after };
}

/** A story's own stream: the season and the story, never the season's stream. */
export function sideSeed(seasonIndex, caseId) {
  // `seasonIndex` is a number in the population and a name in the paired hands (`pair:money:3`): both are read as text.
  let hash = 0x13b;
  for (const char of `${seasonIndex}:${caseId}`) hash = (Math.imul(hash ^ char.charCodeAt(0), 16777619)) >>> 0;
  return hash;
}

export const newSideTally = () => ({ plays: 0, windows: 0, busts: 0, refused: 0, carries: [] });

/**
 * One story played to its close by `hand` (`{ policy, scoreCard, playWindow,
 * playedRules }`, the season bot's), opened on `vault` and `closing` (the
 * closing row's resources). Returns the closed run, or the run where the step
 * cap left it (a close it never reached moves nothing).
 */
export function playSideStory(kit, { entry, pack }, { seasonIndex, vault, closing, hand, tally }) {
  let state = kit.createSideRun(pack, { runId: `bot-${seasonIndex}-${entry.id}`, resources: kit.sideStartResources(pack, closing), vault });
  for (let step = 0; step < 40 && !state.outcomeChoiceId; step += 1) {
    const node = pack.nodes[state.nodeId];
    const cards = (node?.choices ?? []).filter((card) => card.type !== "reframe");
    if (!cards.length) break;
    const run = kit.normalizeRunState(state.run);
    const choice = cards.reduce((best, card) => {
      const score = hand.scoreCard(hand.policy, card, state.resources, { cards, schema: run.schema });
      return !best || score > best.score ? { card, score } : best;
    }, null).card;
    const { rules } = kit.getSettlementRules({ caseId: state.caseId, run, caseClosed: false });
    const window = hand.playWindow(hand.policy, run, kit.sideWindowSeed(state), hand.playedRules(rules), null, state.resources.trust);
    const next = kit.advanceSideRun(pack, state, { choice, window });
    if (next === state) break;
    tally.windows += 1;
    if (next.log.at(-1)?.busted) tally.busts += 1;
    state = next;
  }
  tally.plays += 1;
  return state;
}

/** Five numbers of a list (min/p10/p50/p90/max), for the report line. */
export function fiveOf(values) {
  if (!values.length) return "-";
  const sorted = [...values].sort((a, b) => a - b);
  const at = (share) => sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))];
  return `${sorted[0]}/${at(0.1)}/${at(0.5)}/${at(0.9)}/${sorted.at(-1)}`;
}

/** The report line: what the stories moved, a season, from the tallies of the seasons played. */
export function formatSideLine(tallies) {
  const seasons = tallies.length;
  const sum = (key) => tallies.reduce((total, tally) => total + tally[key], 0);
  const amounts = tallies.flatMap((tally) => tally.carries.map((carry) => carry.amount));
  const net = tallies.map((tally) => tally.carries.reduce((total, carry) => total + carry.amount, 0));
  const windows = sum("windows");
  const lost = amounts.filter((amount) => amount < 0).length;
  const mean = (values) => (values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : 0);
  return `Side cases (13-b, measured, SIDE_PLAY=1): ${sum("plays")} stories in ${seasons} seasons, ${windows} boards, BUST ${windows ? ((100 * sum("busts")) / windows).toFixed(1) : "0.0"}%; carry a story mean ${mean(amounts)} (min/p10/p50/p90/max ${fiveOf(amounts)}), lost ${amounts.length ? ((100 * lost) / amounts.length).toFixed(1) : "0.0"}%; a season's net mean ${mean(net)} (${fiveOf(net)}); refused ${sum("refused")}`;
}
