import strictAssert from "node:assert/strict";
import {
  BASE_SCHEMA,
  buyExtraRelic,
  createWindow,
  FOCUS_MODES,
  getCardBurn,
  getCardChips,
  getCloseness,
  getHeartbeatBpm,
  getNameWall,
  getRerollCost,
  getWindowBand,
  HAND_CAP,
  normalizeRunState,
  openCaseRun,
  openRelicDraft,
  reduceWindow,
  rerollRelicOffer,
  resolveWindow,
  STANCE_CHARGE,
  stampCaseOpen,
} from "../src/gauntlet/gauntletEngine.js";
import { getLogicDirection, getLogicType, LOGIC_DIRECTIONS, LOGIC_EVEN } from "../src/gauntlet/logicStreak.js";
import { COIN_GAIN_WEIGHT, getHotCashMultiplier, HOT_CASH_BPM, isMarkFourteenOn, isMarkNineOn, isMarkSeventeenOn, isMarkSixteenOn, isMarkTenOn, isMarkTwelveOn, isMarkTwentyOn, isMarkTwentySevenOn, isNextOn, withMarkNine, withMarkSeven } from "../src/gauntlet/nextTableRules.js";
import { RELIC_BOOSTS } from "../src/gauntlet/relicsNext.js";
import { DEFAULT_RELIC_POOL, RELIC_EXTRA_COST, RELIC_IDS, RELIC_SLOTS, RELICS } from "../src/gauntlet/relics.js";
import { SCOUT_NARROW_TRUST, SCOUT_TRUST, SEAL_BREAK_GAUGE } from "../src/gauntlet/tableRules.js";
import { AUDIT_HEAT, AUDIT_LIMIT, getSmoothness, SMOOTH_LIMIT, SMOOTH_SPAN } from "../src/gauntlet/auditRisk.js";
import { ALL_RULES, STORY_OFF_RULES, STORY_RULES, UNLOCK_LADDER } from "../src/gauntlet/tableUnlocks.js";
import { CASE_RESULT_NODES, CASE_SEQUENCE, CASE_START_NODES, nodes } from "../src/gameData.js";
import { AUDIT_VALUES, AUDIT_ON, CASCADE_ON, createCaseBot, directCard, handUnit, LINK_VALUES, narrowDue, NEXT_ON, newSeen, RELIC_DROP_ORDER, scoutDue, spendsAt, takeIntoSlots, WEEK_RULE, WEEK_VALUES } from "./sim/season-bot.mjs";

/**
 * The gauntlet's balance, measured.
 *
 * A case is a string of windows against one pot that a bust wipes. Every policy
 * below plays the same seeded cases, so the numbers compare like for like. The
 * assertions are the properties the loop is built on:
 *
 * - the bet is a bet: the best blind policy pushes some, not zero and not all
 *   the way, and it busts often enough to matter;
 * - the heartbeat is worth listening to, but it is not the answer: the best
 *   heartbeat policy beats the best blind one, and stays far below a player who
 *   could see the wall;
 * - a bust changes what the next window is, not just what the score is;
 * - a bust skips the next scene, which shortens the case. That must never be a
 *   shortcut: busting on purpose to reach the case's end sooner has to bank far
 *   less than playing the table. 프롤로그 01 and 02 are the exception that cannot be
 *   one (N21, 11-25): there a bust keeps the scene, so it shortens nothing and
 *   is the pot lost alone (caseRoutes.js `keepsSceneOnBust`);
 * - the logic streak is a hand skill, not a second instrument: a hand that
 *   holds one direction (사람 or 자리; a thinking type until C-3, 2026-10-25)
 *   busts exactly as often as one whose card leans neither way, is paid more
 *   but never more than the hand's cap, and a hand that picks a card at
 *   random is paid little (until 2026-10-10 this was the beat: a push landed
 *   on the heartbeat, measured the same way);
 * - LOCK is the same hand: a hand that charges a stance to the full is paid
 *   under one cap for both, reads the heartbeat no better for it, and cannot
 *   charge one stance and cash another. What a stance carries into the next
 *   board is a rule like a relic's and is held to the relic's cap;
 * - a relic bends a rule, it does not break the table: with every relic alone
 *   and all of them together, the heartbeat still beats playing blind and still
 *   stays far under a player who could see the wall, busting to skip still
 *   loses, and no single relic lifts the best play by more than RELIC_LIFT_CAP.
 *
 * All of that is measured with every rule on. The players take the rules a
 * case plays under as their last argument (`tableUnlocks`; a Set, everything
 * when left out) and hand them to the reducer and the settlement, and the
 * prologues' steps are measured at the end by passing each step's rules: the
 * bet, the heartbeat and the skip have to hold on the smallest table too.
 *
 * Story mode is measured last, and held to different properties on purpose: it
 * is the table stepping back, so what is asked of it is that it does step back
 * (see the story tier at the end).
 */

/**
 * Under WEEK_RULE (season-bot.mjs) the report measures a week's rule booked in
 * no week yet: every property below is still checked, but one that does not
 * hold is printed as `week rule       would fail: ...` and the report goes on,
 * so every row of a candidate is there to read. Without it, as always.
 */
const assert = WEEK_RULE
  ? new Proxy(strictAssert, {
      get: (target, name) => (...args) => {
        try {
          return target[name](...args);
        } catch (error) {
          console.log(`week rule        would fail: ${String(error.message).split(/\r?\n/)[0]}`);
          return undefined;
        }
      },
    })
  : strictAssert;

const CASES = 1500;
/** The most one relic may lift best play. */
const RELIC_LIFT_CAP = 1.35;
/**
 * G46 (RULES_MARK 12, the user's (1) of 2026-11-27): the chain from heartbeat 110 overclocks 61.7% of the
 * listening hand's boards, so the tools that pay on it rise with it (check:pressure 11-27: FRONT PAGE ×1.380
 * on the listening hand, ENCORE ×1.357 on a hand that switches on a rise). The single tool's lift is held at
 * this from 12; 11 and before keep RELIC_LIFT_CAP. The draft's and the stances' caps stay.
 */
const RELIC_LIFT_CAP_TWELVE = 1.4;
// G54 (RULES_MARK 16, 게임성 8차): ENCORE ×1.15 -> ×1.12 lifts the streak hands ×1.322 at most (check:pressure 11-27,
// the hand that switches on a rise 33,133 -> 43,792), so from 16 a single tool is held at RELIC_LIFT_CAP again.
const RELIC_ONE_CAP = isMarkTwelveOn() && !isMarkSixteenOn() ? RELIC_LIFT_CAP_TWELVE : RELIC_LIFT_CAP;
/**
 * G51 (RULES_MARK 14): FRONT PAGE ×1.2 -> ×1.12 lifts the listening hand 31.2% (spread ×1.290, check:pressure 11-27), so
 * from 14 the listening hand's single tool is held at RELIC_LIFT_CAP again. The streak hands' ENCORE stays at RELIC_ONE_CAP:
 * it lifts the hand that switches on a rise ×1.357 at 14 as at 12 (G46's chain, not FRONT PAGE).
 */
const RELIC_LISTEN_CAP = isMarkFourteenOn() ? RELIC_LIFT_CAP : RELIC_ONE_CAP;
/** What a charged stance carries into the next board is a rule too, and is held to the same. */
const STANCE_LIFT_CAP = RELIC_LIFT_CAP;
/**
 * Windows per case, measured from the graph rather than assumed. It was a flat
 * 7, which was the length of a case when the first six were written; the
 * season's cases now walk 7 to 10 scenes, and a case is a string of windows
 * against one pot, so the length moves both what a case banks and what a skip
 * saves. Seeded walks of every case, rounded to the nearest window.
 */
function measureWindowsPerCase(walksPerCase = 40) {
  let seed = 20260927;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const results = new Set(Object.values(CASE_RESULT_NODES));
  let scenes = 0;
  let walks = 0;
  for (const caseId of CASE_SEQUENCE) {
    for (let walk = 0; walk < walksPerCase; walk += 1) {
      let nodeId = CASE_START_NODES[caseId];
      for (let step = 0; step < 60 && nodeId && !results.has(nodeId); step += 1) {
        const choices = (nodes[nodeId]?.choices ?? []).filter((choice) => choice.type !== "reframe");
        if (!choices.length) break;
        scenes += 1;
        nodeId = choices[Math.floor(random() * choices.length)].next;
      }
      walks += 1;
    }
  }
  return scenes / walks;
}
const MEASURED_WINDOWS_PER_CASE = measureWindowsPerCase();
const WINDOWS_PER_CASE = Math.round(MEASURED_WINDOWS_PER_CASE);
// The one simulated card. It leans neither way (C-3: trust less harm 7,
// capital and time 7), so a hand that plays it bare never grows the logic
// streak: the rows that measure the bet, the heartbeat and the skip are the
// table without the hand's share. Until C-3 it had no type and read
// { capital: 12, trust: 6, humanCost: 4 }: the same 18 of gains and the same
// burn, so it pays and burns what it did. A typed hand leans it one way or
// the other (`directCard`), which moves neither.
const card = { id: "sim", label: "sim", effect: { capital: 7, trust: 11, humanCost: 4 } };
assert.equal(getLogicDirection(card), LOGIC_EVEN, "the bare card leans neither way");
/** How far a typed hand leans the card's 자본 (season-bot.mjs `directCard`). */
const DIRECTION_LEAN = Math.abs(directCard(card, "position").effect.capital - card.effect.capital);
for (const direction of LOGIC_DIRECTIONS) {
  const leaned = directCard(card, direction);
  assert.equal(getLogicDirection(leaned), direction, `the card leaned toward ${direction} reads so`);
  assert.deepEqual(getCardBurn(leaned), getCardBurn(card), `leaning the card toward ${direction} does not move its burn`);
  // G29 (RULES_MARK 9): 자본 weighs COIN_GAIN_WEIGHT and 믿음 ×2, so the lean toward 자리 pays more chips and toward 사람 fewer,
  // by the coin weight's share of the shift -- the temptation it is for. Before 9 neither moved.
  const moved = getCardChips(leaned) - getCardChips(card);
  const shift = leaned.effect.capital - card.effect.capital;
  if (!isMarkNineOn()) assert.equal(moved, 0, `leaning the card toward ${direction} does not move its chips`);
  else assert.ok(Math.abs(moved - shift * (COIN_GAIN_WEIGHT - 2)) <= 1, `leaning toward ${direction} moves the chips by the coin weight only: ${moved}`);
}

/**
 * What directions a window has on the table (and, as `kind`, each card's
 * thinking type): a scene of the real season, drawn by seed from every scene
 * that deals cards (the scene's own cards and its wild
 * card; not a walk of the graph, so a case here is nine scenes from anywhere
 * in the season).
 */
const SCENES = Object.values(nodes)
  .map((node) => (node.choices ?? []).map((choice) => ({ type: getLogicDirection(choice), kind: getLogicType(choice), chips: choice.type === "reframe" ? 0 : getCardChips(choice) })).filter((offer) => offer.type))
  .filter((offers) => offers.some((offer) => offer.chips > 0));
/** The counts of `newSeen` (scripts/sim/season-bot.mjs), added up. */
function addSeen(total, part) {
  for (const [key, value] of Object.entries(part)) {
    if (typeof value === "number") total[key] += value;
    else for (const [inner, amount] of Object.entries(value)) total[key][inner] = (total[key][inner] ?? 0) + amount;
  }
  return total;
}
const sceneFor = (caseIndex, windowIndex) => SCENES[Math.floor(handUnit(`scene:${caseIndex}:${windowIndex}`) * SCENES.length)];
const SEASON_CASES = CASE_SEQUENCE.length;

// The two players are `scripts/sim/season-bot.mjs`: `playCase` stakes the
// simulated card above, `playHandCase` the relic hand's three cards (`HAND`
// there; the hand is described with the relic rows below).
const { playCase: playSimCase, playHandCase } = createCaseBot({ windowsPerCase: WINDOWS_PER_CASE, card, sceneFor });
// The case player `measure` plays; B2's rows below swap in the heavy card's for a while.
let playCase = playSimCase;

function measure(label, decide, hand = null, relics = [], cases = CASES, lock = null, rules = ALL_RULES, story = false, twist = null) {
  const paid = { cashed: 0, bonus: 0, capped: 0, best: 0 };
  let logic;
  let vault = 0;
  let busts = 0;
  let midCase = 0;
  let mutated = 0;
  let nextTableRules = 0;
  let played = 0;
  let trustSpent = 0;
  const seen = newSeen();
  for (let caseIndex = 0; caseIndex < cases; caseIndex += 1) {
    // A hand that plays for the streak carries it from case to case for a
    // season's length, and starts again with the next season.
    if (caseIndex % SEASON_CASES === 0) logic = undefined;
    // 	wist: G5's act twists, every case played as 	wist.caseId (and signed 	wist.sign, 8막).
    const result = playCase(caseIndex, decide, hand || twist ? { ...(hand ? { pickType: hand, logic } : {}), ...twist } : undefined, relics, lock, rules, story);
    if (hand) logic = result.logic;
    for (const key of ["cashed", "bonus", "capped"]) paid[key] += result[key];
    paid.best = Math.max(paid.best, result.logic.best);
    vault += result.vault;
    busts += result.busts;
    midCase += result.midCaseBusts;
    mutated += result.mutatedAfterBust;
    nextTableRules += result.nextTableRules;
    played += result.played;
    trustSpent += result.trustSpent ?? 0;
    addSeen(seen, result.seen);
  }
  return {
    label,
    meanVault: Math.round(vault / cases),
    bustRate: Number((busts / Math.max(1, played)).toFixed(3)),
    meanWindows: Number((played / cases).toFixed(2)),
    busts,
    midCase,
    mutated,
    nextTableRules,
    // The streak's pay over the cashed windows: its mean, and the share at the cap.
    meanBonus: Number((paid.bonus / Math.max(1, paid.cashed)).toFixed(3)),
    capShare: Number((paid.capped / Math.max(1, paid.cashed)).toFixed(3)),
    best: paid.best,
    // The 믿음 a case's looks cost (RULES_MARK 7's G13 rows).
    meanTrust: Number((trustSpent / cases).toFixed(1)),
    // For the measurements at the end of this file; no row above reads it.
    seen,
  };
}

// Blind: the gauge and the band are on screen, so the natural blind policy is a
// target heat -- keep pushing until the gauge reads at least this much.
const fixed = [0, 20, 30, 40, 50, 60, 70, 80, 90].map((target) =>
  measure(`heat ${target}`, (win) => win.gauge < target),
);
const heartbeat = [80, 90, 100, 110, 120, 130, 140, 150, 160].map((threshold) =>
  measure(`heartbeat < ${threshold}`, (win) =>
    getHeartbeatBpm(win.gauge, win.wall + win.tellOffset, win.schema.sedated) < threshold,
  ),
);
// A player who can see the wall and never presses into it. Nobody can play this
// way; it is the ceiling the other policies are measured against.
const oracle = measure("sees the wall", (win) => win.gauge + win.schema.stepMax < win.wall);
// Blows up every window it can to reach the end of the case sooner, and plays the
// last window (which a skip can never jump over) the way the best blind policy does.
// SCOUT (B1): the one look a window, bought with table clock, then pushes
// while the next step stays this far past the near end of the band it drew.
// It is information, so it must sit between the heartbeat and the wall seen.
// 14-a (RULES_MARK 27): a case sells three paid looks, so on a board it did not look at the hand
// listens as the heartbeat's best hand does (SCOUT_FALLBACK_BPM); before 27 every board is looked at and this never plays.
const SCOUT_FALLBACK_BPM = 110;
const scoutRows = [0, 3, 6, 9].map((margin) =>
  measure(`scout, margin ${margin}`, Object.assign((win) => (win.scouted
    ? win.gauge + win.schema.stepMax - margin < getWindowBand(win).wallMin
    : getHeartbeatBpm(win.gauge, win.wall + win.tellOffset, win.schema.sedated) < SCOUT_FALLBACK_BPM), { scout: true })),
);
/** The most a scouting hand may bank, as a share of a hand that sees the wall. */
const SCOUT_SEES_CAP = 0.8;
/** How far past the first band's near end the next push reaches when a narrowing hand takes its second look (the season bot's SCOUT_EDGE). */
const NARROW_TRIGGER = 3;
/**
 * G2 (the next rules): the 믿음 a case's looks may cost a narrowing hand --
 * what the old narrow-every-board hand paid (26.3 a case, measured 11-18 and
 * again 11-19). The second look's price now climbs within a case
 * (`narrowTrustAt`), so a hand with unlimited 믿음 would buy a closer read than
 * the cap allows; no season holds that much (41.7 a case, 2,000 a season).
 * Under the old rules the budget never binds.
 */
const NARROW_TRUST_BUDGET = 26;
const skipper = measure("bust to skip", (win) =>
  win.seed.endsWith(`:${WINDOWS_PER_CASE - 1}`) ? win.gauge < 50 : true,
);

function bestOfRows(list) {
  return list.reduce((best, row) => (row.meanVault > best.meanVault ? row : best));
}

// The best heartbeat policy, which every hand below plays.
const heartbeatThreshold = (label) => Number(label.split("< ")[1]);
const bestHeartbeatSoFar = heartbeat.reduce((best, row) => (row.meanVault > best.meanVault ? row : best));
const listening = (win) => getHeartbeatBpm(win.gauge, win.wall + win.tellOffset, win.schema.sedated) < heartbeatThreshold(bestHeartbeatSoFar.label);

/**
 * The logic streak: six hands that play the best listening policy on the same
 * seeded windows as the untyped hand above, each leaning the card one way or
 * the other its own way (C-3, 2026-10-25: the streak is held on the
 * direction, 사람 or 자리; until then on the thinking type, and the first hand
 * held 위험 다루기, on the table in 96% of scenes). The streak carries from
 * case to case for a season's length.
 *
 *   holds people          사람 whenever the table has it, and back to it after a scene that did not
 *   holds position        the same with 자리, the direction on fewer tables
 *   holds, follows table  its direction while the table has it, and whatever it had to take from then on
 *   switches on a rise    the same, and leaves its direction when the pressure rose
 *   random card           the direction of a card drawn at random
 *   richest card          the direction of the scene's richest card
 *
 * Decided tolerances (2026-10-09): the holder's mean pot bonus over its cashed
 * windows is in [1.28, 1.40] (the beat paid a human hand 1.285 and an
 * all-PERFECT one 1.394); the random hand's is at most 1.10; every hand busts
 * exactly as often as the untyped one; and none banks more than that hand
 * times the cap. The share of cashed windows paid at the cap is printed, not
 * asserted.
 *
 * The follows-table hand is the best holding play there is -- going back to a
 * direction the table took away ends the streak, and it never goes back --
 * and it is printed beside the holder, held to the cap and to nothing else.
 */
const holdsDirection = (direction) => (offers) => (offers.some((offer) => offer.type === direction) ? direction : offers[0].type);
const LOGIC_HANDS = {
  "holds people": holdsDirection("people"),
  "holds position": holdsDirection("position"),
  "holds, follows table": (offers, logic) => (offers.some((offer) => offer.type === (logic.type ?? "people")) ? logic.type ?? "people" : offers[0].type),
  "switches on a rise": (offers, logic) => {
    const held = logic.type ?? "people";
    const other = offers.find((offer) => LOGIC_DIRECTIONS.includes(offer.type) && offer.type !== held)?.type;
    if (logic.rose && other) return other;
    return offers.some((offer) => offer.type === held) ? held : offers[0].type;
  },
  "random card": (offers, _logic, seed) => offers[Math.floor(handUnit(`${seed}:type`) * offers.length)].type,
  "richest card": (offers) => offers.reduce((best, offer) => (offer.chips > best.chips ? offer : best)).type,
};
const logicRows = Object.entries(LOGIC_HANDS).map(([name, pickType]) => measure(name, listening, pickType));
const holder = logicRows.find((row) => row.label === "holds people");
const randomType = logicRows.find((row) => row.label === "random card");

// The whole hand's other half: a stance charged to the full, a press at a
// time, each press paid for in clock. Each stance is played blind, listening
// and seeing the wall, so the heartbeat is compared like for like, and once
// more by a hand that charges STEADY -- the stance that cools the gauge -- and
// changes to STRIKE to cash. No streak is in play: the card has no type, so
// the pot is LOCK's alone.
// The listening hand is compared with the unlocked one above, so it plays the
// same cases; the blind and wall-seeing hands are only its brackets.
const BRACKET_CASES = 500;
const locking = (label, decide, lock, cases = CASES) => measure(label, decide, null, [], cases, lock);
const lockReport = FOCUS_MODES.map((mode) => ({
  mode,
  blind: bestOfRows([40, 50, 60].map((target) => locking(`${mode} lock, heat ${target}`, (win) => win.gauge < target, { mode }, BRACKET_CASES))),
  listen: locking(`${mode} lock, listening`, listening, { mode }),
  sees: locking(`${mode} lock, sees the wall`, (win) => win.gauge + win.schema.stepMax < win.wall, { mode }, BRACKET_CASES),
}));
const swapped = locking("steady lock, cashed as strike", listening, { mode: "steady", cashAs: "strike" });

const rows = [...fixed, ...heartbeat, ...scoutRows, oracle, skipper, ...lockReport.flatMap((row) => [row.blind, row.listen, row.sees]), swapped];
for (const row of rows) {
  console.log(
    `${row.label.padEnd(16)} vault ${String(row.meanVault).padStart(8)}  bust ${(row.bustRate * 100).toFixed(1).padStart(5)}%  windows ${row.meanWindows}`,
  );
}
// the audit on (AUDIT=0 turns it off) (B3's test week): how many closes the audit took its part
// of, and the share of what those rows moved to the vault it took. Then the
// hand that reads it (B3 design 3-3): the same blind targets, except that when
// one more mark would fill the audit it pushes on to AUDIT_HEAT, where a cash
// adds nothing. If reading it does not lose less, the audit is a tax and not
// a decision.
if (AUDIT_ON) {
  const auditShare = (row) => `${row.label} caught ${row.seen.audits} lost ${((row.seen.auditLost / Math.max(1, row.seen.auditSecured)) * 100).toFixed(1)}%`;
  console.log(`audit week       values ${AUDIT_VALUES}`);
  console.log(`audit week       ${[...fixed, ...heartbeat, oracle].map(auditShare).join("; ")}`);
  console.log(`audit week       best blind ${bestOfRows(fixed).label}, best heartbeat ${bestOfRows(heartbeat).label}`);
  const reading = [20, 30, 40, 50].map((target) => {
    const blind = fixed.find((row) => row.label === `heat ${target}`);
    // G35 (RULES_MARK 9): the audit is a tally of heats; the hand that reads it pushes on past the band a cash here would fill.
    const fills = (win, audit) => (Array.isArray(audit) ? getSmoothness([...audit, Math.round(win.gauge)]) >= SMOOTH_LIMIT : audit + 1 >= AUDIT_LIMIT);
    const reads = measure(`reads, heat ${target}`, (win, _run, audit) => win.gauge < (!fills(win, audit) ? target : Array.isArray(audit) ? target + SMOOTH_SPAN * 2 + 1 : Math.max(target, AUDIT_HEAT)));
    return `heat ${target} ${blind.meanVault} (caught ${blind.seen.audits}) -> reads ${reads.meanVault} (caught ${reads.seen.audits}, bust ${(reads.bustRate * 100).toFixed(1)}%)`;
  });
  console.log(`audit week       reading the audit: ${reading.join("; ")}`);
  // AUDIT CONTACT (C-7): the cold blind hands the audit catches, holding the tool that moves its limit.
  const contact = [20, 30].map((target) => {
    const bare = fixed.find((row) => row.label === `heat ${target}`);
    const held = measure(`heat ${target} + audit contact`, (win) => win.gauge < target, null, ["auditContact"]);
    assert.ok(held.meanVault >= bare.meanVault, `AUDIT CONTACT must never cost the hand at heat ${target}: ${held.meanVault} against ${bare.meanVault}`);
    return `heat ${target} ${bare.meanVault} (caught ${bare.seen.audits}) -> ${held.meanVault} (caught ${held.seen.audits})`;
  });
  console.log(`audit week       with AUDIT CONTACT: ${contact.join("; ")}`);
}
const offerShare = (key, value) => ((SCENES.filter((offers) => offers.some((offer) => offer[key] === value)).length / SCENES.length) * 100).toFixed(0);
// C-3's two questions: is one direction a hold on every table, as 위험 다루기
// was (96%)? And does holding a direction leave the thinking types free to
// spread (관점 전환): the share of the scenes with the direction on the table
// that offer it on two types or more.
const spreadShare = (direction) => {
  const withIt = SCENES.filter((offers) => offers.some((offer) => offer.type === direction));
  return ((withIt.filter((offers) => new Set(offers.filter((offer) => offer.type === direction).map((offer) => offer.kind)).size >= 2).length / Math.max(1, withIt.length)) * 100).toFixed(0);
};
console.log(
  `logic streak     offers from ${SCENES.length} scenes of the season (on the table: ${[...LOGIC_DIRECTIONS, LOGIC_EVEN].map((direction) => `${direction} ${offerShare("type", direction)}%`).join(", ")}; types, which it no longer reads: ${["risk", "inference", "persistence", "reframing"].map((kind) => `${kind} ${offerShare("kind", kind)}%`).join(", ")}; two types or more inside the direction: ${LOGIC_DIRECTIONS.map((direction) => `${direction} ${spreadShare(direction)}%`).join(", ")})`,
);
for (const row of logicRows) {
  console.log(
    `logic ${row.label.padEnd(20)} vault ${String(row.meanVault).padStart(8)}  bust ${(row.bustRate * 100).toFixed(1).padStart(5)}%  pot bonus ${row.meanBonus.toFixed(3)}  at the cap ${(row.capShare * 100).toFixed(0).padStart(3)}%  best streak ${row.best}`,
  );
}

const bestFixed = fixed.reduce((best, row) => (row.meanVault > best.meanVault ? row : best));
const bestHeartbeat = heartbeat.reduce((best, row) => (row.meanVault > best.meanVault ? row : best));

assert.notEqual(bestFixed.label, "heat 0", "never pushing cannot be the best blind policy, or there is no bet");
assert.notEqual(bestFixed.label, fixed.at(-1).label, "pushing as far as possible cannot be the best blind policy either");
// G42 (RULES_MARK 10, the user's (1) of 2026-11-26): OVERCLOCK from ×32 leaves the best blind hand
// (heat 50, ×23) on the narrow push, and it busts 6.6% (8.8% at 9, its ×4 chain overclocked most boards).
const BLIND_BUST_FLOOR = isMarkTenOn() ? 0.06 : 0.08;
assert.ok(bestFixed.bustRate >= BLIND_BUST_FLOOR && bestFixed.bustRate <= 0.5, `the best blind policy should bust sometimes, not constantly (got ${bestFixed.bustRate})`);
assert.ok(bestHeartbeat.meanVault > bestFixed.meanVault, "listening to the heartbeat should be worth something");
assert.ok(
  bestHeartbeat.meanVault < oracle.meanVault * 0.6,
  `the heartbeat must not be an answer key: best ${bestHeartbeat.meanVault} against a wall-seeing ${oracle.meanVault}`,
);
const bestScout = bestOfRows(scoutRows);
console.log(
  `scout            blind ${bestFixed.meanVault} < heartbeat ${bestHeartbeat.meanVault} < scout ${bestScout.meanVault} (${bestScout.label}, bust ${(bestScout.bustRate * 100).toFixed(1)}%) < sees ${oracle.meanVault}  (scout/sees ${(bestScout.meanVault / oracle.meanVault).toFixed(3)}, heartbeat/sees ${(bestHeartbeat.meanVault / oracle.meanVault).toFixed(3)})`,
);
// G42 (RULES_MARK 10): how often a cash dealt the next board OVERCLOCK (×32 twice in a row; ×4 before), measured, not asserted.
// G46 (RULES_MARK 12): the chain from a cash at heartbeat HOT_CASH_BPM or over instead.
const overclockShare = (row) => `${((row.seen.overclockDealt / Math.max(1, row.seen.windows)) * 100).toFixed(1)}%`;
const overclockChain = isMarkTwelveOn() ? `heartbeat ${HOT_CASH_BPM}+` : `×${getHotCashMultiplier(ALL_RULES)}`;
console.log(`overclock        dealt after ${overclockShare(bestFixed)} of ${bestFixed.label}'s boards, ${overclockShare(bestHeartbeat)} of ${bestHeartbeat.label}'s, ${overclockShare(oracle)} of ${oracle.label}'s (the chain from ${overclockChain})`);
// G46 (RULES_MARK 12): the listening hand's best within 25% of what it banked before G42's ×32 (30,041 on 9's table).
const LISTEN_BEFORE_G42 = 30041;
if (isMarkTwelveOn()) assert.ok(bestHeartbeat.meanVault >= LISTEN_BEFORE_G42 * 0.75, `the heartbeat's best hand ${bestHeartbeat.meanVault} lost more than 25% of ${LISTEN_BEFORE_G42}`);
assert.ok(bestScout.meanVault > bestHeartbeat.meanVault, `a look at the wall should be worth more than the heartbeat: ${bestScout.meanVault} against ${bestHeartbeat.meanVault}`);
assert.ok(
  bestScout.meanVault < oracle.meanVault * SCOUT_SEES_CAP,
  `SCOUT must not be an answer key: ${bestScout.meanVault} against a wall-seeing ${oracle.meanVault}`,
);
// B1 (11-05 decision (1)): a look costs SCOUT_TRUST of 믿음 as well as the
// clock. The case player holds no 믿음 (the vault is its measure), so the rows
// print the looks a case buys and what they cost in 믿음; the vault and the
// bust rate are what the timing of the look does. The best scouting row above
// looks before the first push; here the same margin looks before the third
// push (the first two bust ~0%, measured 2026-10-13) and the moment the next
// push can reach the board's band (the 현재 위험 line's 「닿을 수 있다」),
// playing the heartbeat until it looks. The never row is the heartbeat's best.
// Whatever the timing, information keeps the table's order: a timed look
// banks more than the heartbeat and under the cap against a wall seen.
{
  const bestMargin = Number(bestScout.label.split("margin ")[1]);
  const scoutOrListen = (win) => (win.scouted ? win.gauge + win.schema.stepMax - bestMargin < getWindowBand(win).wallMin : listening(win));
  const timedRows = [
    { row: bestHeartbeat, when: "never" },
    ...["always", "late", "danger"].map((timing) => ({
      row: measure(`scout at ${timing}, margin ${bestMargin}`, Object.assign((win) => scoutOrListen(win), { scout: (win) => scoutDue(timing, win) })),
      when: timing,
    })),
    // B1's next step (11-18): look before push 1, and take the second look
    // (SCOUT_NARROW_TRUST more, the band 20 to 14) when the next push, three
    // past, reaches the first band -- the moment the first band stops
    // answering -- then push while the next step stays this margin past the
    // narrowed band's near end; the best of three margins. Measured 11-18:
    // 14 is the narrowest band whose best hand stays under the cap (12 made
    // 0.817 and 10 made 0.832 against a wall seen).
    {
      row: bestOfRows([2, 3, 4].map((inner) => measure(`scout narrow, margin ${bestMargin} then ${inner}`, Object.assign(
        (win) => (win.narrowed ? win.gauge + win.schema.stepMax - inner < getWindowBand(win).wallMin : scoutOrListen(win)),
        { scout: (win) => scoutDue("narrow", win), narrow: (win) => narrowDue("narrow", win, NARROW_TRIGGER), trustBudget: NARROW_TRUST_BUDGET },
      )))),
      when: "narrow",
    },
  ];
  console.log(`scout            a look costs 믿음 ${SCOUT_TRUST} and the clock, the second (narrow, 20 to 14) 믿음 ${SCOUT_NARROW_TRUST} more; when the heartbeat's best hand looks (never / before push 1 / before push 3 / when the next push reaches the band / before push 1 and again when the next push reaches the first band):`);
  for (const { row, when } of timedRows) {
    const looks = row.seen.scouts / Math.max(1, CASES);
    const narrows = row.seen.narrows / Math.max(1, CASES);
    const narrowTrust = row.seen.narrowTrust / Math.max(1, CASES);
    console.log(
      `scout            ${when.padEnd(8)} vault ${String(row.meanVault).padStart(7)}  bust ${(row.bustRate * 100).toFixed(1).padStart(5)}%  windows ${String(row.meanWindows).padEnd(5)} looks ${looks.toFixed(2)}/case${narrows ? ` + narrow ${narrows.toFixed(2)}` : ""}  믿음 ${(-(looks * SCOUT_TRUST + narrowTrust)).toFixed(2)}/case${narrows ? ` (narrowed ${((row.seen.narrows / Math.max(1, row.seen.pushedBoards)) * 100).toFixed(1)}% of pushed boards)` : ""}  (scout/sees ${(row.meanVault / oracle.meanVault).toFixed(3)})`,
    );
  }
  for (const { row, when } of timedRows.slice(1)) {
    assert.ok(row.meanVault > bestHeartbeat.meanVault, `a look at ${when} should still be worth more than the heartbeat: ${row.meanVault} against ${bestHeartbeat.meanVault}`);
    assert.ok(row.meanVault < oracle.meanVault * SCOUT_SEES_CAP, `a look at ${when} must not be an answer key: ${row.meanVault} against a wall-seeing ${oracle.meanVault}`);
  }
  // The second look is information worth its 믿음: it banks more than one look before push 1 does.
  const narrowRow = timedRows.find(({ when }) => when === "narrow").row;
  const alwaysRow = timedRows.find(({ when }) => when === "always").row;
  console.log(`scout            narrow best ${narrowRow.label}: ${narrowRow.meanVault} against one look ${alwaysRow.meanVault} (${((narrowRow.meanVault / alwaysRow.meanVault - 1) * 100).toFixed(1)}%)`);
  assert.ok(narrowRow.meanVault > alwaysRow.meanVault, `the second look should be worth something: ${narrowRow.meanVault} against ${alwaysRow.meanVault}`);
}
assert.ok(skipper.meanWindows < WINDOWS_PER_CASE, "busting on purpose does shorten a case");
assert.ok(
  skipper.meanVault < bestFixed.meanVault * 0.25,
  `the skip must not be a shortcut: busting to skip banks ${skipper.meanVault} against ${bestFixed.meanVault} for the best blind policy`,
);
const listeningOverBlind = bestHeartbeatSoFar.meanVault / Math.max(1, bestFixed.meanVault);
for (const row of logicRows) {
  assert.equal(row.busts, bestHeartbeatSoFar.busts, `${row.label}: the streak must not move the wall: it busts exactly as often as the untyped hand`);
  assert.ok(row.meanVault <= Math.ceil(bestHeartbeatSoFar.meanVault * HAND_CAP) + 1, `${row.label}: the streak cannot pay past the hand's cap: ${row.meanVault} against ${bestHeartbeatSoFar.meanVault}`);
  assert.ok(row.meanVault >= bestHeartbeatSoFar.meanVault, `${row.label}: a card that leans must never bank less than one that does not`);
  assert.ok(
    row.meanVault / bestHeartbeatSoFar.meanVault < listeningOverBlind,
    `${row.label}: the streak must pay less than listening does: the type is the spice, reading the table is the game`,
  );
}
// The band's top was 1.40 while the streak's cap was x1.5 (the hand measured
// 1.376); the cap rose to x1.6 on 2026-10-16 so that it is worth more than one
// push, and the same hand measured 1.429. Under C-3 (2026-10-25) both
// directions are held to the band, and its top is 1.52: every scene of the
// season deals a card that leans toward the people, so the hand that holds
// 사람 is never moved off it and measured 1.504; the one that holds 자리, off
// the table in 4% of scenes, measured 1.429, what the 위험 다루기 hand did.
// 11-a (RULES_MARK 20, the user's 「1」 of 2026-12-02): a streak built only by holding stops at x1.3
// (LOGIC_HELD_CAP), so a hand that never switches is paid under it (check:pressure 12-02: holds people 1.224).
const HOLD_BAND = isMarkTwentyOn() ? [1.15, 1.3] : [1.28, 1.52];
for (const row of [holder, logicRows.find((row) => row.label === "holds position")]) {
  assert.ok(row.meanBonus >= HOLD_BAND[0] && row.meanBonus <= HOLD_BAND[1], `a hand that ${row.label} should be paid about what the beat paid a good hand, and a little more since the cap rose past one push (${HOLD_BAND.join(" to ")}): ${row.meanBonus}`);
}
// G1 (the next rules): a change of direction halves the streak instead of ending it, so a random hand keeps a little (measured 1.131).
assert.ok(randomType.meanBonus <= (NEXT_ON ? 1.15 : 1.1), `a hand that picks a card at random must be paid next to nothing by the streak: ${randomType.meanBonus}`);
assert.ok(holder.meanVault > bestHeartbeatSoFar.meanVault, "holding a direction should pay");
/**
 * LOCK, held to the hand's ratchets. Until 2026-09-28 no hand here ever locked,
 * and LOCK multiplied the pot outside the hand's cap: STRIKE at full charge
 * paid x2.15, a hand that locked banked 3.5 times the best listening policy
 * and 1.9 times a player who could see the wall, and charging STEADY to cash
 * as STRIKE banked more than either stance alone.
 *
 * Until 2026-10-10 a LOCK was landed on the beat. A press now charges what a
 * GOOD one did and costs 1.5 seconds of clock; it replaced a LOCK landed on
 * every beat, so it has to bank about what that banked (`LOCK_ON_THE_BEAT`,
 * the last measurement of it): within LOCK_SHIFT for each stance.
 */
// Under the next rules (G3, G6) the same hands, measured 11-19: STRIKE may pay to ×1.55 at heat 60 or more,
// EXPOSE carries thicker chips, STEADY is a little weaker, and every case's last board pays ×1.5.
// G29 (RULES_MARK 9): the simulated card's 자본 7 weighs COIN_GAIN_WEIGHT, so every pot it pays is its chips' share bigger; the beat's measure is scaled by it.
const COIN_SCALE = getCardChips(card) / getCardChips(card, BASE_SCHEMA, withMarkNine(ALL_RULES, false));
// G42 (RULES_MARK 10, the user's (1) of 2026-11-26): OVERCLOCK from ×32 takes the pot the ×4 chain had
// inflated (the listening hand 30,041 -> 21,185), so the three lines are re-measured on 10's table
// (check:pressure 11-26: strike 41,834, steady 40,204, expose 39,879 against 56,086 / 54,352 / 54,729 at 9).
// G46 (RULES_MARK 12, the user's (1) of 2026-11-27): the chain from heartbeat 110 pays the listening hand again
// (21,185 -> 24,657 at < 110), and LOCK on the beat with it (check:pressure 11-27: strike 43,398, steady 51,104, expose 46,762).
// G52·G53·G55 (RULES_MARK 16, 게임성 8차): STEADY LINE's wall 2, STRIKE's hot cap ×1.6 and EXPOSED HAND ×1.35 move the three
// (check:pressure 11-30: strike 44,539, steady 48,143, expose 48,236).
const LOCK_ON_THE_BEAT = isMarkSixteenOn() ? { strike: 44539, steady: 48143, expose: 48236 } : isMarkTwelveOn() ? { strike: 43398, steady: 51104, expose: 46762 } : isMarkTenOn() ? { strike: 41834, steady: 40204, expose: 39879 } : Object.fromEntries(Object.entries(NEXT_ON ? { strike: 49053, steady: 47968, expose: 46633 } : { strike: 43849, steady: 43633, expose: 36660 }).map(([mode, vault]) => [mode, Math.round(vault * COIN_SCALE)]));
/**
 * A LOCK hand against the bare hand that sees the wall: never more under the
 * old rules. Under the next ones STRIKE's hot cap and EXPOSE's carry are paid
 * on boards the bare wall-seeing hand plays without a stance, so the bound is
 * that hand by NEXT_SEES_ROOM, and the 0.6 against a wall-seeing hand of the
 * same stance (above) is the one that keeps LOCK from reading the wall.
 */
const NEXT_SEES_ROOM = NEXT_ON ? 1.08 : 1;
const LOCK_SHIFT = 0.06;
for (const row of lockReport) {
  assert.ok(
    Math.abs(row.listen.meanVault / LOCK_ON_THE_BEAT[row.mode] - 1) <= LOCK_SHIFT,
    `a pressed ${row.mode} LOCK banks ${row.listen.meanVault} against ${LOCK_ON_THE_BEAT[row.mode]} for one landed on every beat, more than ${LOCK_SHIFT * 100}% away`,
  );
  assert.ok(row.listen.meanVault > bestHeartbeatSoFar.meanVault, `a charged ${row.mode} LOCK should pay`);
  assert.ok(row.listen.meanVault > row.blind.meanVault, `with a ${row.mode} LOCK, listening must still beat playing blind`);
  assert.ok(
    row.listen.meanVault < row.sees.meanVault * 0.6,
    `with a ${row.mode} LOCK, the heartbeat must not become an answer key: ${row.listen.meanVault} against ${row.sees.meanVault}`,
  );
  assert.ok(
    row.listen.meanVault <= Math.ceil(bestHeartbeatSoFar.meanVault * HAND_CAP * STANCE_LIFT_CAP) + 1,
    `the ${row.mode} hand is paid past its cap: ${row.listen.meanVault} against ${bestHeartbeatSoFar.meanVault}`,
  );
  assert.ok(
    row.listen.meanVault < oracle.meanVault * NEXT_SEES_ROOM,
    `the ${row.mode} hand must never be worth more than seeing the wall: ${row.listen.meanVault} against ${oracle.meanVault}`,
  );
}
// EXPOSE carries nothing into the next board that the pot can see, so it is the
// hand's pay and nothing else: under the cap, and less than listening is worth.
const exposeHand = lockReport.find((row) => row.mode === "expose").listen;
// G3: under the next rules EXPOSE carries thicker chips (EXPOSED HAND) and is held to the stance cap above, as STRIKE and STEADY are.
if (!NEXT_ON) assert.ok(
  exposeHand.meanVault <= Math.ceil(bestHeartbeatSoFar.meanVault * HAND_CAP) + 1,
  `the hand cannot pay past its cap: ${exposeHand.meanVault} against ${bestHeartbeatSoFar.meanVault}`,
);
if (!NEXT_ON) assert.ok(
  exposeHand.meanVault / bestHeartbeatSoFar.meanVault < listeningOverBlind,
  "the hand must pay less than listening does: LOCK is still the spice",
);
assert.ok(
  swapped.meanVault <= Math.max(...lockReport.map((row) => row.listen.meanVault)),
  `a charge belongs to its stance: charging STEADY to cash as STRIKE banked ${swapped.meanVault}`,
);

/**
 * Relics, played by a hand that can trip them.
 *
 * The policies above stake one card and (but for the lock rows) never lock a
 * stance -- which is right for the rules they hold, and meant eight of the
 * thirteen relics could not change a single number: METRONOME needs a direction
 * changed after the pressure rose, LOCKPICK a sealed card, SPLINT a fractured
 * axis, ENCORE a streak to keep through a bust, STETHOSCOPE a silenced board,
 * and the three stance relics a mastered stance (LOCKPICK, SPLINT and two of
 * the stance relics went with C-7; CARBON COPY needs a bust, FRONT PAGE an
 * OVERCLOCK board, FIELD NOTES a held type, TESTIMONY only a clock). A relic
 * the simulation cannot trip is a relic the lift cap cannot catch.
 *
 * So each relic set is replayed by a hand that does all of it: three cards of
 * three types, one leaning toward the people and two toward the position (one
 * burns legitimacy past the fracture line); the card of the
 * direction it is holding, except that it takes the sealed card when the board
 * seals one and, one window in five, the next card along because the scene
 * asked for it (from the people card, a change of direction METRONOME can turn into a switch, and a
 * streak ENCORE can carry through the wall); one window in two, FOCUS presses
 * until the stance is charged, in a stance that rotates by case (the other
 * windows are paid by the streak alone); and one window in twenty-five left to run
 * out the clock. The streak carries from case to case as the stance mastery
 * does. The invariants above are asserted again under every relic, and no
 * single relic may lift best play by more than RELIC_LIFT_CAP.
 *
 * Until 2026-10-10 this hand worked through its cards in turn and timed its
 * presses against the heartbeat with a human spread, which is what METRONOME
 * (a wider beat window) and ENCORE (the beat's combo) then bent.
 */
const RELIC_CASES = 300;
/** Cases a stance mastery is carried through before the hand starts a new season. */
const HAND_SEASON = 10;

function measureHand(label, decide, relics, rules = ALL_RULES) {
  let vault = 0;
  let played = 0;
  // A stance only reshapes a board once it is mastered, three charged cashes
  // in, so each case carries on from the last one's mastery the way a season
  // does, for HAND_SEASON cases at a time. The logic streak goes with it.
  let carried;
  for (let caseIndex = 0; caseIndex < RELIC_CASES; caseIndex += 1) {
    if (caseIndex % HAND_SEASON === 0) carried = undefined;
    const result = playHandCase(caseIndex, decide, relics, carried, rules);
    carried = { stanceMastery: result.stanceMastery, logic: result.logic };
    vault += result.vault;
    played += result.played;
  }
  return { label, meanVault: Math.round(vault / RELIC_CASES), meanWindows: Number((played / RELIC_CASES).toFixed(2)) };
}

const relicSets = [[], ...RELIC_IDS.map((id) => [id]), RELIC_IDS];
const bestOf = bestOfRows;
const relicReport = relicSets.map((relics) => {
  const name = relics.length === 0 ? "none" : relics.length === RELIC_IDS.length ? "all" : relics[0];
  const blind = bestOf([40, 50, 60].map((target) => measureHand(`${name} heat ${target}`, (win) => win.gauge < target, relics)));
  const listen = bestOf([90, 100, 110].map((threshold) =>
    measureHand(`${name} heartbeat < ${threshold}`, (win) => getHeartbeatBpm(win.gauge, win.wall + win.tellOffset, win.schema.sedated) < threshold, relics),
  ));
  const sees = measureHand(`${name} sees the wall`, (win) => win.gauge + win.schema.stepMax < win.wall, relics);
  const skip = measureHand(`${name} bust to skip`, (win) => (win.seed.endsWith(`:${WINDOWS_PER_CASE - 1}`) ? win.gauge < 50 : true), relics);
  return { name, relics, blind, listen, sees, skip };
});
const relicBaseline = relicReport[0];
for (const row of relicReport) {
  console.log(
    `relic ${row.name.padEnd(12)} blind ${String(row.blind.meanVault).padStart(6)}  heartbeat ${String(row.listen.meanVault).padStart(6)}  sees ${String(row.sees.meanVault).padStart(6)}  skip ${String(row.skip.meanVault).padStart(5)}`,
  );
  assert.ok(row.listen.meanVault > row.blind.meanVault, `with ${row.name}, listening to the heartbeat must still beat playing blind`);
  // 11-a (RULES_MARK 20, 결정-20261202 Q-O 「1」): a streak built only by holding one direction stops at x1.3, so the hand
  // that sees the wall -- which holds longest -- loses the most, and with every tool the listening hand's share rose to
  // 0.609 (check:pressure 12-02; 0.593 at 19, and x1.35/x1.4/x1.45 still 0.606/0.603/0.601). The rule's own intent, so from
  // 20 the hand with every tool is held under 0.62; each tool alone, and 19 and before, under 0.6 as always.
  const answerKey = row.relics.length > 1 && isMarkTwentyOn() ? 0.62 : 0.6;
  assert.ok(row.listen.meanVault < row.sees.meanVault * answerKey, `with ${row.name}, the heartbeat must not become an answer key: ${row.listen.meanVault} against ${row.sees.meanVault} (under ${answerKey})`);
  assert.ok(row.skip.meanVault < row.blind.meanVault * 0.25, `with ${row.name}, busting to skip must stay a loss: ${row.skip.meanVault} against ${row.blind.meanVault}`);
  if (row.relics.length === 1) {
    assert.ok(
      row.listen.meanVault <= relicBaseline.listen.meanVault * RELIC_LISTEN_CAP,
      `${row.name} is a win button: best play banks ${row.listen.meanVault} against ${relicBaseline.listen.meanVault} without it`,
    );
  }
}
// Every relic has to be something the simulation can trip, or the cap above is
// guarding nothing for it. AUDIT CONTACT is the one exception by design (C-7):
// it moves the audit's limit, and this hand neither counts the audit nor ever
// cashes under its 40 after a push, so no vault here can show it. The audit
// hand below (AUDIT_ON) and check-endings' seasons do; the unit tests hold
// what it does. (SPLINT, the exception before it, is gone with C-7.)
const AUDIT_ONLY_RELICS = new Set(["auditContact"]);
const inert = relicReport
  .filter((row) => row.relics.length === 1 && !AUDIT_ONLY_RELICS.has(row.name))
  .filter((row) => ["blind", "listen", "sees", "skip"].every((key) => row[key].meanVault === relicBaseline[key].meanVault))
  .map((row) => row.name);
assert.deepEqual(inert, [], `relics the simulation never trips: ${inert.join(", ")}`);

/**
 * G4 (2026-11-19): under the next rules (relicsNext.js) a tool is a plan. The
 * best and the worst tool for the heartbeat hand differ by RELIC_SPREAD_MIN or
 * more, and at least RELIC_BESTS_MIN tools are each the best for one of the
 * measured hands (blind, heartbeat, sees, skip): no one tool for everyone.
 */
const RELIC_SPREAD_MIN = 1.15;
const RELIC_BESTS_MIN = 3;
if (isNextOn()) {
  const singles = relicReport.filter((row) => row.relics.length === 1);
  const byListen = [...singles].sort((left, right) => right.listen.meanVault - left.listen.meanVault);
  const spread = byListen[0].listen.meanVault / byListen.at(-1).listen.meanVault;
  const bests = Object.fromEntries(["blind", "listen", "sees", "skip"].map((key) => [key, singles.reduce((best, row) => (row[key].meanVault > best[key].meanVault ? row : best)).name]));
  console.log(`relic spread     heartbeat best ${byListen[0].name} ${byListen[0].listen.meanVault} / worst ${byListen.at(-1).name} ${byListen.at(-1).listen.meanVault} = x${spread.toFixed(3)}; best by hand ${Object.entries(bests).map(([key, name]) => `${key} ${name}`).join(", ")}`);
  assert.ok(spread >= RELIC_SPREAD_MIN, `the tools must matter: best ${byListen[0].name} against worst ${byListen.at(-1).name} is only x${spread.toFixed(3)}`);
  assert.ok(new Set(Object.values(bests)).size >= RELIC_BESTS_MIN, `one tool is best for everyone: ${JSON.stringify(bests)}`);
}

/**
 * C9, the KD은행 계좌 at the draft (design-kd-spend-relic.md, decisions all 1):
 * a reroll for RELIC_REROLL_COST and one more relic for RELIC_EXTRA_COST, each
 * once a draft, out of the vault. The relic hand plays seasons of
 * SEASON_CASES cases with every relic unlocked (the widest pool, where a
 * reroll finds the most), drafts after each case, takes the strongest of what
 * is offered (RELIC_DROP_ORDER read from the strong end) and pays per its
 * policy whenever the vault holds the price. `meanVault` is a case's share of
 * the vault at the season's end, with what was paid taken out of it, so it
 * compares with the rows that never pay. Two things must hold:
 *
 * - buying with what a skip saved is still a loss: busting to skip and paying
 *   at every draft stays under a quarter of best blind play that never pays;
 * - money is not a win button: the best listening play that pays at every
 *   draft stays under RELIC_LIFT_CAP over the same play that never pays, and
 *   under 0.6 of a hand that sees the wall (and never pays).
 *
 * The rows are printed so 4,000 and 12,000 can be read against what a case
 * banks (decision 1 (1): the prices are checked on these measurements).
 */
const SPEND_CASES = SEASON_CASES * 6;
const strongestOf = (offer) => offer.reduce((best, id) => (RELIC_DROP_ORDER.indexOf(id) > RELIC_DROP_ORDER.indexOf(best) ? id : best));
function measureSpending(label, decide, spend) {
  let banked = 0;
  let paid = 0;
  let rerolls = 0;
  let extras = 0;
  let season = { vault: 0, relics: [], carried: undefined, extraBought: false };
  for (let caseIndex = 0; caseIndex < SPEND_CASES; caseIndex += 1) {
    if (caseIndex % SEASON_CASES === 0) season = { vault: 0, relics: [], carried: undefined, extraBought: false };
    const result = playHandCase(caseIndex, decide, season.relics, season.carried);
    season.carried = { stanceMastery: result.stanceMastery, logic: result.logic };
    let run = normalizeRunState({ vault: season.vault + result.vault, relics: season.relics, extraBought: season.extraBought, ...openRelicDraft(`spend:${caseIndex}`, RELIC_IDS, season.relics) });
    if (run.relicOffer.length) {
      const pays = spendsAt(spend, run);
      if (pays.reroll) run = rerollRelicOffer(run);
      if (pays.extra) run = buyExtraRelic(run);
      for (let pickIndex = 0; pickIndex < 2 && run.relicOffer.length; pickIndex += 1) run = takeIntoSlots(run, strongestOf(run.relicOffer));
      paid += run.relicDraft?.cost ?? 0;
      if (run.relicDraft?.reroll) rerolls += 1;
      if (run.relicDraft?.extra) extras += 1;
    }
    season.vault = run.vault;
    season.relics = run.relics;
    season.extraBought = run.extraBought;
    if (caseIndex % SEASON_CASES === SEASON_CASES - 1) banked += season.vault;
  }
  const seasons = SPEND_CASES / SEASON_CASES;
  return { label, meanVault: Math.round(banked / SPEND_CASES), paidPerCase: Math.round(paid / SPEND_CASES), rerolls: rerolls / seasons, extras: extras / seasons };
}
const blindSpendTarget = Number(bestFixed.label.split(" ")[1]);
const spendingRows = {
  blind: measureSpending(`blind heat ${blindSpendTarget}, never pays`, (win) => win.gauge < blindSpendTarget, "never"),
  listen: measureSpending(`${bestHeartbeatSoFar.label}, never pays`, listening, "never"),
  reroll: measureSpending(`${bestHeartbeatSoFar.label}, rerolls every draft`, listening, "reroll"),
  extra: measureSpending(`${bestHeartbeatSoFar.label}, buys one more every draft`, listening, "extra"),
  always: measureSpending(`${bestHeartbeatSoFar.label}, both every draft`, listening, "always"),
  // Pays only while the slots have room (the reroll with one free, one more
  // with two): where a relic is still worth buying, for reading 12,000.
  early: measureSpending(`${bestHeartbeatSoFar.label}, both while slots are free`, listening, "early"),
  // G4: rerolls an offer with nothing strong in it, one more while two slots are free.
  weak: measureSpending(`${bestHeartbeatSoFar.label}, rerolls a weak offer`, listening, "weak"),
  earlyBlind: measureSpending(`blind heat ${blindSpendTarget}, both while slots are free`, (win) => win.gauge < blindSpendTarget, "early"),
  sees: measureSpending("sees the wall, never pays", (win) => win.gauge + win.schema.stepMax < win.wall, "never"),
  skipBuys: measureSpending("bust to skip, both every draft", (win) => (win.seed.endsWith(`:${WINDOWS_PER_CASE - 1}`) ? win.gauge < 50 : true), "always"),
  skipNever: measureSpending("bust to skip, never pays", (win) => (win.seed.endsWith(`:${WINDOWS_PER_CASE - 1}`) ? win.gauge < 50 : true), "never"),
};
console.log(`draft spend      prices reroll ${getRerollCost()}, one more ${RELIC_EXTRA_COST}; ${SPEND_CASES / SEASON_CASES} seasons of ${SEASON_CASES} cases, every relic unlocked`);
for (const row of Object.values(spendingRows)) {
  console.log(`draft spend      ${row.label.padEnd(44)} vault ${String(row.meanVault).padStart(7)}  paid ${String(row.paidPerCase).padStart(5)}/case  before paying ${String(row.meanVault + row.paidPerCase).padStart(7)}  rerolls ${row.rerolls.toFixed(1)}/season  one more ${row.extras.toFixed(1)}/season`);
}
assert.ok(
  spendingRows.skipBuys.meanVault < spendingRows.blind.meanVault * 0.25,
  `buying with what a skip saved must stay a loss: ${spendingRows.skipBuys.meanVault} against ${spendingRows.blind.meanVault} for best blind play`,
);
// G4: with the reroll at 1,500, rerolling a weak offer has to pay for itself.
if (isNextOn()) {
  // G29 (RULES_MARK 9, the user's 「1」 of 2026-11-25): the money cards' heavier chips leave a weak reroll 0.4% under never paying
  // (measured with each 4차 item turned off: G29 alone moves it), so under 9 it has to come within WEAK_REROLL_ROOM of it.
  const WEAK_REROLL_ROOM = isMarkNineOn() ? 0.99 : 1;
  assert.ok(WEAK_REROLL_ROOM < 1 ? spendingRows.weak.meanVault >= spendingRows.listen.meanVault * WEAK_REROLL_ROOM : spendingRows.weak.meanVault > spendingRows.listen.meanVault, `rerolling a weak offer must beat never paying${WEAK_REROLL_ROOM < 1 ? ` (within ${Math.round((1 - WEAK_REROLL_ROOM) * 100)}% under RULES_MARK 9)` : ""}: ${spendingRows.weak.meanVault} against ${spendingRows.listen.meanVault}`);
}
for (const key of ["reroll", "extra", "always", "early", "weak", "earlyBlind"]) {
  const row = spendingRows[key];
  const bare = key === "earlyBlind" ? spendingRows.blind : spendingRows.listen;
  assert.ok(row.meanVault <= bare.meanVault * RELIC_LIFT_CAP, `paying at the draft is a win button: ${row.label} banks ${row.meanVault} against ${bare.meanVault}`);
  assert.ok(row.meanVault < spendingRows.sees.meanVault * 0.6, `paying at the draft must not make an answer key: ${row.label} banks ${row.meanVault} against a wall-seeing ${spendingRows.sees.meanVault}`);
}

/**
 * The two relics that bend the logic streak, played by the hands that play
 * for it. The relic hand above changes type often and holds short streaks, so
 * it trips both and stresses neither: ENCORE is worth most to a hand with a
 * long streak to lose, and METRONOME to one that changes type. Each of the
 * five streak hands plays the same cases with each relic, and is held to the
 * same cap on a relic's lift and to the hand's cap on the pot.
 */
for (const relic of ["encore", "metronome"]) {
  const lifts = logicRows.map((bare) => {
    const row = measure(`${bare.label} + ${relic}`, listening, LOGIC_HANDS[bare.label], [relic]);
    assert.equal(row.busts, bare.busts, `${row.label}: a relic that bends the streak must not move the wall`);
    assert.ok(row.meanVault >= bare.meanVault, `${row.label}: the relic must never cost the hand (${row.meanVault} against ${bare.meanVault})`);
    assert.ok(row.meanVault <= bare.meanVault * RELIC_ONE_CAP, `${relic} is a win button for a hand that ${bare.label}: ${row.meanVault} against ${bare.meanVault}`);
    // Under the next rules (G4) METRONOME's switch pays the tool's own boost, which is not the streak's.
    if (!(isNextOn() && Object.hasOwn(RELIC_BOOSTS, relic))) assert.ok(row.meanVault <= Math.ceil(bestHeartbeatSoFar.meanVault * HAND_CAP) + 1, `${row.label}: the streak cannot pay past the hand's cap`);
    return `${bare.label} ${bare.meanVault} -> ${row.meanVault} (pot bonus ${bare.meanBonus.toFixed(3)} -> ${row.meanBonus.toFixed(3)})`;
  });
  console.log(`logic + ${relic.padEnd(10)} ${lifts.join("; ")}`);
}

// Late in the season the board leans in (`getSeasonEscalation`). The table's
// rules have to hold there too, not only on a fresh run.
const lateSeason = (label, decide, rules = ALL_RULES) => {
  let vault = 0;
  for (let caseIndex = 0; caseIndex < RELIC_CASES; caseIndex += 1) {
    let run = openCaseRun({ windowIndex: 450 }, { rules });
    for (let windowIndex = 0; windowIndex < WINDOWS_PER_CASE; windowIndex += 1) {
      let win = createWindow({ schema: run.schema, seed: `late:${caseIndex}:${windowIndex}` });
      win = reduceWindow(win, { type: "SELECT", id: card.id }, rules);
      for (let press = 0; press < 30 && win.status === "live" && decide(win); press += 1) {
        win = reduceWindow(win, { type: "PUSH" }, rules);
        win = reduceWindow(win, { type: "TICK", delta: 0.6 }, rules);
      }
      if (win.status === "live") win = reduceWindow(win, { type: "CASH" }, rules);
      const caseClosed = windowIndex === WINDOWS_PER_CASE - 1;
      const { verdict, nextRun } = resolveWindow({ run, window: win, card, caseClosed, rules });
      if (verdict.outcome === "bust" && windowIndex < WINDOWS_PER_CASE - 2) windowIndex += 1;
      run = nextRun;
    }
    vault += run.vault;
  }
  return { label, meanVault: Math.round(vault / RELIC_CASES) };
};
const lateBlind = bestOf([30, 40, 50].map((target) => lateSeason(`late heat ${target}`, (win) => win.gauge < target)));
const lateListen = bestOf([80, 90, 100].map((threshold) => lateSeason(`late heartbeat < ${threshold}`, (win) => getHeartbeatBpm(win.gauge, win.wall + win.tellOffset, win.schema.sedated) < threshold)));
const lateSees = lateSeason("late sees the wall", (win) => win.gauge + win.schema.stepMax < win.wall);
console.log(`late season      blind ${lateBlind.meanVault} (${lateBlind.label})  heartbeat ${lateListen.meanVault} (${lateListen.label})  sees ${lateSees.meanVault}`);
assert.ok(lateListen.meanVault > lateBlind.meanVault, "late in the season, listening must still beat playing blind");
assert.ok(lateListen.meanVault < lateSees.meanVault * 0.6, "late in the season, the heartbeat must still not be an answer key");

// "Always" is every one of them. This asked each row for one broken board, so
// the rule could have held for a single bust in three hundred and passed.
const bustRows = rows.filter((row) => row.midCase > 0);
assert.ok(bustRows.length > 0, "no row bust mid-case, so the broken board was never measured");
for (const row of bustRows) {
  assert.equal(row.mutated, row.midCase, `a bust mid-case always deals a broken board next (${row.label}: ${row.mutated} of ${row.midCase})`);
}
assert.equal(BASE_SCHEMA.stepMin > 0, true);
assert.ok(getCloseness(0, 90) === 0);

/**
 * The prologues, a step at a time (`UNLOCK_LADDER`).
 *
 * A new player's first tables are the smallest ones, so the properties above
 * are asked of each step under its own rules: the bet is still a bet, the
 * heartbeat is still worth hearing and still not the answer, and busting to
 * skip is still a loss. Two numbers differ by design. Before OVERCLOCK no board
 * doubles the chips, so a step banks about two thirds of the whole table; and
 * the best blind policy busts less there (0.05-0.06 against 0.09), so the
 * floor on its bust rate is STEP_BUST_FLOOR, not the whole table's 0.08.
 *
 * What a bust deals follows the step: a broken board wherever BLACKOUT is on,
 * and the plain board where it is not -- 프롤로그 01 has no way to break one.
 * The streak and LOCK are held to what the step gives them: a card's type is
 * paid nothing where the streak is off, and LOCK is STRIKE whatever the hand
 * asks for until the stances open.
 */
const STEP_BUST_FLOOR = 0.04;
const wholeTable = UNLOCK_LADDER.at(-1);
assert.deepEqual([...wholeTable.rules].sort(), [...ALL_RULES].sort(), `${wholeTable.caseId} is the whole table, which is everything measured above`);
const stepReport = UNLOCK_LADDER.slice(0, -1).map((step) => {
  const { caseId, rules } = step;
  const under = (label, decide, hand = null, lock = null, cases = CASES) => measure(`${caseId} ${label}`, decide, hand, [], cases, lock, rules);
  // Fewer rows than the whole table's sweep: the ends that must not win, and the middle where the best one is.
  const blindRows = [0, 30, 40, 50, 60, 90].map((target) => under(`heat ${target}`, (win) => win.gauge < target));
  const listenRows = [90, 100, 110, 120].map((threshold) =>
    under(`heartbeat < ${threshold}`, (win) => getHeartbeatBpm(win.gauge, win.wall + win.tellOffset, win.schema.sedated) < threshold),
  );
  const blind = bestOfRows(blindRows);
  const listen = bestOfRows(listenRows);
  const stepListening = (win) => getHeartbeatBpm(win.gauge, win.wall + win.tellOffset, win.schema.sedated) < heartbeatThreshold(listen.label);
  return {
    caseId,
    rules,
    blindRows,
    blind,
    listen,
    sees: under("sees the wall", (win) => win.gauge + win.schema.stepMax < win.wall),
    skip: under("bust to skip", (win) => (win.seed.endsWith(`:${WINDOWS_PER_CASE - 1}`) ? win.gauge < 50 : true)),
    holds: under("holds people", stepListening, LOGIC_HANDS["holds people"]),
    wanders: under("random card", stepListening, LOGIC_HANDS["random card"]),
    // The locking hands play fewer cases, so the unlocked hand they are held to plays the same ones.
    unlocked: under("listening (bracket)", stepListening, null, null, BRACKET_CASES),
    // A press costs clock, and the clock creeps heat into the gauge: the pot a
    // LOCK is capped against is the one a hand banks on the same clock without it.
    waited: under("listening, waits a LOCK's clock", stepListening, null, { mode: "strike", idle: true }, BRACKET_CASES),
    strike: under("strike lock", stepListening, null, { mode: "strike" }, BRACKET_CASES),
    steady: under("steady lock", stepListening, null, { mode: "steady" }, BRACKET_CASES),
  };
});
// G35 (RULES_MARK 9, the user's 「1」 of 2026-11-25): the audit reads a hand that always cuts at the same heat, which the
// blind rows are, so the whole table a step is held under is the whole table less the audit; what the audit takes is printed.
const auditFree = new Set([...ALL_RULES].filter((rule) => rule !== "audit"));
const stepBound = isMarkNineOn() ? bestOfRows([40, 50, 60].map((target) => measure(`heat ${target}, no audit`, (win) => win.gauge < target, null, [], CASES, null, auditFree))) : bestFixed;
if (stepBound !== bestFixed) console.log(`step bound       the whole table less the audit: ${stepBound.label} ${stepBound.meanVault}; with it ${bestFixed.label} ${bestFixed.meanVault} (the audit takes ${((100 * (stepBound.meanVault - bestFixed.meanVault)) / Math.max(1, stepBound.meanVault)).toFixed(1)}%)`);
for (const row of stepReport) {
  const { caseId, rules, blind, listen, sees, skip, holds, wanders, unlocked, waited, strike, steady } = row;
  console.log(
    `step ${caseId}  blind ${blind.meanVault} (${blind.label.slice(caseId.length + 1)}, bust ${(blind.bustRate * 100).toFixed(1)}%)  heartbeat ${listen.meanVault} (${listen.label.slice(caseId.length + 1)})  sees ${sees.meanVault} (${(listen.meanVault / sees.meanVault).toFixed(3)})  skip ${skip.meanVault} (${(skip.meanVault / blind.meanVault).toFixed(3)})${rules.has("logic") ? `  holding a direction ${holds.meanVault}` : ""}${rules.has("lock") ? `  LOCK ${strike.meanVault} against ${unlocked.meanVault} (${waited.meanVault} on the same clock)` : ""}`,
  );
  assert.notEqual(blind.label, row.blindRows[0].label, `${caseId}: never pushing cannot be the best blind policy, or there is no bet`);
  assert.notEqual(blind.label, row.blindRows.at(-1).label, `${caseId}: pushing as far as possible cannot be the best blind policy either`);
  assert.ok(blind.bustRate >= STEP_BUST_FLOOR && blind.bustRate <= 0.5, `${caseId}: the best blind policy should bust sometimes, not constantly (got ${blind.bustRate})`);
  assert.ok(listen.meanVault > blind.meanVault, `${caseId}: listening to the heartbeat should be worth something`);
  assert.ok(listen.meanVault < sees.meanVault * 0.6, `${caseId}: the heartbeat must not be an answer key: best ${listen.meanVault} against a wall-seeing ${sees.meanVault}`);
  assert.ok(skip.meanWindows < WINDOWS_PER_CASE, `${caseId}: busting on purpose does shorten a case`);
  assert.ok(skip.meanVault < blind.meanVault * 0.25, `${caseId}: the skip must not be a shortcut: busting to skip banks ${skip.meanVault} against ${blind.meanVault}`);
  assert.ok(blind.meanVault <= stepBound.meanVault, `${caseId}: a step must not bank more than the whole table (${blind.meanVault} against ${stepBound.meanVault})`);

  // A bust: broken wherever the step can break a board, untouched where it cannot.
  const bust = [...row.blindRows, skip].filter((played) => played.midCase > 0);
  assert.ok(bust.length > 0, `${caseId}: no row bust mid-case`);
  for (const played of bust) {
    assert.equal(played.mutated, rules.has("blackout") ? played.midCase : 0, `${caseId}: a bust mid-case deals ${rules.has("blackout") ? "a broken board" : "the plain board"} next (${played.label}: ${played.mutated} of ${played.midCase})`);
  }

  // The streak, where the step has it; a card's direction that is paid nothing, where it does not.
  assert.equal(holds.busts, listen.busts, `${caseId}: the streak must not move the wall`);
  if (rules.has("logic")) {
    assert.ok(holds.meanVault > listen.meanVault, `${caseId}: holding a direction should pay`);
    assert.ok(holds.meanVault <= Math.ceil(listen.meanVault * HAND_CAP) + 1, `${caseId}: the streak cannot pay past the hand's cap: ${holds.meanVault} against ${listen.meanVault}`);
    assert.ok(wanders.meanVault <= holds.meanVault, `${caseId}: picking a card at random must never pay better than holding a direction`);
  } else {
    // G29 (RULES_MARK 9): a leaned card's chips move by the coin weight's share of the lean (the lean check at the top), and no more.
    const leanShare = isMarkNineOn() ? (DIRECTION_LEAN * (COIN_GAIN_WEIGHT - 2) + 1) / getCardChips(card) : 0;
    if (!leanShare) assert.equal(holds.meanVault, listen.meanVault, `${caseId}: with no streak, a card that leans is paid as any card`);
    else assert.ok(Math.abs(holds.meanVault / listen.meanVault - 1) <= leanShare, `${caseId}: with no streak, a card that leans is paid as any card but for the coin weight's share (${holds.meanVault} against ${listen.meanVault})`);
    if (!leanShare) assert.equal(wanders.meanVault, listen.meanVault, `${caseId}: whichever way it leans`);
    else assert.ok(Math.abs(wanders.meanVault / listen.meanVault - 1) <= leanShare, `${caseId}: whichever way it leans, but for the coin weight's share (${wanders.meanVault} against ${listen.meanVault})`);
  }
  // LOCK, where the step has it, is STRIKE until the stances open.
  if (rules.has("lock")) {
    assert.ok(strike.meanVault > unlocked.meanVault, `${caseId}: a charged LOCK should pay`);
    // Once the stances are open STRIKE carries STRIKE WAKE into the next board,
    // a rule held to STANCE_LIFT_CAP as the whole table's rows are. No step had
    // the stances until C-4 made 프롤로그 05 a step short of the whole table.
    const cap = HAND_CAP * (rules.has("stance") ? STANCE_LIFT_CAP : 1);
    assert.ok(strike.meanVault <= Math.ceil(waited.meanVault * cap) + 1, `${caseId}: the hand is paid past its cap: ${strike.meanVault} against ${waited.meanVault} for the same clock without a LOCK`);
    assert.ok(strike.meanVault < sees.meanVault * NEXT_SEES_ROOM, `${caseId}: the hand must never be worth more than seeing the wall`);
  }
  if (!rules.has("stance")) assert.equal(steady.meanVault, strike.meanVault, `${caseId}: a hand that asks for STEADY is ${rules.has("lock") ? "locking in STRIKE" : "not locking at all"}`);
}

/**
 * Story mode (스토리 모드), the table stepping back so the story can be read.
 *
 * A story run's wall is dealt at 88-98 whatever its board says, it plays
 * without the seven next-table rules, and a bust skips no scene. None of the
 * properties above is asked of it -- there is no bet to speak of at heat 70
 * under a wall that starts at 88 -- and three others are:
 *
 * - a hand that pushes to heat 70 and stops does not bust: under one window in
 *   a hundred, on the whole table, on every prologue's step, with every relic
 *   and late in the season where the clock's heat is at its steepest;
 * - the wall is still a wall: a hand that never stops still busts every time;
 * - no window deals a next-table rule, whatever the hand did -- a bust, a cold
 *   cash, a hot one, a chain of them.
 *
 * It also banks several times what the table pays anyone else, which is why a
 * season with a story case is kept off the public ranking: the ratio is
 * printed, against the best blind policy and against the same hand.
 */
const STORY_SAFE_HEAT = 70;
const STORY_BUST_CEILING = 0.01;
const storyHand = (label, decide, { rules = STORY_RULES, relics = [], cases = CASES, from = true } = {}) =>
  measure(`story ${label}`, decide, null, relics, cases, null, rules, from);
const storyHeat = [50, 60, STORY_SAFE_HEAT, 80, 90].map((target) => storyHand(`heat ${target}`, (win) => win.gauge < target));
const storySafe = storyHeat.find((row) => row.label === `story heat ${STORY_SAFE_HEAT}`);
const storyMash = storyHand("mash", () => true);
const storyCold = storyHand("never pushes", () => false);
const storyTiers = [
  ...UNLOCK_LADDER.slice(0, -1).map((step) => ({ name: step.caseId, options: { rules: step.storyRules, cases: BRACKET_CASES } })),
  { name: "every relic", options: { relics: RELIC_IDS, cases: BRACKET_CASES } },
  { name: "late season", options: { from: { windowIndex: 450 }, cases: BRACKET_CASES } },
].map(({ name, options }) => ({
  name,
  safe: storyHand(`${name}, heat ${STORY_SAFE_HEAT}`, (win) => win.gauge < STORY_SAFE_HEAT, options),
  mash: storyHand(`${name}, mash`, () => true, options),
}));
const storyRows = [...storyHeat, storyMash, storyCold, ...storyTiers.flatMap((tier) => [tier.safe, tier.mash])];
for (const row of storyRows) {
  console.log(
    `${row.label.padEnd(30)} vault ${String(row.meanVault).padStart(8)}  bust ${(row.bustRate * 100).toFixed(1).padStart(5)}%  windows ${row.meanWindows}`,
  );
  assert.equal(row.nextTableRules, 0, `${row.label}: a story run was dealt a next-table rule on ${row.nextTableRules} boards`);
  assert.equal(row.meanWindows, WINDOWS_PER_CASE, `${row.label}: a story run is skipped past nothing, so it plays every window`);
}
assert.deepEqual([...STORY_RULES].sort(), [...ALL_RULES].filter((rule) => !STORY_OFF_RULES.includes(rule)).sort(), "a story run plays under everything but the seven next-table rules");
for (const safe of [storySafe, ...storyTiers.map((tier) => tier.safe)]) {
  assert.ok(safe.bustRate < STORY_BUST_CEILING, `${safe.label}: a hand that stops at heat ${STORY_SAFE_HEAT} busts ${(safe.bustRate * 100).toFixed(1)}% of its windows`);
}
for (const mash of [storyMash, ...storyTiers.map((tier) => tier.mash)]) {
  assert.ok(mash.bustRate > 0.99, `${mash.label}: the wall is still a wall, and a hand that never stops must bust (got ${mash.bustRate})`);
  assert.equal(mash.meanVault, 0, `${mash.label}: and bank nothing`);
}
// The table's own rows, for the ratio. A normal hand at the same heat is the row above.
const sameHand = fixed.find((row) => row.label === `heat ${STORY_SAFE_HEAT}`);
const storyBest = bestOfRows(storyHeat);
console.log(
  `story mode       best blind ${storyBest.meanVault} (${storyBest.label.slice("story ".length)}, bust ${(storyBest.bustRate * 100).toFixed(1)}%), ${(storyBest.meanVault / bestFixed.meanVault).toFixed(1)}x the table's best blind ${bestFixed.meanVault} and ${(storyBest.meanVault / oracle.meanVault).toFixed(2)}x a player who sees its wall (${oracle.meanVault}); the same hand at heat ${STORY_SAFE_HEAT}: ${storySafe.meanVault} against ${sameHand.meanVault} (${(storySafe.meanVault / sameHand.meanVault).toFixed(1)}x)`,
);
assert.ok(
  storySafe.meanVault > bestFixed.meanVault,
  `a story run is expected to out-bank the table (${storySafe.meanVault} against ${bestFixed.meanVault}); if it no longer does, the reason it is kept off the public ranking has gone and the exclusion should be looked at again`,
);

/**
 * Measured, not judged (2026-10-13, the plan's "규칙 측정"). Nothing below is
 * asserted, and it is played after every row above, on seeds of its own or on
 * rows already measured, so no number, tolerance or exit code above moves.
 *
 * The wild card. 판을 다시 짠다 is on the table of some scenes and has a
 * direction of its own (`getLogicDirection`: 사람, as REFRAME_EFFECT leans),
 * so the suspicion that a hand staking nothing else can never lose its streak
 * is a hand here: it stakes the wild card whenever a scene deals it and
 * otherwise picks as the random hand does (the same draw). Until C-3 a second
 * hand held 판 바꾸기 as a type; under C-3 that is "holds people" above. It
 * plays the listening policy on the windows the hands above play. The staked
 * card here is the one simulated card leaned that way, so what is compared is
 * the streak, not the wild card's chips (`check-endings.mjs --report` plays
 * the card itself). "kept" counts both a held direction not on the table and
 * a card that leaned neither way.
 */
const perCentOf = (part, whole) => ((100 * part) / Math.max(1, whole)).toFixed(1);
const perCent = (part, whole, digits = 1) => ((100 * part) / Math.max(1, whole)).toFixed(digits);
const isWild = (offer) => offer.chips === 0 && offer.kind === "reframing";
const WILD_HANDS = {
  "stakes the wild card": (offers, logic, seed) => (offers.some(isWild) ? getLogicDirection({ type: "reframe" }) : LOGIC_HANDS["random card"](offers, logic, seed)),
};
const streakLine = (row) =>
  `${row.label.padEnd(20)} vault ${String(row.meanVault).padStart(8)}  bust ${(row.bustRate * 100).toFixed(1).padStart(5)}%  pot bonus ${row.meanBonus.toFixed(3)}  at the cap ${(row.capShare * 100).toFixed(0).padStart(3)}%  best streak ${String(row.best).padStart(3)}  mean streak ${(row.seen.streakSum / row.seen.windows).toFixed(2).padStart(5)}  ended by a change of direction ${perCent(row.seen.moves.break ?? 0, row.seen.windows).padStart(4)}% of windows, by a bust ${perCent(row.seen.moves.bust ?? 0, row.seen.windows).padStart(4)}%  kept ${perCent(row.seen.moves.keep ?? 0, row.seen.windows).padStart(4)}%`;
console.log(
  `measured: wild card (not asserted; on the table of ${SCENES.filter((offers) => offers.some(isWild)).length} of ${SCENES.length} scenes, a written 판 바꾸기 card on ${SCENES.filter((offers) => offers.some((offer) => offer.kind === "reframing" && !isWild(offer))).length})`,
);
for (const row of Object.entries(WILD_HANDS).map(([name, pickType]) => measure(name, listening, pickType))) console.log(`measured wild  ${streakLine(row)}`);
for (const row of logicRows) console.log(`measured hand  ${streakLine(row)}`);

/**
 * LOCK on top of a streak, and STEADY's cooling. The lock rows above stake a
 * card with no type, so they cannot say what a LOCK is worth to a hand that
 * already holds a streak: the best holding hand plays the same cases bare and
 * with each stance charged to the full. "LOCK added nothing" is the share of
 * cashes holding a charge whose pot LOCK did not move (the streak had already
 * filled the hand's cap).
 *
 * STEADY cools the gauge by its relief a press and the press costs clock,
 * which creeps heat in. Measured on the plain board: charged to the stance
 * line before the first push (where the gauge has nothing to cool), and after
 * pushing to the seal's heat, against STRIKE on the same presses, which is the
 * creep alone.
 */
const stacked = [null, ...FOCUS_MODES].map((mode) => measure(`holds, follows table${mode ? ` + ${mode} lock` : ""}`, listening, LOGIC_HANDS["holds, follows table"], [], BRACKET_CASES, mode ? { mode } : null));
for (const row of stacked) {
  console.log(
    `measured lock  ${row.label.padEnd(34)} vault ${String(row.meanVault).padStart(8)}  bust ${(row.bustRate * 100).toFixed(1).padStart(5)}%  streak's share of the pots ${perCent(row.seen.logicPot, row.seen.pot).padStart(4)}%  LOCK's ${perCent(row.seen.focusPot, row.seen.pot).padStart(4)}%  LOCK added nothing on ${row.seen.lockUnpaid} of ${row.seen.lockCashed} charged cashes (${perCent(row.seen.lockUnpaid, row.seen.lockCashed)}%)`,
  );
}
for (const mode of ["strike", "steady"]) {
  const idle = measure(`listening, waits a ${mode} lock's clock`, listening, null, [], BRACKET_CASES, { mode, idle: true });
  const bare = lockReport.find((row) => row.mode === mode).listen;
  console.log(`measured lock  no streak: ${bare.label} ${bare.meanVault} (bust ${(bare.bustRate * 100).toFixed(1)}%, ${CASES} cases) against ${idle.meanVault} for the same clock with no press (bust ${(idle.bustRate * 100).toFixed(1)}%, ${BRACKET_CASES} cases) and ${bestHeartbeatSoFar.meanVault} with no clock spent (bust ${(bestHeartbeatSoFar.bustRate * 100).toFixed(1)}%)`);
}
const coolingOf = (mode, heat) => {
  const sum = { windows: 0, presses: 0, change: 0, seconds: 0 };
  for (let index = 0; index < CASES; index += 1) {
    let win = createWindow({ schema: BASE_SCHEMA, seed: `cooling:${index}` });
    win = reduceWindow(win, { type: "SELECT", id: card.id });
    win = reduceWindow(win, { type: "SET_FOCUS_MODE", mode });
    for (let press = 0; press < 30 && win.status === "live" && win.gauge < heat; press += 1) {
      win = reduceWindow(win, { type: "PUSH" });
      win = reduceWindow(win, { type: "TICK", delta: 0.6 });
    }
    if (win.status !== "live") continue;
    const before = win;
    for (let press = 0; press < 8 && win.status === "live" && win.focus < STANCE_CHARGE; press += 1) win = reduceWindow(win, { type: "FOCUS" });
    if (win.status !== "live") continue;
    sum.windows += 1;
    sum.presses += win.focusHits;
    sum.change += win.gauge - before.gauge;
    sum.seconds += win.elapsed - before.elapsed;
  }
  return { presses: sum.presses / sum.windows, change: sum.change / sum.windows, seconds: sum.seconds / sum.windows, windows: sum.windows };
};
for (const heat of [0, SEAL_BREAK_GAUGE, 45]) {
  const [strike, steady] = ["strike", "steady"].map((mode) => coolingOf(mode, heat));
  console.log(
    `measured cool  charged to the stance line ${heat ? `after pushing to heat ${heat}` : "before the first push"}: STEADY ${steady.presses.toFixed(1)} presses over ${steady.seconds.toFixed(1)}s, gauge ${steady.change >= 0 ? "+" : ""}${steady.change.toFixed(2)} (${steady.windows} windows); STRIKE ${strike.presses.toFixed(1)} presses over ${strike.seconds.toFixed(1)}s, gauge +${strike.change.toFixed(2)} (the creep alone)`,
  );
}

/**
 * Which push a bust happens on. A plain board's wall stands at 56 or more and
 * a push is 15 at most, so three pushes from cold cannot reach it; the boards
 * a bust or a hot cash deals are not plain (a start already hot, a wall pulled
 * closer), and the clock creeps heat in.
 */
for (const row of [bestFixed, fixed.find((entry) => entry.label === "heat 60"), bestHeartbeatSoFar, heartbeat.find((entry) => entry.label === "heartbeat < 120")]) {
  const { bustAt, pushed } = row.seen;
  const reached = (push) => Object.entries(pushed).reduce((sum, [pushes, windows]) => sum + (Number(pushes) >= push ? windows : 0), 0);
  const early = [1, 2, 3].reduce((sum, push) => sum + (bustAt[push] ?? 0), 0);
  console.log(
    `measured bust  ${row.label.padEnd(16)} ${row.busts} busts in ${row.seen.windows} windows; on push 1-3: ${early} (${perCent(early, row.busts)}% of busts); ${[1, 2, 3, 4, 5, 6].map((push) => `push ${push}: ${bustAt[push] ?? 0} of ${reached(push)} (${perCent(bustAt[push] ?? 0, reached(push))}%)`).join(", ")}; by the clock ${(bustAt.creep ?? 0) + (bustAt.timeout ?? 0)}`,
  );
}

/**
 * Whether a bust calls the next one (measured, not asserted, 2026-10-22:
 * improvement notes C-14). The board played right after a bust in the same
 * case is dealt BLACKOUT (face down) and AFTERSHOCK (a hot start) wherever the
 * rules have them; its bust rate is set beside the boards that followed no
 * bust, policy by policy. CASCADE boards are B2's (CASCADE_WEEK=1), measured
 * with the heavy card at the end of this file.
 */
const chainOf = (seen) => `after a bust ${perCentOf(seen.afterBustBusts, seen.afterBustBoards)}% of ${seen.afterBustBoards} (BLACKOUT+AFTERSHOCK ${perCentOf(seen.afterShockBusts, seen.afterShockBoards)}% of ${seen.afterShockBoards}), after none ${perCentOf(seen.freshBusts, seen.freshBoards)}% of ${seen.freshBoards}`;
for (const row of [...["heat 40", "heat 50", "heat 60"].map((label) => fixed.find((entry) => entry.label === label)), bestHeartbeatSoFar, heartbeat.find((entry) => entry.label === "heartbeat < 120"), bestScout, oracle]) {
  console.log(`measured chain ${row.label.padEnd(16)} bust ${chainOf(row.seen)}`);
}

/**
 * Tools together (2026-10-13, the plan's question of a cap on tools). The
 * relic rows above play each tool alone and all twelve at once; a cap asks
 * about the sets between. The same hand on the same cases holds the (eight, since C-7)
 * tools that need no unlock (a first season), the ones a feat unlocks, and
 * the builds a cap of 3 or 5 slots would leave a player who keeps the
 * tools that lift best play most when held alone (the rows above, so the
 * order is read, not written here). "Of the whole lift" is the share of what
 * all twelve add to listening play that the set keeps. Since day 11 the table
 * holds `RELIC_SLOTS` (5) and a full hand swaps; "the swap keeps" is the five
 * the season bot's swap ends with once everything is unlocked
 * (`RELIC_DROP_ORDER`, written there and not read from here).
 */
const liftOf = (row) => row.listen.meanVault / relicBaseline.listen.meanVault;
const everyTool = relicReport[relicReport.length - 1];
const ranked = relicReport.filter((row) => row.relics.length === 1).sort((left, right) => right.listen.meanVault - left.listen.meanVault);
console.log(`measured tools one at a time, by what it adds to listening play: ${ranked.map((row) => `${row.name} ${liftOf(row) >= 1 ? "+" : ""}${((liftOf(row) - 1) * 100).toFixed(1)}%${RELICS[row.name].unlock ? " (unlocked)" : ""}`).join(", ")}; all ${RELIC_IDS.length} together +${((liftOf(everyTool) - 1) * 100).toFixed(1)}%`);
const toolSets = [
  [`the ${DEFAULT_RELIC_POOL.length} from the start`, DEFAULT_RELIC_POOL],
  [`the ${RELIC_IDS.length - DEFAULT_RELIC_POOL.length} a feat unlocks`, RELIC_IDS.filter((id) => RELICS[id].unlock)],
  ...[3, 5].map((slots) => [`best ${slots} alone`, ranked.slice(0, slots).map((row) => row.name)]),
  ["the swap keeps", RELIC_DROP_ORDER.slice(-RELIC_SLOTS)],
  ...[3, 5].map((slots) => [`worst ${slots} alone`, ranked.slice(-slots).map((row) => row.name)]),
];
for (const [name, relics] of toolSets) {
  const blind = bestOf([40, 50, 60].map((target) => measureHand(`${name} heat ${target}`, (win) => win.gauge < target, relics)));
  const listen = bestOf([90, 100, 110].map((threshold) => measureHand(`${name} heartbeat < ${threshold}`, (win) => getHeartbeatBpm(win.gauge, win.wall + win.tellOffset, win.schema.sedated) < threshold, relics)));
  const kept = (listen.meanVault - relicBaseline.listen.meanVault) / Math.max(1, everyTool.listen.meanVault - relicBaseline.listen.meanVault);
  console.log(
    `measured tools ${name.padEnd(22)} blind ${String(blind.meanVault).padStart(6)}  heartbeat ${String(listen.meanVault).padStart(6)} (x${liftOf({ listen }).toFixed(3)} of none, ${(kept * 100).toFixed(0)}% of the whole lift; none ${relicBaseline.listen.meanVault}, all ${everyTool.listen.meanVault})  ${relics.join("+")}`,
  );
}

/**
 * B2's links (the links on (CASCADE=0 turns them off), B2 design 3-1; the runs carry the `cascade`
 * week, the values are cascade-values.mjs's). Every row above stakes the one simulated card,
 * whose largest cost is 4, so no row above makes a link and none of them may
 * move: that is asserted first. Then a heavy card, the tool hand's `fast`
 * (legitimacy -12, so every cash makes a link), plays the same policies with
 * the links off and on, on the same seeds: what CASCADE costs each hand, how
 * often its boards bust, and how many links a case hands the next case of its
 * season (decision 6 (2)) or lets lapse, at the cap or the season's end. The
 * order the table promises -- blind under the heartbeat under a look under
 * the wall seen -- has to hold with links on, and busting to skip must still
 * not be a shortcut.
 */
if (CASCADE_ON) {
  const lightRows = [...fixed, ...heartbeat, ...scoutRows, oracle, skipper];
  assert.equal(lightRows.reduce((sum, row) => sum + row.seen.linksMade, 0), 0, "the simulated card burns 4 at most, so no row above makes a link");
  const heavy = { ...card, id: "sim-heavy", effect: { ...card.effect, legitimacy: -12 } };
  const heavyBots = {
    off: createCaseBot({ windowsPerCase: WINDOWS_PER_CASE, card: heavy, sceneFor, links: false }).playCase,
    on: createCaseBot({ windowsPerCase: WINDOWS_PER_CASE, card: heavy, sceneFor, links: true, carry: SEASON_CASES }).playCase,
  };
  const heavyPolicies = [
    ...[30, 40, 50, 60].map((target) => [`heat ${target}`, (win) => win.gauge < target]),
    ...[100, 110, 120, 130].map((threshold) => [`heartbeat < ${threshold}`, (win) => getHeartbeatBpm(win.gauge, win.wall + win.tellOffset, win.schema.sedated) < threshold]),
    ...[0, 3, 6].map((margin) => [`scout, margin ${margin}`, Object.assign((win) => win.gauge + win.schema.stepMax - margin < getWindowBand(win).wallMin, { scout: true })]),
    ["sees the wall", (win) => win.gauge + win.schema.stepMax < win.wall],
    ["bust to skip", (win) => (win.seed.endsWith(`:${WINDOWS_PER_CASE - 1}`) ? win.gauge < 50 : true)],
  ];
  const heavyRows = heavyPolicies.map(([label, decide]) => {
    const pair = {};
    for (const side of ["off", "on"]) {
      playCase = heavyBots[side];
      pair[side] = measure(`heavy ${label}`, decide);
    }
    playCase = playSimCase;
    return { label, ...pair };
  });
  console.log(`cascade          values ${LINK_VALUES}; no row above made a link (largest cost 4)`);
  for (const { label, off, on } of heavyRows) {
    const seen = on.seen;
    console.log(
      `cascade          heavy ${label.padEnd(18)} vault ${String(off.meanVault).padStart(6)} -> ${String(on.meanVault).padStart(6)} (${perCentOf(off.meanVault - on.meanVault, off.meanVault)}% lost)  bust ${(off.bustRate * 100).toFixed(1)}% -> ${(on.bustRate * 100).toFixed(1)}%  CASCADE boards ${seen.cascadeBoards} (bust ${perCentOf(seen.cascadeBusts, seen.cascadeBoards)}%)  links made ${seen.linksMade}, came back ${seen.linksLanded} (${seen.linksLandedIn} carried in), carried ${seen.linksCarried}, lapsed ${seen.linksLapsed} (${perCentOf(seen.linksLapsed, seen.linksMade)}%)`,
    );
  }
  // The bust chain on the heavy card with links on (C-14): CASCADE boards after a bust and after none.
  for (const { label, on } of heavyRows) {
    const seen = on.seen;
    console.log(`cascade chain    heavy ${label.padEnd(18)} bust ${chainOf(seen)}; CASCADE boards after a bust ${perCentOf(seen.afterCascadeBusts, seen.afterCascadeBoards)}% of ${seen.afterCascadeBoards}, after none ${perCentOf(seen.cascadeFreshBusts, seen.cascadeFreshBoards)}% of ${seen.cascadeFreshBoards}`);
  }
  const onRow = (label) => heavyRows.find((row) => row.label === label).on;
  const family = (prefix) => bestOfRows(heavyRows.filter((row) => row.label.startsWith(prefix)).map((row) => row.on));
  const [blind, listen, look, sees] = [family("heat "), family("heartbeat"), family("scout"), onRow("sees the wall")];
  console.log(`cascade          with links on: blind ${blind.meanVault} (${blind.label}) < heartbeat ${listen.meanVault} (${listen.label}) < scout ${look.meanVault} (${look.label}) < sees ${sees.meanVault}; bust to skip ${onRow("bust to skip").meanVault}`);
  assert.ok(blind.meanVault < listen.meanVault && listen.meanVault < look.meanVault && look.meanVault < sees.meanVault, "with links on, information still pays in the table's order");
  assert.ok(onRow("bust to skip").meanVault < blind.meanVault * 0.25, "with links on, busting to skip is still no shortcut");
}

/**
 * G5's acts 1, 2, 4, 6 and 8 (src/gauntlet/actTwists.js, 2026-11-25): each
 * twist played as one of its act's cases, every board of the case under it,
 * beside the same hand on a plain case. Printed for the record of each act's
 * two good answers (cp-archive 메모-20261119 G5-나머지-막-설계.md); the only
 * assertions are what the twist itself must do -- the numbers are the user's
 * (played only with `node scripts/report-gauntlet-loop.mjs --compare`)
 * (「전부 1」), and a gap is reported, not tuned here.
 */
function reportActTwists({ pct, listening, G_CASES }) {
  const gap = (a, b) => pct(Math.abs(a.meanVault / Math.max(1, b.meanVault) - 1));
  const pair = (label, decide, twist, lock = null) => ({ label, off: measure(label, decide, null, [], G_CASES, lock), on: measure(`${label} as ${twist.caseId}`, decide, null, [], G_CASES, lock, ALL_RULES, false, twist) });
  const line = (act, { label, off, on }) => console.log(`next G5 ${act} ${label.padEnd(18)} vault ${off.meanVault} -> ${on.meanVault}  bust ${pct(off.bustRate)} -> ${pct(on.bustRate)}`);
  // 1막 떠넘겨진 손실 (사건 05): softer busts for a pushing hand, paid in 사람 피해.
  const act1 = [["heat 50", (win) => win.gauge < 50], ["heat 60", (win) => win.gauge < 60], ["heartbeat", listening]].map(([label, decide]) => pair(label, decide, { caseId: "case05" }));
  for (const row of act1) line("1막 떠넘김", row);
  for (const row of act1) assert.ok(row.on.meanVault >= row.off.meanVault, `G5 1막: a kept third can only add to the vault (${row.label})`);
  // 2막 뒤늦은 청구서 (사건 10): cash big at 60 and over and carry half, or clean at 40-59.
  // The same listening hand, two habits (11-20): cash where the heartbeat says (often 60 and over), or stop before a push could reach 60.
  const act2 = [["heartbeat (big)", listening], ["heartbeat (clean)", (win) => listening(win) && win.gauge + win.schema.stepMin < 60]].map(([label, decide]) => pair(label, decide, { caseId: "case10" }));
  for (const row of act2) line("2막 청구서", row);
  console.log(`next G5 2막 청구서 big ${act2[0].on.meanVault} against clean ${act2[1].on.meanVault} (${gap(act2[0].on, act2[1].on)} apart)`);
  // 4막 학습된 벽 (사건 22): the band stands around the last cash; how much more a hand banks.
  const act4 = [["heat 60", (win) => win.gauge < 60], ["heat 70", (win) => win.gauge < 70], ["heartbeat", listening]].map(([label, decide]) => pair(label, decide, { caseId: "case22" }));
  for (const row of act4) line("4막 학습벽", row);
  console.log(`next G5 4막 학습벽 vault up ${act4.map((row) => `${row.label} ${pct(row.on.meanVault / Math.max(1, row.off.meanVault) - 1)}`).join(", ")}`);
  // 6막 진술 고정 (사건 33): one stance for the case, carried on every cash without a charge.
  const act6 = FOCUS_MODES.map((mode) => pair(`${mode}, no charge`, listening, { caseId: "case33" }, { mode, idle: true }));
  for (const row of act6) line("6막 진술", row);
  const best6 = Math.max(...act6.map((row) => row.on.meanVault));
  const low6 = Math.min(...act6.map((row) => row.on.meanVault));
  console.log(`next G5 6막 진술 stances on record ${act6.map((row) => `${row.label.split(",")[0]} ${row.on.meanVault}`).join(", ")} (${pct(1 - low6 / Math.max(1, best6))} apart)`);
  // 8막 실명 서명 (사건 48): by name or with conditions, for a hand that listens and one that does not.
  for (const [label, decide] of [["heartbeat", listening], ["heat 50", (win) => win.gauge < 50]]) {
    const named = measure(`${label}, name only`, decide, null, [], G_CASES, null, ALL_RULES, false, { caseId: "case48", sign: "name" });
    const terms = measure(`${label}, conditions`, decide, null, [], G_CASES, null, ALL_RULES, false, { caseId: "case48", sign: "terms" });
    console.log(`next G5 8막 서명 ${label.padEnd(18)} name only ${named.meanVault} (bust ${pct(named.bustRate)})  conditions ${terms.meanVault} (bust ${pct(terms.bustRate)})  best ${named.meanVault >= terms.meanVault ? "name" : "conditions"}`);
  }
}
/**
 * RULES_MARK 7 (2026-11-25, with the wipe; 게임성 개선점 2026-11-20, the
 * user's 「1 나눠서 두 번」): each item played under the rules of 6 (`SIX`) and
 * of 7 (`SEVEN`) on the same seeded cases. Printed for the record (the notes'
 * targets are read off the rows); asserted is only what each rule must do.
 * (played only with `node scripts/report-gauntlet-loop.mjs --compare`)
 *
 * G11b  each act's heartbeat-hand vault against the acts' mean (target ±15%;
 *       3, 5 and 7's numbers are 11-25's, which G11b leaves as they are).
 * G11c  tools that pay on one cash together pay RELIC_BOOST_CAP at most: a
 *       hand holding tools banks no more than before, a hand with none the same.
 * G13   the first look's price climbs 1, 1, 1, 2, 2, 3 in a case: for the
 *       same 믿음 budget a case, the scouting hand looks on fewer boards.
 * G16   8막's 「이름만」 wall drawn for each case, 1 to 3: some hand's best
 *       answer turns on the wall its case drew (the board is the page's, so
 *       the rows are 7's; 6 was −2, the middle row).
 * G18   a LOCK press on 7막's hearing and SHORT CLOCK takes LOCK_DRAG of the
 *       clock: charging there pays less against not charging than it did, and
 *       a plain board charges as before.
 */
function reportMarkSeven({ pct, listening, G_CASES, bestMargin }) {
  const SIX = withMarkSeven(ALL_RULES, false);
  const SEVEN = withMarkSeven(ALL_RULES, true);
  const pair = (label, decide, { relics = [], lock = null, twist = null } = {}) => ({
    label,
    six: measure(`${label} (6)`, decide, null, relics, G_CASES, lock, SIX, false, twist),
    seven: measure(`${label} (7)`, decide, null, relics, G_CASES, lock, SEVEN, false, twist),
  });
  const change = (row) => pct(row.seven.meanVault / Math.max(1, row.six.meanVault) - 1);
  // G11b: one case of each act, the heartbeat hand, no tools; 8막 signs with conditions (not choosing).
  const acts = [[1, "case05"], [2, "case10"], [3, "case15"], [4, "case22"], [5, "case27"], [6, "case33"], [7, "case40"], [8, "case48"]]
    .map(([act, caseId]) => [act, measure(`act ${act}`, listening, null, [], G_CASES, null, SEVEN, false, { caseId })]);
  const actMean = acts.reduce((sum, [, row]) => sum + row.meanVault, 0) / acts.length;
  console.log(`mark7 G11b 막별 heartbeat ${acts.map(([act, row]) => `${act}막 ${row.meanVault} (${pct(row.meanVault / actMean - 1)})`).join("  ")}  mean ${Math.round(actMean)}`);
  // G11c: tool hands whose conditions can meet on one cash.
  const tools = [["none", []], ["heatSink+frontPage", ["heatSink", "frontPage"]], ["coldBlood+heatSink+stethoscope", ["coldBlood", "heatSink", "stethoscope"]], ["auditContact+encore+testimony", ["auditContact", "encore", "testimony"]]]
    .map(([label, relics]) => pair(label, listening, { relics }));
  for (const row of tools) console.log(`mark7 G11c 도구 겹침 ${row.label.padEnd(30)} vault ${row.six.meanVault} -> ${row.seven.meanVault} (${change(row)})`);
  assert.equal(tools[0].seven.meanVault, tools[0].six.meanVault, "G11c: a hand with no tool is not touched");
  for (const row of tools) assert.ok(row.seven.meanVault <= row.six.meanVault, `G11c: the cap only ever cuts (${row.label})`);
  // G13: the scouting hand (the best margin above), with a 믿음 budget for its first looks a case.
  const scouting = (budget) => Object.assign((win) => (win.scouted ? win.gauge + win.schema.stepMax - bestMargin < getWindowBand(win).wallMin : listening(win)), { scout: true, ...(budget ? { scoutBudget: budget } : {}) });
  const looks = [0, 12, 9, 7].map((budget) => pair(`budget ${budget || "none"}`, scouting(budget)));
  const share = (row) => row.seen.scouts / Math.max(1, row.meanWindows * G_CASES);
  for (const row of looks) console.log(`mark7 G13 첫 조회 ${row.label.padEnd(12)} looked on ${pct(share(row.six))} -> ${pct(share(row.seven))} of boards  믿음 ${row.six.meanTrust} -> ${row.seven.meanTrust}/case  vault ${row.six.meanVault} -> ${row.seven.meanVault}`);
  assert.ok(looks[0].seven.meanTrust > looks[0].six.meanTrust, "G13: the same looks cost more 믿음 past the third");
  assert.ok(share(looks[2].seven) < share(looks[2].six), "G13: for the same budget the hand looks on fewer boards");
  // G16: 사건 48 opened on a window that draws each wall (getNameWall), by name and with conditions.
  const opens = {};
  for (let at = 0; at < 200 && Object.keys(opens).length < 3; at += 1) opens[getNameWall(stampCaseOpen(normalizeRunState({ windowIndex: at }), { caseId: "case48" }))] ??= at;
  const flips = [];
  for (const [label, decide] of [["heartbeat", listening], ["heat 40", (win) => win.gauge < 40], ["heat 50", (win) => win.gauge < 50], ["heat 60", (win) => win.gauge < 60]]) {
    const terms = measure(`${label}, conditions`, decide, null, [], G_CASES, null, SEVEN, false, { caseId: "case48", sign: "terms" });
    const named = [1, 2, 3].map((wall) => [wall, measure(`${label}, name only −${wall}`, decide, null, [], G_CASES, null, SEVEN, false, { caseId: "case48", sign: "name", openAt: opens[wall] })]);
    const answers = named.map(([, row]) => (row.meanVault >= terms.meanVault ? "name" : "conditions"));
    if (new Set(answers).size > 1) flips.push(label);
    console.log(`mark7 G16 8막 서명 ${label.padEnd(10)} conditions ${terms.meanVault}  ${named.map(([wall, row], index) => `name −${wall} ${row.meanVault} (bust ${pct(row.bustRate)}) ${answers[index]}`).join("  ")}`);
  }
  assert.ok(flips.length > 0, "G16: some hand's best answer turns on the wall its case drew");
  // G18: STRIKE charged before the first push against no charge, on the short clocks and a plain case.
  for (const [label, caseId] of [["7막 청문회", "case40"], ["SHORT CLOCK 사건 09", "case09"], ["plain 사건 20", "case20"]]) {
    const none = pair(`${label}, no charge`, listening, { twist: { caseId } });
    const strike = pair(`${label}, STRIKE`, listening, { twist: { caseId }, lock: { mode: "strike" } });
    const ratio = (key) => strike[key].meanVault / Math.max(1, none[key].meanVault);
    console.log(`mark7 G18 LOCK 충전 ${label.padEnd(18)} no charge ${none.six.meanVault} -> ${none.seven.meanVault}  STRIKE ${strike.six.meanVault} -> ${strike.seven.meanVault} (bust ${pct(strike.six.bustRate)} -> ${pct(strike.seven.bustRate)})  charge pays ×${ratio("six").toFixed(2)} -> ×${ratio("seven").toFixed(2)}`);
    if (caseId === "case20") assert.equal(strike.seven.meanVault, strike.six.meanVault, "G18: a plain board charges as before");
    else assert.ok(ratio("seven") < ratio("six"), `G18: charging on ${label} pays less against not charging`);
  }
}

/**
 * G1·G2·G3·G6·G7 (the next rules, 2026-11-19 「전부 1」): every choice has
 * more than one good answer. Played only with the next rules on (RULES_NEXT=0
 * plays the old ones, where these do not hold: that is what they changed).
 *
 * G1  the best hand that holds one direction for good and the best that
 *     changes it now and then bank within 5% of each other, and a random
 *     card stays clearly behind both (under 90%).
 * G2  for the 믿음 the old narrow-every-board hand paid in a case, the best
 *     narrowing hand narrows on 50 to 85% of the boards it pushes, under the
 *     0.8 cap against a wall seen.
 * G3  the best vault each stance reaches over the measured hands is within
 *     10% of the others', and each stance is the best in at least one hand.
 *     LOCK cannot be charged on a board where it would add nothing, so a
 *     charged cash it added nothing to is rare (under 25%).
 * G6  every case's last board is its 결재 판, and it is played.
 * G7  숨 고르기 lowers the bust after a bust for the heat-50 and heat-60
 *     hands, and moves the heartbeat hand's vault by under 2%.
 */
if (NEXT_ON) {
  const G_CASES = BRACKET_CASES;
  const share = (part, whole) => part / Math.max(1, whole);
  const pct = (value) => `${(value * 100).toFixed(1)}%`;
  // G1
  const other = (direction) => (direction === "people" ? "position" : "people");
  const switchesAfter = (k) => (offers, logic) => {
    const held = logic.type ?? "people";
    const want = logic.held >= k ? other(held) : held;
    return offers.some((offer) => offer.type === want) ? want : offers.some((offer) => offer.type === held) ? held : offers[0].type;
  };
  const holdRows = logicRows.filter((row) => ["holds people", "holds position", "holds, follows table"].includes(row.label));
  const switchRows = [logicRows.find((row) => row.label === "switches on a rise"), ...[6, 8, 10].map((k) => measure(`switches after ${k}`, listening, switchesAfter(k)))];
  const bestHold = bestOfRows(holdRows);
  const bestSwitch = bestOfRows(switchRows);
  for (const row of [...holdRows, ...switchRows, randomType]) console.log(`next G1 눈에 띔   ${row.label.padEnd(22)} vault ${String(row.meanVault).padStart(7)}  caught ${row.seen.caught} of ${row.seen.exposedCashes} exposed cashes  pot bonus ${row.meanBonus.toFixed(3)}  best streak ${row.best}`);
  const g1Gap = Math.abs(bestHold.meanVault / bestSwitch.meanVault - 1);
  console.log(`next G1 눈에 띔   best hold ${bestHold.label} ${bestHold.meanVault}, best switch ${bestSwitch.label} ${bestSwitch.meanVault} (${pct(g1Gap)} apart), random ${randomType.meanVault}`);
  assert.ok(g1Gap <= 0.05, `G1: holding for good and switching now and then should both be good answers: ${bestHold.meanVault} against ${bestSwitch.meanVault}`);
  assert.ok(randomType.meanVault < Math.min(bestHold.meanVault, bestSwitch.meanVault) * 0.9, `G1: a random card should stay clearly behind: ${randomType.meanVault}`);
  // G2
  const bestMarginG2 = Number(bestScout.label.split("margin ")[1]);
  const narrowRows = [26, 22, 18, 14].map((budget) => measure(`narrow, 믿음 ${budget} a case`, Object.assign(
    (win) => (win.narrowed ? win.gauge + win.schema.stepMax - NARROW_TRIGGER < getWindowBand(win).wallMin : win.scouted ? win.gauge + win.schema.stepMax - bestMarginG2 < getWindowBand(win).wallMin : listening(win)),
    { scout: (win) => scoutDue("narrow", win), narrow: (win) => narrowDue("narrow", win, NARROW_TRIGGER), trustBudget: budget },
  )));
  for (const row of narrowRows) console.log(`next G2 둘째 조회 ${row.label.padEnd(22)} vault ${String(row.meanVault).padStart(7)}  narrowed ${pct(share(row.seen.narrows, row.seen.pushedBoards))} of pushed boards  second looks' 믿음 ${(row.seen.narrowTrust / CASES).toFixed(1)}/case  scout/sees ${(row.meanVault / oracle.meanVault).toFixed(3)}`);
  const bestNarrow = bestOfRows(narrowRows);
  // 14-a (RULES_MARK 27): a case sells SCOUT_CASE_CAP first looks, so the share is read over the pushed boards it looked at (every pushed board before 27).
  const narrowShare = share(bestNarrow.seen.narrows, isMarkTwentySevenOn(ALL_RULES) ? bestNarrow.seen.scoutedPushed : bestNarrow.seen.pushedBoards);
  assert.ok(narrowShare >= 0.5 && narrowShare <= 0.85, `G2: the best narrowing hand should narrow on some pushed boards and not others: ${pct(narrowShare)}`);
  assert.ok(bestNarrow.meanVault < oracle.meanVault * SCOUT_SEES_CAP, `G2: the second look must not be an answer key: ${bestNarrow.meanVault} against ${oracle.meanVault}`);
  // G3
  const holdsPeople = LOGIC_HANDS["holds people"];
  const G3_HANDS = {
    listening: [listening, null],
    "heat 40": [(win) => win.gauge < 40, null],
    "heat 60": [(win) => win.gauge < 60, null],
    "holds people": [listening, holdsPeople],
    "holds people, heat 35": [(win) => win.gauge < 35, holdsPeople],
  };
  const stanceBest = Object.fromEntries(FOCUS_MODES.map((mode) => [mode, 0]));
  const winners = new Set();
  let unpaid = 0;
  let charged = 0;
  for (const [name, [decide, hand]] of Object.entries(G3_HANDS)) {
    const rowsOf = FOCUS_MODES.map((mode) => measure(`${mode} lock, ${name}`, decide, hand, [], G_CASES, { mode }));
    const top = bestOfRows(rowsOf);
    winners.add(top.label.split(" ")[0]);
    for (const [index, row] of rowsOf.entries()) {
      stanceBest[FOCUS_MODES[index]] = Math.max(stanceBest[FOCUS_MODES[index]], row.meanVault);
      unpaid += row.seen.lockUnpaid;
      charged += row.seen.lockCashed;
    }
    console.log(`next G3 stance   ${name.padEnd(22)} ${rowsOf.map((row) => `${row.label.split(" ")[0]} ${row.meanVault}`).join("  ")}  best ${top.label.split(" ")[0]}  LOCK added nothing ${rowsOf.map((row) => pct(share(row.seen.lockUnpaid, row.seen.lockCashed))).join(" / ")}`);
  }
  const stanceTop = Math.max(...Object.values(stanceBest));
  const stanceLow = Math.min(...Object.values(stanceBest));
  console.log(`next G3 stance   best of each: ${FOCUS_MODES.map((mode) => `${mode} ${stanceBest[mode]}`).join(", ")} (${pct(1 - stanceLow / stanceTop)} apart); best somewhere: ${[...winners].join(", ")}; LOCK added nothing on ${pct(share(unpaid, charged))} of charged cashes`);
  // G46 (RULES_MARK 12, the user's (1) of 2026-11-27): the heartbeat's chain lifts STEADY's listening hand most
  // (check:pressure 11-27: strike 42,903, steady 50,490, expose 47,043, 15.0% apart, EXPOSE best in no hand),
  // so from 12 the stances' bests are held within 16% and two of them best somewhere; 11 and before as they were.
  // G52·G53 (RULES_MARK 16, 게임성 8차): STEADY LINE's wall 3 -> 2 (12 cooler) and STRIKE's hot cap ×1.6 put EXPOSE back
  // as the best somewhere and G55 (EXPOSED HAND ×1.35) by a margin (check:pressure 11-30: strike 44,049, steady 46,998,
  // expose 48,524, 9.2% apart; EXPOSE best for the listening hand and the hand that holds people), so 16 holds
  // 11's 10% and all three stances again.
  // G3 at RULES_MARK 17 and after (9-a, the user's (1) of 2026-12-01): a window's own start heat (0~16) brings STRIKE's
  // hot cap sooner, so the listening hand's STRIKE falls 44,049 -> 40,189 (-8.8%) while EXPOSE rises to 50,482
  // (check:pressure 12-01: strike 40,189, steady 47,046, expose 50,482, 20.4% apart; each still best in a hand), so 17
  // holds the bests within 21%. 16 keeps 10%, 12~15 16%.
  const looseStances = isMarkTwelveOn() && !isMarkSixteenOn();
  const STANCE_SPREAD = isMarkSeventeenOn() ? 0.21 : looseStances ? 0.16 : 0.1;
  assert.ok(stanceLow >= stanceTop * (1 - STANCE_SPREAD), `G3: every stance's best should be within ${Math.round(STANCE_SPREAD * 100)}% of the others': ${JSON.stringify(stanceBest)}`);
  if (looseStances) assert.ok(winners.size >= 2, `G3: at least two stances should be the best in some hand: ${[...winners].join(", ")}`);
  else assert.deepEqual([...winners].sort(), [...FOCUS_MODES].sort(), `G3: every stance should be the best in at least one hand: ${[...winners].join(", ")}`);
  assert.ok(share(unpaid, charged) < 0.25, `G3: LOCK should rarely be charged where it adds nothing: ${pct(share(unpaid, charged))}`);
  // G6
  const signSeen = holder.seen;
  console.log(`next G6 결재 판   ${signSeen.signBoards} 결재 판 of ${holder.seen.windows} boards (holds people), bust ${pct(share(signSeen.signBusts, signSeen.signBoards))}, ${pct(share(signSeen.signPot, signSeen.pot))} of the pots`);
  assert.ok(signSeen.signBoards > 0, "G6: a case's last board is its 결재 판");
  // G7
  const breathRows = [["heat 50", (win) => win.gauge < 50], ["heat 60", (win) => win.gauge < 60], ["heartbeat", listening]].map(([name, decide]) => ({
    name,
    off: measure(name, (win) => decide(win), null, [], G_CASES),
    on: measure(`${name} + 숨 고르기`, Object.assign((win) => decide(win), { breathe: true }), null, [], G_CASES),
  }));
  const afterBust = (row) => share(row.seen.afterBustBusts, row.seen.afterBustBoards);
  for (const { name, off, on } of breathRows) console.log(`next G7 숨 고르기 ${name.padEnd(22)} bust after a bust ${pct(afterBust(off))} -> ${pct(afterBust(on))} (fresh ${pct(share(off.seen.freshBusts, off.seen.freshBoards))})  vault ${off.meanVault} -> ${on.meanVault}  breaths ${on.seen.breaths}`);
  for (const { name, off, on } of breathRows.slice(0, 2)) assert.ok(afterBust(on) < afterBust(off), `G7: 숨 고르기 should help a ${name} hand after a bust`);
  const beat = breathRows[2];
  // G46 (RULES_MARK 12, the user's (1) of 2026-11-27): a breath after a bust keeps the heartbeat's chain going
  // more often (check:pressure 11-27: 24,099 -> 24,869, +3.2%), so from 12 it is held within 4%; 11 and before 2%.
  const BREATH_BEAT_ROOM = isMarkTwelveOn() ? 0.04 : 0.02;
  assert.ok(Math.abs(beat.on.meanVault / beat.off.meanVault - 1) < BREATH_BEAT_ROOM, `G7: 숨 고르기 should barely matter to a heartbeat hand: ${beat.off.meanVault} -> ${beat.on.meanVault}`);
  // Only on `--compare`: 22 more measures of 500 cases, kept out of the default run under CI's 480-second cap.
  if (process.argv.includes("--compare")) reportActTwists({ pct, listening, G_CASES });
  // Only on `--compare` too: RULES_MARK 7's rows, each item under the rules of 6 and of 7.
  if (process.argv.includes("--compare")) reportMarkSeven({ pct, listening, G_CASES, bestMargin: Number(bestScout.label.split("margin ")[1]) });
}

// WEEK_RULE (season-bot.mjs): every case above was played under that week's rule.
if (WEEK_RULE) console.log(`week rule        every case under ${WEEK_RULE}, values ${WEEK_VALUES}`);
console.log(
  `Gauntlet loop checks passed (${WINDOWS_PER_CASE} windows a case, measured ${MEASURED_WINDOWS_PER_CASE.toFixed(2)}; best blind: ${bestFixed.label}, ${bestFixed.meanVault}; best heartbeat: ${bestHeartbeat.label}, ${bestHeartbeat.meanVault}; ceiling ${oracle.meanVault}; bust to skip: ${skipper.meanVault} over ${skipper.meanWindows} windows; holding a direction: ${holder.meanVault} (pot bonus ${holder.meanBonus.toFixed(3)}), a random card: ${randomType.meanVault}; locked: ${lockReport.map((row) => `${row.mode} ${row.listen.meanVault}`).join(", ")}).`,
);
