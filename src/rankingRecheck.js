/**
 * Server checks, phase 2 (F1, 서버검증-설계안.md): a stored case row read
 * again, off the page, the way a checker with the service key would read it.
 *
 * Two checks, each pure:
 *
 *   recheckCaseScore    the score the row's summary claims, worked out again
 *                       from its own decision log (gameLogic's
 *                       getGameplayStats, the function the page scored it
 *                       with). Phase 1 marks a score that disagrees with its
 *                       letter; this catches a score that disagrees with the
 *                       play it says it came from -- a summary edited on its
 *                       own (the design's 2nd way in). A log edited to match
 *                       passes: that is what the window replay is for.
 *   recheckCaseWindows  every logged window that carries a replay record
 *                       (gauntlet/windowReplay.js) played again under the
 *                       rules its case was played under.
 *
 * The rules a case was played under depend on the run (tableUnlocks'
 * getTableRules): a NEW GAME+ run plays the prologues under every rule, a
 * story run under fewer. The row says neither in `dynamics`; the case summary
 * will carry `newGamePlus` (NEWGAMEPLUS-이어받기-설계안.md, decision 9 (1)) and
 * already carries `assistStory`, so the rules are read from those.
 *
 * Beside the replay, two checks on a window the record makes possible (the
 * 10-21 answer 7): a sealed card cashed below its seal (the stage refuses that
 * CASH; the reducer never sees which card is sealed), and a response time that
 * is not the window clock the record closed on (the rhythm score reads it).
 *
 * `recheckRun` reads one run's rows together and names the marks the
 * checker would add to its ranking row (the 10-21 answer 6): `score-off-log`
 * and `window-off-replay`. A run is read under the table mark its rows carry
 * (`dynamics.tableRules`, from the last wipe's on: Q-V of 2026-12-02); one
 * this engine cannot replay is not checked (answer 8, `getRunTableMark`).
 *
 * The score reads a decision's briefing (`readSec`, `readClock`, gameLogic's
 * readThrough) since 2026-11-03: a quick pick after a page read through is not
 * a snap. A row from before then logs neither, so it is scored again exactly
 * as it was scored; no version is needed to tell the two apart. The two
 * numbers are the page's own word, like the rest of the log.
 *
 * The page writes the record on every window from this build on
 * (gauntlet/windowTrail.js); a row from an older build, or a window resumed
 * from a save that kept no trail, reports its windows as unrecorded.
 */
import { nodes } from "./gameData.js";
import { CASE_SEQUENCE } from "./gameCases.js";
import { getGameplayStats, getRiskPressure } from "./gameLogic.js";
import { drawRelicOffer, drawStep, getMultiplier, getOpeningGauge, getRelicDraftCost, getRerollSeed, getSealedCardId, normalizeRelicDraft, normalizeSchema, isRankedRulesMark, RULES_MARK_KEY } from "./gauntlet/gauntletEngine.js";
import { RELIC_IDS } from "./gauntlet/relics.js";
import { getTableRules } from "./gauntlet/tableUnlocks.js";
import { isMarkNineOn, isNextOn, RULES_EIGHT_MARK, RULES_NEXT_MARK, RULES_NINE_MARK, RULES_SEVEN_MARK, RULES_TEN_MARK, withMarkEight, withMarkNine, withMarkSeven, withMarkTen, withNextRules } from "./gauntlet/nextTableRules.js";
import { isMarkSeventeenOn, RULES_EIGHTEEN_MARK, RULES_NINETEEN_MARK, RULES_SEVENTEEN_MARK, START_HEAT_DRAW, withMarkEighteen, withMarkNineteen, withMarkSeventeen } from "./gauntlet/nextTableRules.js";
import { RULES_TWENTY_TWO_MARK, withMarkTwentyTwo } from "./gauntlet/nextTableRules.js";
import { RULES_TWENTY_THREE_MARK, withMarkTwentyThree } from "./gauntlet/nextTableRules.js";
import { RULES_TWENTY_FOUR_MARK, withMarkTwentyFour } from "./gauntlet/nextTableRules.js";
import { RULES_TWENTY_SEVEN_MARK, withMarkTwentySeven } from "./gauntlet/nextTableRules.js";
import { RULES_THIRTY_SEVEN_MARK, withMarkThirtySeven } from "./gauntlet/nextTableRules.js";
import { RULES_THIRTY_EIGHT_MARK, RULES_THIRTY_NINE_MARK, withMarkThirtyEight, withMarkThirtyNine } from "./gauntlet/nextTableRules.js";
import { RULES_TWENTY_MARK, RULES_TWENTY_ONE_MARK, withMarkTwenty, withMarkTwentyOne } from "./gauntlet/nextTableRules.js";
import { isMarkFifteenOn, RULES_ELEVEN_MARK, RULES_FIFTEEN_MARK, RULES_FOURTEEN_MARK, RULES_SIXTEEN_MARK, RULES_THIRTEEN_MARK, RULES_TWELVE_MARK, withMarkEleven, withMarkFifteen, withMarkFourteen, withMarkSixteen, withMarkThirteen, withMarkTwelve } from "./gauntlet/nextTableRules.js";
import { recheckWindow } from "./gauntlet/windowReplay.js";
import { riskHarmWeightFor, withRiskHarmWeight } from "./riskLogic.js";
import { getSeasonScore } from "./seasonScore.js";

/** What createCaseSummary copies from getGameplayStats, and so what is compared. */
const SCORE_FIELDS = Object.freeze([
  "burstScore",
  "momentumScore",
  "momentumTier",
  "rank",
  "rhythmScore",
  "cognitionScore",
  "pressureAdaptScore",
  "reflectionScore",
  "consistencyScore",
  "readingScore",
  "exploitPenalty",
  "reframeCount",
  "challengeClearCount",
  "reducedRiskCount",
]);

/**
 * Whether the case in this row was itself played in story mode: its decisions
 * say so (useChoiceCommit marks each `assistStory`). The summary's mark is
 * wider -- a finale carries the season's, a case played again its first
 * close's -- so a finale played at the table after one story case was read as
 * a story table and its windows failed the replay (12-02 리뷰 낮음 3). A row
 * with no decisions is read by its summary, as before.
 */
export function isStoryRow(row) {
  const log = Array.isArray(row?.decision_log) ? row.decision_log.filter((entry) => entry && typeof entry === "object") : [];
  return log.length ? log.some((entry) => entry.assistStory === true) : row?.summary?.assistStory === true;
}

/** The summary as the rules read it: the story mark the row's own play had (`isStoryRow`). */
const playSummary = (row) => (row?.summary && typeof row.summary === "object" ? { ...row.summary, assistStory: isStoryRow(row) } : row?.summary);

/** The decision log entry's key for its window's replay record (the 10-21 answer 2). */
export const WINDOW_RECORD_KEY = "replay";

/**
 * The summary's score set beside the one its log earns. `row` is a case row
 * as stored: `summary`, `decision_log`, `resources` (the resources the case
 * closed on, which the score reads when the log holds no pressure of its own).
 */
export function recheckCaseScore(row) {
  const log = Array.isArray(row?.decision_log) ? row.decision_log : null;
  const summary = row?.summary;
  if (!log || !summary || typeof summary !== "object") return { status: "unreadable", differs: [] };
  // G49 (RULES_MARK 15): the pressure weighs 사람 피해 as the row's rules did (a story case as before).
  const weight = riskHarmWeightFor(isMarkFifteenOn(rowRules(row)), isStoryRow(row));
  const stats = withRiskHarmWeight(weight, () => getGameplayStats(log, getRiskPressure(row.resources ?? summary.finalResources ?? {})));
  const differs = SCORE_FIELDS.filter((field) => field in summary && summary[field] !== stats[field]);
  return { status: differs.length ? "mismatch" : "match", differs, expected: stats };
}

/**
 * The rules a stored case was played under, from what its summary says of the
 * run and the RULES_MARK its row carries (`mark`): a row marked
 * RULES_NEXT_MARK or later was played under the next rules (G1~G7,
 * nextTableRules.js), an earlier one under the rules before them; one marked
 * RULES_SEVEN_MARK or later under RULES_MARK 7's too (G11b·c, G13, G16, G18),
 * an earlier one without them. With no mark, the rules this engine plays now.
 */
export function getRowRules(caseId, summary, mark = undefined) {
  // RULES_MARK 17 (9-e): a row of 16 or before was played on the ladder before it (`rulesMark`, tableUnlocks.js).
  const known = mark !== undefined && mark !== null;
  const rules = getTableRules(caseId, { veteran: summary?.newGamePlus === true, story: summary?.assistStory === true, ...(known ? { rulesMark: Number(mark) } : null) });
  if (!known) return rules;
  // RULES_MARK 8 (G19~G26): a row of 5 to 7 is played again without them (`before8`); RULES_MARK 9 (G29~G37) likewise for a row of 8 (`before9`),
  // and RULES_MARK 10 (G40~G42) for a row of 9 (`before10`).
  const eight = withMarkEight(withMarkSeven(withNextRules(rules, Number(mark) >= RULES_NEXT_MARK), Number(mark) >= RULES_SEVEN_MARK), Number(mark) >= RULES_EIGHT_MARK);
  const ten = withMarkTen(withMarkNine(eight, Number(mark) >= RULES_NINE_MARK), Number(mark) >= RULES_TEN_MARK);
  // RULES_MARK 11 (G38·G39): a row of 10 or before is played again without them (`before11`),
  // and RULES_MARK 12 (G46) for a row of 11 or before (`before12`).
  const twelve = withMarkTwelve(withMarkEleven(ten, Number(mark) >= RULES_ELEVEN_MARK), Number(mark) >= RULES_TWELVE_MARK);
  // RULES_MARK 13 (G44·G45·G47): a row of 12 or before is played again without them (`before13`),
  // and RULES_MARK 14 (G50·G51) for a row of 13 or before (`before14`), RULES_MARK 15 (G48·G49) for one of 14 or before (`before15`).
  const fourteen = withMarkFourteen(withMarkThirteen(twelve, Number(mark) >= RULES_THIRTEEN_MARK), Number(mark) >= RULES_FOURTEEN_MARK);
  // RULES_MARK 16 (G52·G53·G54·G55): a row of 15 or before is played again without them (`before16`).
  const sixteen = withMarkSixteen(withMarkFifteen(fourteen, Number(mark) >= RULES_FIFTEEN_MARK), Number(mark) >= RULES_SIXTEEN_MARK);
  // RULES_MARK 17 (9-a·9-e): a row of 16 or before is played again without them (`before17`),
  // RULES_MARK 18 (9-g) for a row of 17 or before (`before18`), and 19 (10-b) for a row of 18 or before (`before19`).
  const eighteen = withMarkEighteen(withMarkSeventeen(sixteen, Number(mark) >= RULES_SEVENTEEN_MARK), Number(mark) >= RULES_EIGHTEEN_MARK);
  // RULES_MARK 20 (11-a): a row of 19 or before is played again with every streak to x1.6 (`before20`).
  // RULES_MARK 21 (11-f): a row of 20 or before is played again as before21 (the hearing's own board carries its cut).
  const twenty = withMarkTwenty(withMarkNineteen(eighteen, Number(mark) >= RULES_NINETEEN_MARK), Number(mark) >= RULES_TWENTY_MARK);
  const twentyOne = withMarkTwentyOne(twenty, Number(mark) >= RULES_TWENTY_ONE_MARK);
  // RULES_MARK 22 (12-c): a row of 21 or before is played again as before22.
  const twentyTwo = withMarkTwentyTwo(twentyOne, Number(mark) >= RULES_TWENTY_TWO_MARK);
  // RULES_MARK 23 (12-a): a row of 22 or before is played again as before23.
  const twentyThree = withMarkTwentyThree(twentyTwo, Number(mark) >= RULES_TWENTY_THREE_MARK);
  // RULES_MARK 24 (12-b): a row of 23 or before is played again as before24.
  // RULES_MARK 26 (13-e) moves no rule set: 6막·7막·8막's climbing chips ride on the board (`chipsScale`), paid and replayed as dealt.
  const twentyFour = withMarkTwentyFour(twentyThree, Number(mark) >= RULES_TWENTY_FOUR_MARK);
  // RULES_MARK 27 (14-a): a row of 26 or before is played again as before27 (G13's ladder, no cap on looks).
  // RULES_MARK 35 (17-d) moves no rule set: the settlement recheck reads the share of a ×64 cash's harm off the row's mark (`skillHarmShareAt`).
  // RULES_MARK 36 (18-b) moves no rule set: the ending reads three signatures' half weight off its rows' marks (seasonStanding.js `readSignTally`).
  const twentySeven = withMarkTwentySeven(twentyFour, Number(mark) >= RULES_TWENTY_SEVEN_MARK);
  // RULES_MARK 37 (20-a): a row of 36 or before is played again as before37 (BLACKOUT's 6 from 2막).
  const thirtySeven = withMarkThirtySeven(twentySeven, Number(mark) >= RULES_THIRTY_SEVEN_MARK);
  // RULES_MARK 38 (21-a): a row of 37 or before is played again as before38 (BLACKOUT's 4 in 8막 too).
  const thirtyEight = withMarkThirtyEight(thirtySeven, Number(mark) >= RULES_THIRTY_EIGHT_MARK);
  // RULES_MARK 39 (21-b): a row of 38 or before is played again as before39 (CARBON COPY's 3 from 2막).
  return withMarkThirtyNine(thirtyEight, Number(mark) >= RULES_THIRTY_NINE_MARK);
}

/**
 * Whether a logged decision staked the card its board sealed and cashed it
 * below the seal. The stage seals the richest card of the hand on a board
 * with `sealHighest` and refuses its CASH until the heat reaches `sealBreak`
 * (GauntletStage's `sealedLock`); a card the room played (`forced`) is not the
 * player's stake. The hand is read as the scene deals it (node.choices). The
 * page can add a card or two to it (a memory, an adaptive or a relationship
 * card, GameRuntime's `fixedChoices`); a richer one of those would have taken
 * the seal instead, which is why this is a mark someone reads, not a refusal.
 */
export function isSealedCash(entry, window) {
  const schema = normalizeSchema(window?.schema);
  if (!schema.sealHighest || entry?.threshold?.forced || window?.status !== "cashed") return false;
  const sealedId = getSealedCardId(nodes[entry?.nodeId]?.choices ?? [], schema);
  return Boolean(sealedId) && sealedId === entry.choiceId && window.gauge < schema.sealBreak;
}

/**
 * Whether a logged response time is not the window clock its record closed
 * on: useChoiceCommit logs `getWindowResponseTime`, the window's clock rounded
 * to a second (one at least). The record's end is rounded up to the
 * thousandth, so a second either way is the rounding. A window closed with its
 * clock at 0 is timed by the wall clock instead and is not read.
 */
export function isTimeOffClock(entry, record) {
  const end = Number(record?.end);
  const logged = Number(entry?.responseTimeSec);
  if (!(end > 0) || !Number.isFinite(logged)) return false;
  return Math.abs(logged - Math.max(1, Math.round(end))) > 1;
}

/**
 * Whether a logged window's 판 읽기 read (`threshold.read`, `[bare, seer]`,
 * tableAfterword.js readWindowAgainstSeer) is not the replayed window's. The
 * burst score sums it (C-1(1), seasonScore.js getReadingScore), so it is held
 * to the replay like the heat and the wall: the seer's heat is dealt again
 * from the replayed board and seed (push while the largest step stays under
 * the wall), a bust keeps nothing, and a cash keeps the card's chips at the
 * replayed heat. The chips themselves are not in the record; they are read
 * back off the seer's number, as a whole number of chips, and the bare number
 * must be those chips at the heat the window closed on -- within a point and
 * 3%, for the heat the log rounds and the multiplier's steps. A log with no
 * read (an older build) is not read.
 */
function isReadOffReplay(read, window) {
  if (!Array.isArray(read)) return false;
  const [bare, seer] = read.map(Number);
  if (!(Number.isFinite(bare) && Number.isFinite(seer) && bare >= 0 && seer >= 0)) return true;
  const { schema } = window;
  // 9-a (RULES_MARK 17): from the heat the window opened at, its own start heat too.
  let gauge = getOpeningGauge(schema, window.seed);
  for (let push = 1; push < 40 && gauge + schema.stepMax < window.wall; push += 1) gauge += drawStep(schema, window.seed, push);
  const chips = Math.round(seer / getMultiplier(gauge));
  if (Math.abs(seer - Math.round(chips * getMultiplier(gauge))) > 0.5) return true;
  if (window.status !== "cashed") return bare !== 0;
  const expected = chips * getMultiplier(window.gauge);
  return Math.abs(bare - expected) > 1 + expected * 0.03;
}

/** A seed the page deals again after a rolled-back save: `~1` to `~49` (useRunReadout's dealGauntletSeed). */
const SEED_TAIL = /^~([1-9]|[1-4][0-9])$/;

/**
 * Whether a window's seed is the one the page deals at that place (S1, the
 * 10-21 evening answer 1): `run_id:windowIndex:nodeId` (GameRuntime's
 * `seedBase`), with at most a re-deal tail. `windowIndex` counts every window
 * the run settled, one each, so a case row's windows are the last `n` before
 * its `dynamics.windowIndex`. A record whose seed is anything else picked the
 * wall it was played against -- the replay would pass, the seed does not.
 * Returns "base" for the dealt seed, "tail" for a re-deal, "off" otherwise.
 */
export function readSeed(seed, { runId, windowIndex, nodeId }) {
  const base = `${runId}:${windowIndex}:${nodeId}`;
  if (seed === base) return "base";
  return typeof seed === "string" && seed.startsWith(base) && SEED_TAIL.test(seed.slice(base.length)) ? "tail" : "off";
}

/**
 * Every logged window of a case row, replayed, with the checks above on each
 * one that replays, and its seed read against its place in the run. Returns
 * the counts by status, the re-dealt seeds (`seedTails`: a rolled-back save
 * does it, and so does a player shopping for a wall, so they are counted and
 * reported, not marked), and the entries that did not pass, by their place in
 * the log.
 */
export function recheckCaseWindows(row, { recordKey = WINDOW_RECORD_KEY, rules = null } = {}) {
  const log = Array.isArray(row?.decision_log) ? row.decision_log : [];
  const caseRules = rules ?? rowRules(row);
  const counts = { match: 0, mismatch: 0, unreplayable: 0, abandoned: 0, unrecorded: 0 };
  const findings = [];
  const windows = log.filter((entry) => entry?.threshold);
  const closedAt = Number(row?.dynamics?.windowIndex);
  const firstIndex = Number.isInteger(closedAt) && typeof row?.run_id === "string" ? closedAt - windows.length : null;
  // 9-a (RULES_MARK 17): the start heat a board may draw is the row's rules', not the record's to choose
  // (a row with no mark is older than the marks, and is not held to it).
  const marked = row?.dynamics?.[RULES_MARK_KEY] !== undefined && row?.dynamics?.[RULES_MARK_KEY] !== null;
  const startDraw = marked ? (isMarkSeventeenOn(caseRules) && !isStoryRow(row) ? START_HEAT_DRAW : 0) : null;
  let seedTails = 0;
  log.forEach((entry, index) => {
    const threshold = entry?.threshold;
    if (!threshold) return;
    const record = entry[recordKey];
    if (!record && threshold.cause !== "abandon") {
      counts.unrecorded += 1;
      return;
    }
    const result = recheckWindow(record, threshold, caseRules);
    const differs = [...result.differs];
    if (result.window && !result.problem) {
      if (isSealedCash(entry, result.window)) differs.push("sealed");
      if (isTimeOffClock(entry, record)) differs.push("responseTime");
      if (isReadOffReplay(threshold.read, result.window)) differs.push("read");
      if (startDraw !== null && (result.window.schema.startDraw ?? 0) !== startDraw) differs.push("startHeat");
    }
    if (record && firstIndex !== null) {
      const seed = readSeed(record.seed, { runId: row.run_id, windowIndex: firstIndex + windows.indexOf(entry), nodeId: entry.nodeId });
      if (seed === "off") differs.push("seed");
      if (seed === "tail") seedTails += 1;
    }
    const status = result.status === "abandoned" ? "abandoned" : result.status === "unreplayable" ? "unreplayable" : differs.length ? "mismatch" : "match";
    counts[status] += 1;
    if (status === "mismatch" || status === "unreplayable") findings.push({ index, status, differs, problem: result.problem });
  });
  return { counts, findings, seedTails };
}

/**
 * The display mark for a draft that does not hold together (C9 decision 6 (1)):
 * shown by verify-ranking-rows.mjs beside the others, never a refusal.
 *
 * Not yet written to the database: ranking_set_recheck_marks (20261023000000)
 * raises on a mark it does not list, so verify-ranking-rows.mjs leaves this one
 * out of the write (`DB_MARKS` there) until the 11-12 ranking wipe's
 * migration takes it (supabase/migrations/20261112000000_ranking_reset_rules_mark4_relic_draft.sql,
 * drafted 2026-11-05 with these three pieces in it; no migration of their own):
 *
 *   -- ranking_set_recheck_marks: the checker's marks, with the draft's
 *   v_recheck constant text[] := array['chain-off-log', 'relic-draft', 'score-off-log', 'window-no-replay', 'window-off-replay'];
 *   -- playtest_sessions_dynamics_shape: the season's spent column, a whole number of 0 or more
 *   and (not (dynamics ? 'seasonSpent') or (jsonb_typeof(dynamics -> 'seasonSpent') = 'number' and (dynamics ->> 'seasonSpent')::numeric >= 0))
 *   -- the log's draft cost, one of the four a draft can come to
 *   and not jsonb_path_exists(decision_log, '$[*].relicDraft.cost ? (@ != 0 && @ != 4000 && @ != 12000 && @ != 16000)')
 */
export const RELIC_DRAFT_MARK = "relic-draft";

const numberOf = (value) => (typeof value === "number" && Number.isFinite(value) ? value : null);
const sameIds = (left, right) => Array.isArray(left) && Array.isArray(right) && left.length === right.length && left.every((id, index) => id === right[index]);

/**
 * Every draft a case row's log carries (`relicDraft`, on the first decision
 * after the draft), drawn again and priced: the offer and a reroll's are what
 * `drawRelicOffer` deals from the draft's seed, pool and held relics; every id
 * is a relic; the picks come out of the last offer, two only when one more was
 * bought; the cost is the price of what was bought; no money spent on a story
 * case or a replay, nor more than the case opened with in its vault; the held
 * relics are the ones the case opened on; and the seed is the last window of
 * the case before (`before`, when that row is here and recorded it).
 */
export function recheckRelicDraft(row, before = null) {
  const log = Array.isArray(row?.decision_log) ? row.decision_log : [];
  const open = row?.dynamics?.open;
  const findings = [];
  let drafts = 0;
  log.forEach((entry, index) => {
    if (!entry?.relicDraft) return;
    drafts += 1;
    const raw = entry.relicDraft;
    const draft = normalizeRelicDraft(raw);
    const differs = [];
    if (!draft) differs.push("shape");
    else {
      const known = (list) => Array.isArray(list) && list.every((id) => RELIC_IDS.includes(id));
      if (!known(raw.pool) || !known(raw.owned) || !known(raw.offer) || !known(raw.picked) || (raw.reroll && !known(raw.reroll.offer))) differs.push("ids");
      // G33 (RULES_MARK 9): the side that handed a card over draws the offer with it; a row of 8 or less has none.
      const side = draft.side ?? null;
      const nine = Number(row?.dynamics?.[RULES_MARK_KEY]) >= RULES_NINE_MARK;
      if (side !== null ? !isMarkNineOn(rowRules(row)) : nine) differs.push("side");
      if (!sameIds(draft.offer, drawRelicOffer(draft.seed, draft.pool, draft.owned, side))) differs.push("offer");
      if (draft.reroll && !sameIds(draft.reroll.offer, drawRelicOffer(getRerollSeed(draft.seed), draft.pool, draft.owned, side))) differs.push("reroll");
      const last = draft.reroll?.offer ?? draft.offer;
      if (draft.picked.some((id) => !last.includes(id)) || draft.picked.length > (draft.extra ? 2 : 1)) differs.push("picked");
      // G25: a refined tool is one the draft held.
      if (draft.refine && !draft.owned.includes(draft.refine)) differs.push("refine");
      if (numberOf(raw.cost) !== getRelicDraftCost(draft, rowRules(row))) differs.push("cost");
      if (draft.cost > 0 && (open?.story === true || open?.practice === true || entry.assistStory)) differs.push("spent");
      if (draft.cost > 0 && numberOf(open?.vault) !== null && draft.cost > open.vault) differs.push("vault");
      if (Array.isArray(open?.relics) && !sameIds(draft.owned, open.relics)) differs.push("owned");
      const closing = Array.isArray(before?.decision_log) ? before.decision_log.at(-1)?.[WINDOW_RECORD_KEY] : null;
      if (closing && closing.seed !== undefined && String(closing.seed) !== draft.seed) differs.push("seed");
    }
    if (differs.length) findings.push({ index, differs });
  });
  return { drafts, findings };
}

/** The rules a case row was played under (`getRowRules`, by its RULES_MARK and its own play's story mark): what prices its draft (G4). */
export const rowRules = (row) => getRowRules(row?.case_id, playSummary(row), row?.dynamics?.[RULES_MARK_KEY]);

/** What a case row's drafts cost in all: the vault may be down by this much from the close before (chainRecheck.js). */
export function getRowDraftCost(row) {
  const log = Array.isArray(row?.decision_log) ? row.decision_log : [];
  return log.reduce((sum, entry) => sum + (entry?.relicDraft ? Math.max(0, numberOf(entry.relicDraft.cost) ?? 0) : 0), 0);
}

/**
 * The one table mark a run's case rows were played under (`dynamics.tableRules`),
 * or null when this engine cannot replay them: a mark below RANKED_RULES_FLOOR
 * or past RULES_MARK, none, or rows that say different marks. Until Q-V (the
 * user's 「1」 of 2026-12-02) only RULES_MARK itself was read (the 10-21 answer
 * 8); a season begun at an older mark keeps its rules to its end, and
 * `getRowRules` plays each row again under the mark it carries.
 */
export function getRunTableMark(caseRows = []) {
  const marks = new Set(caseRows.map((row) => row?.dynamics?.[RULES_MARK_KEY]));
  if (marks.size !== 1) return null;
  const [mark] = marks;
  return isRankedRulesMark(mark) ? mark : null;
}

/**
 * The marks the checker adds to a ranking row (the 10-21 answer 6, and the
 * evening's answer for a window that left no record).
 *
 *   score-off-log      a case summary off its own log, or the ranking row's
 *                      score off the mean of the run's case rows (its other
 *                      score fields off the final case row's).
 *   window-off-replay  a window that does not replay to its threshold, a
 *                      record that does not hold together, a sealed cash, a
 *                      response time off the clock, a 판 읽기 read off the
 *                      replay, or a seed the page would not have dealt there.
 *   window-no-replay   a window with no record in a run whose build writes
 *                      them (below).
 */
export const RECHECK_MARKS = Object.freeze(["score-off-log", "window-off-replay", "window-no-replay"]);

/*
 * The chain check's mark (F1 phase 3, S5), `chain-off-log`, is CHAIN_MARK in
 * src/chainRecheck.js (S4), its one home. ranking_set_recheck_marks allows it
 * beside RECHECK_MARKS.
 *
 * That function states the four checker marks of a run whole: a checker mark
 * left out of p_marks is taken off the row. So the chain's result must go in
 * the same call as this checker's (recheckRun's marks plus recheckChain's), in
 * the same run of verify-ranking-rows.mjs; a separate call would wipe the
 * other's marks. Wiring recheckChain into that run is S6, not done here.
 */

/**
 * One run read together: its case rows (`case_id` a case) and its ranking row
 * (`season-final`, whose summary the server copied from the `final` case
 * row, its score the mean of the case rows'). Returns the marks for the ranking row and what led to them, case by
 * case, and the run's status:
 *
 *   checked     played on a build that writes replay records, and read whole.
 *   unrecorded  no window of the run carries a record: a build from before
 *               the record (or one that left every record out). The scores are
 *               still worked out again, but the run is not "checked": the
 *               database keeps the two apart (`rechecked_at`).
 *   unverified  case rows under table rules this engine cannot replay (below
 *               the last wipe's mark, or marks that differ: `getRunTableMark`); not read.
 *
 * Which rows must carry records. RULES_MARK does not say (it is 2 before and
 * after the record), and the case summary carries no build mark, so the run
 * says it itself: the first case row (in season order) with any recorded
 * window was played on a build that writes them, and from that case on every
 * window but a walked-away one must have a record. A missing one is marked
 * `window-no-replay`. Before it, a run begun on an older build and finished on
 * this one is not marked. A window resumed from a save an older build wrote,
 * and a trail past 200 presses, also leave none, which is why this is a mark.
 */
export function recheckRun(rows = []) {
  const ranking = rows.find((row) => row?.case_id === "season-final") ?? null;
  const order = (row) => {
    const at = CASE_SEQUENCE.indexOf(row.case_id);
    return at < 0 ? CASE_SEQUENCE.length : at;
  };
  const cases = rows.filter((row) => row && row.case_id !== "season-final").sort((a, b) => order(a) - order(b));
  if (cases.length && getRunTableMark(cases) === null) return { status: "unverified", marks: [], cases: [] };
  const marks = new Set();
  let recorded = false;
  // G4: under the next rules a season buys 「하나 더」 once (gauntletEngine.js `buyExtraRelic`).
  const extras = cases.reduce((sum, row) => sum + (Array.isArray(row.decision_log) ? row.decision_log : []).filter((entry) => entry?.relicDraft?.extra === true).length, 0);
  if (cases.length && isNextOn(rowRules(cases[0])) && extras > 1) marks.add(RELIC_DRAFT_MARK);
  const report = cases.map((row, at) => {
    const score = recheckCaseScore(row);
    const windows = recheckCaseWindows(row);
    // The case before in the season, when it is the row before here (a gap leaves the seed unread).
    const previous = at > 0 && CASE_SEQUENCE.indexOf(cases[at - 1].case_id) === CASE_SEQUENCE.indexOf(row.case_id) - 1 ? cases[at - 1] : null;
    const drafts = recheckRelicDraft(row, previous);
    if (drafts.findings.length) marks.add(RELIC_DRAFT_MARK);
    const { match, mismatch, unreplayable, unrecorded } = windows.counts;
    if (match + mismatch + unreplayable > 0) recorded = true;
    if (score.status !== "match") marks.add("score-off-log");
    if (mismatch || unreplayable) marks.add("window-off-replay");
    if (recorded && unrecorded) marks.add("window-no-replay");
    return { caseId: row.case_id, score: { status: score.status, differs: score.differs }, windows, drafts };
  });
  // The ranking row's score is the mean of the run's case rows (C-2 and Q25,
  // `getSeasonScore`; the server's ranking_run_summary writes it from the same
  // rows), and its other score fields are the final case's, copied: either can
  // only differ if a row was written by something else than the page.
  const final = cases.find((row) => row.case_id === "final");
  const season = getSeasonScore(Object.fromEntries(cases.map((row) => [row.case_id, row.summary])));
  const expected = (field) => (Object.hasOwn(season, field) ? season[field] : final.summary?.[field]);
  const rankingDiffers = ranking && final ? SCORE_FIELDS.filter((field) => ranking.summary?.[field] !== expected(field)) : [];
  if (rankingDiffers.length) marks.add("score-off-log");
  return { status: recorded ? "checked" : "unrecorded", marks: [...RECHECK_MARKS, RELIC_DRAFT_MARK].filter((mark) => marks.has(mark)), rankingDiffers, cases: report };
}
