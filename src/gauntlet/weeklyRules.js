/**
 * 이번 주의 규칙: the calendar, shipped in the bundle (D5).
 *
 * One rule may stand for one ISO week, counted in Korean time. A season takes
 * the rule of the week it starts in and keeps it to its end (D2, D3): the id is
 * stamped on the table at `newGame` (state/runState.js) and nothing here is
 * read again for that season. The ranking does not trust the stamp's week; the
 * server reads the week off the time it received the run's first case row
 * (`supabase/migrations/*_weekly_rule_event.sql`), and its table of weeks
 * has to say the same as `WEEKLY_RULES`.
 *
 * Only the numbers `normalizeSchema` clamps may move (D4): the wall, the
 * FRACTURE bill, the seal, the clock, the chips. A rule is laid over the board
 * where the story wall is (`getTableSchema`), never written into it.
 *
 * One exception, by name: a rule may switch on a device the table does not
 * otherwise have (`rules`), from `WEEK_RULE_DEVICES` and nothing else (B3
 * decision 8, widened to two by B2 decision 11). There is no general frame;
 * the engine asks `weekRuleHasDevice` for the one it means. Since RULES_MARK 3
 * the list is empty: the two devices it held are rules of the table.
 *
 * A leaf module, like tableRules.js: pure functions of a time in milliseconds.
 * What "now" is lives in state/weeklyClock.js, so a test can hold it still.
 *
 * Announced = merged: a week is added at least `WEEKLY_NOTICE_DAYS` before it
 * starts (the unit test holds every entry to it against the day it was added).
 */

import { DAY_MS, isoWeekKey, KST_OFFSET_MS, WEEKLY_RULES, weekStartMs } from "./weeklyCalendar.js";
import weekRulesCopy from "../copy/weekRules.js";
// 12-b (RULES_MARK 24): 「조건을 단다」's band, this page's, read from the switches alone (rulesSwitch.js) so this chunk stays without nextTableRules.js (rules-mark24.test.mjs holds the two together).
import { marksOnByDefault } from "./rulesSwitch.js";
import {
  ALL_ACT_TWIST_RULES, CLIMB_CHIPS, HEARING_CHIPS, HEARING_CLOCK, HEARING_STAKE_CUT, LATE_BILL_CHIPS, MERGER_TOP_SHIFT, MERGER_CHIPS, MERGER_SHIFT, PASSED_DOWN_HARM, SCATTER_CHIPS, SCATTER_SPREAD,
  SIGN_NAME_CHIPS, SIGN_NAME_WALL, SIGN_NAME_WALL_HIGH, SIGN_NAME_WALL_LOW, SIGN_TERMS_CHIPS, SIGN_TERMS_WALL, SIGN_TERMS_WALL_TWENTY_FOUR, TRAINED_ABOVE, TRAINED_BELOW,
} from "./actTwists.js";
import { HEAT_DEBT_GAUGE, INSURANCE_SHARE, LOCK_DRAG } from "./tableRules.js";
import { fill } from "../locale.js";

// The calendar and the week arithmetic are a module of their own, so the
// start screen can ask whether there is anything to say without the
// catalogue's words in the entry chunk (components/WeeklyRuleNotice.jsx).
export { isoWeekKey, KST_OFFSET_MS, WEEKLY_RULES, weekStartMs };

export const WEEKLY_NOTICE_DAYS = 7;
/** A rule id is stored on the run and checked by the server: at most this long. */
export const WEEK_RULE_ID_MAX = 32;

/**
 * The devices a week may switch on. B3's AUDIT and B2's CASCADE were the two
 * (B3 decision 8, widened by B2 decision 11) until RULES_MARK 3 made them
 * rules of the table (tableUnlocks.js); the list was kept, empty, for the next
 * device a week tries out first (the rule switch's question 2, user
 * 2026-10-20). B4's idle money (`erosion`, IDLE MONEY below) and the
 * market shock (`shock`, MARKET SHOCK below) are those devices.
 * A device a rule names outside it is not on.
 */
export const WEEK_RULE_DEVICES = Object.freeze(["erosion", "shock"]);

/**
 * NEAR WALL: how much closer the wall's band stands. 17-a (게임성 17차, the
 * user's Q17-1b (1) of 2026-12-04): 2, for a season that took the week's rule
 * from `WALL_WEEK_FROM` on (its stamp, `weekEdition`). On 4 (and CRISIS WEEK's
 * 3) the week's least ending stood at 2.3~2.5% and no door moved it; on 2 with
 * the harm door at 14 (seasonStanding.js `harmGateFor`) every ending stands at
 * 5.2% or more on both seeds (메모-20261204 17차-측정.md 2절).
 */
export const NEAR_WALL_SHIFT = 2;
/** What NEAR WALL moved until then: a season stamped before the second edition keeps it to its end, and 사건 11 (caseRules.js) keeps it. */
export const NEAR_WALL_SHIFT_FIRST = 4;
/** HEAVY FRACTURE: what FRACTURE bills the cracked axis that week. */
const HEAVY_FRACTURE_RATE = 1.75;
/**
 * SHORT CLOCK (E-9 (c), 사용자 확인 후보): every board's clock this many
 * seconds shorter, and every card's chips this many times more. Both are laid
 * over what the board already has (relics and marks move both), never put in
 * its place: `secondsShift` adds, `chipsFactor` multiplies, and
 * `normalizeSchema` clamps the result (12-60 seconds, chips 0.25-4).
 */
export const SHORT_CLOCK_SECONDS = 8;
export const SHORT_CLOCK_CHIPS = 1.25;
/**
 * CRISIS WEEK (B10, 금융 소재 기획 (c) c1, 결정 Q4 (1)): the wall's band this
 * much closer and every card's chips this many times more, at once. Two
 * numbers the schema already has (`wallShift`, `chipsFactor`), no new engine
 * code: a market that shakes asks for the numbers sooner and pays more for
 * them. Draft numbers until 결정 T's results are read.
 */
export const CRISIS_WALL_SHIFT = 2;
/** CRISIS WEEK's wall until 17-a: 2026-W49's seasons keep it to their end, and 사건 16 (caseRules.js) keeps it. */
export const CRISIS_WALL_SHIFT_FIRST = 3;
export const CRISIS_CHIPS = 1.2;

/**
 * 17-a: the two rules that pull the wall in have a second edition of their
 * numbers. A week's rule is not a number of the table's mark: the season
 * carries the rule's id alone and the page reads the numbers, so a number
 * changed in place would move every season already stamped with the id (and
 * 2026-W49's board, in progress, would hold seasons of two walls: 이벤트 주
 * 운영 4장). So the season says which numbers it took: one that starts under
 * the rule from `WALL_WEEK_FROM`'s Monday 00:00 KST on is stamped
 * `weekEdition` `WALL_WEEK_EDITION` (state/runState.js, as `weekRule` is; it
 * rides on every case row, gauntletEngine.js `createRunSummary`); one without
 * the stamp -- every season before it, 2026-W46's and W49's -- is dealt
 * `WALL_WEEK_FIRST`. No new RULES_MARK: an ordinary season's table does not
 * move (사건 11 and 16 play the first numbers as before), and no migration:
 * the server's `weekly_rules` holds the week and the id.
 *
 * 18-a (the user's Q18-a (1) of 2026-12-04): a third edition, on a season of
 * ANY rule of the week that starts from `WEEK_SIGN_FROM`'s Monday 00:00 KST
 * on -- the one whose season is asked 8막's signature (caseRules.js
 * `caseRuleFor`: its weight on the ending only, the board the week's own). It
 * was to share the second edition's number and Monday, but did not reach the
 * page before 2026-W50 began, so it has a number of its own and the week
 * after: a season begun in 2026-W50 (SHORT CLOCK, no stamp; a wall rule's
 * would be stamped 2) is asked no signature to its end. The editions stack: a
 * wall rule's season stamped 3 has the wall at 2, the door at 14 and the
 * signature (`playsWallWeek` reads 2 or more); another rule's has the
 * signature alone (`playsWallWeek` and seasonStanding.js `readCollapseTally`
 * ask the rule's id as well).
 */
export const WALL_WEEK_EDITION = 2;
export const WALL_WEEK_FROM = "2026-W50";
/** 18-a: the edition from which a season of any rule of the week is asked 8막's signature, and the week it starts with (caseRules.js WEEK_SIGN_EDITION; a unit test holds the two together). */
export const WEEK_SIGN_EDITION = 3;
export const WEEK_SIGN_FROM = "2026-W51";
export const WALL_WEEK_FIRST = Object.freeze({
  "near-wall": Object.freeze({ wallShift: -NEAR_WALL_SHIFT_FIRST }),
  "crisis-week": Object.freeze({ wallShift: -CRISIS_WALL_SHIFT_FIRST, chipsFactor: CRISIS_CHIPS }),
});
/** Whether `id` is one of the two rules that pull the wall in. */
export const isWallWeekRule = (id) => typeof id === "string" && Object.hasOwn(WALL_WEEK_FIRST, id);
/** The edition a season starting at `ms` under the week's rule `id` is stamped with: 3 for any rule from `WEEK_SIGN_FROM` on, 2 for a wall rule from `WALL_WEEK_FROM` on, or null (no rule of the week, or a week before). */
export function weekEditionAt(ms, id) {
  if (!normalizeWeekRuleId(id)) return null;
  if (Number(ms) >= weekStartMs(WEEK_SIGN_FROM)) return WEEK_SIGN_EDITION;
  return isWallWeekRule(id) && Number(ms) >= weekStartMs(WALL_WEEK_FROM) ? WALL_WEEK_EDITION : null;
}
/** What a saved stamp is under the rule `id`: an edition that rule can have been stamped with, or null. */
export const normalizeWeekEdition = (value, id) => (id && value === WEEK_SIGN_EDITION ? WEEK_SIGN_EDITION : isWallWeekRule(id) && value === WALL_WEEK_EDITION ? WALL_WEEK_EDITION : null);
/** Whether a run (or a case summary's `gauntlet`) plays a wall rule's second edition: the wall 2 closer, the harm door at 14. */
export const playsWallWeek = (run) => isWallWeekRule(run?.weekRule) && Number(run?.weekEdition) >= WALL_WEEK_EDITION;

/**
 * IDLE MONEY (B4, 「가만히 있으면 돈의 가치가 줄어듦」, 개선 포인트 2026-11-13): each
 * time a case closes, this many hundredths of what the vault held through it
 * -- what was not spent at the drafts -- are gone, before the case's own pot
 * is banked (gauntletEngine.js `getIdleErosion`). A device (`erosion`), not a
 * number of the board: nothing on the table moves, the vault does. Booked
 * once, 2027-W19 (migration 20261121000000, 초안); draft number until the
 * user picks one of the measured candidates (check:endings with
 * WEEK_RULE=idle-erosion), at the latest before that week starts.
 * Measured 2026-11-13 (the draft-spend rows, 80 paired seasons), a player who
 * never pays: vault a case 13,965 without the week, 10,855 at 1, 8,675 at 2,
 * 7,134 at 3, 6,046 at 4; the endings the same at every one.
 */
export const IDLE_EROSION_PERCENT = 2;

/**
 * MARKET SHOCK (금융 소재 기획 2026-11-13 (c) c2, 「충격 카드」): once a case, in
 * the middle of it, the market moves. The window that settles the case's
 * `MARKET_SHOCK_BOARD - 1`th board (0 = the board a case opens on) deals the
 * next one SHOCK: its wall band `MARKET_SHOCK_WALL` closer, told before it
 * opens like every next-board rule, and the pot the case has stacked so far
 * moves by up to `MARKET_SHOCK_WOBBLE` hundredths, up or down, drawn from the
 * window's seed (gauntletEngine.js `drawShockSwing`). A device (`shock`), not
 * a number of every board. Booked once, 2027-W25 (migration 20261121000000,
 * 초안); draft numbers until the user picks one of the measured candidates
 * (check:pressure and check:endings with WEEK_RULE=market-shock), at the
 * latest before that week starts.
 */
export const MARKET_SHOCK_BOARD = 3;
export const MARKET_SHOCK_WALL = 4;
export const MARKET_SHOCK_WOBBLE = 20;

/**
 * The audit's numbers 2026-W47's line was written with (B3's set B, 40 / 4 /
 * one in four). The table's own are auditRisk.js's since RULES_MARK 3; these
 * stay the ones that week showed, so the week's line does not move with a
 * tuned table, and this chunk does not import that one.
 */
const W47_AUDIT = Object.freeze({ heat: 40, limit: 4, share: 4 });

/**
 * A rule's words in the page's language (src/copy/weekRules.js), its numbers
 * filled in from the constants above: the audit's line and the links', which
 * 2026-W47's line has. Read when asked, so a rule read after the page's
 * language arrived is in it.
 */
function ruleValues(first = false) {
  const { auditLine, cascadeLine, termsLines } = weekRulesCopy;
  const audit = fill(auditLine, W47_AUDIT);
  // 8막's 「조건을 단다」: from 24 the band stays (SIGN_TERMS_WALL_TWENTY_FOUR 0), so its line says only the chips.
  const termsWall = marksOnByDefault(24) ? SIGN_TERMS_WALL_TWENTY_FOUR : SIGN_TERMS_WALL;
  const termsLine = fill(termsWall ? termsLines.wall : termsLines.keep, { termsWall, termsChips: SIGN_TERMS_CHIPS });
  return { shift: first ? NEAR_WALL_SHIFT_FIRST : NEAR_WALL_SHIFT, rate: HEAVY_FRACTURE_RATE, seconds: SHORT_CLOCK_SECONDS, chips: SHORT_CLOCK_CHIPS, crisisShift: first ? CRISIS_WALL_SHIFT_FIRST : CRISIS_WALL_SHIFT, crisisChips: CRISIS_CHIPS, erosion: IDLE_EROSION_PERCENT, shockBoard: MARKET_SHOCK_BOARD + 1, shockWall: MARKET_SHOCK_WALL, shockSwing: MARKET_SHOCK_WOBBLE, audit, cascade: cascadeLine, mergerChips: MERGER_CHIPS, mergerShift: MERGER_SHIFT, spread: SCATTER_SPREAD, scatterChips: SCATTER_CHIPS, hearingCut: Math.round((1 - HEARING_CLOCK) * 100), hearingChips: HEARING_CHIPS,
    // G5's acts 1, 2, 4, 6 and 8 (actTwists.js).
    downShare: INSURANCE_SHARE, downHarm: PASSED_DOWN_HARM, billHeat: HEAT_DEBT_GAUGE, billChips: LATE_BILL_CHIPS, mergerTop: MERGER_TOP_SHIFT,
    trainedBelow: TRAINED_BELOW, trainedAbove: TRAINED_ABOVE, nameChips: SIGN_NAME_CHIPS, nameWall: SIGN_NAME_WALL, nameWallLow: SIGN_NAME_WALL_LOW, nameWallHigh: SIGN_NAME_WALL_HIGH, lockDrag: LOCK_DRAG, termsLine };
}
function ruleWords(id, first = false) {
  const { title, text, world } = weekRulesCopy.rules[id];
  const values = ruleValues(first);
  return world ? { title, text: fill(text, values), world } : { title, text: fill(text, values) };
}

/**
 * The rules a week can carry, by id. `schema` is relative for the wall
 * (`wallShift`, negative = closer), the clock (`secondsShift`) and the chips
 * (`chipsFactor`), and absolute for the rest.
 *
 * `world` is the rule's one line inside the story (E-9 (b)): what the group
 * did this week that the table feels. The start screen and the briefing's
 * panel print it before the rule. The event weeks' three have one each
 * (사용자 확인 후보 문구); the test weeks' devices do not need one.
 */
export const WEEK_RULE_CATALOGUE = Object.freeze({
  "near-wall": Object.freeze({
    label: "NEAR WALL",
    ...ruleWords("near-wall"),
    schema: Object.freeze({ wallShift: -NEAR_WALL_SHIFT }),
  }),
  "heavy-fracture": Object.freeze({
    label: "HEAVY FRACTURE",
    ...ruleWords("heavy-fracture"),
    schema: Object.freeze({ fractureRate: HEAVY_FRACTURE_RATE }),
  }),
  // E-9 (c): the third event rule, two numbers normalizeSchema clamps at once.
  "short-clock": Object.freeze({
    label: "SHORT CLOCK",
    ...ruleWords("short-clock"),
    schema: Object.freeze({ secondsShift: -SHORT_CLOCK_SECONDS, chipsFactor: SHORT_CLOCK_CHIPS }),
  }),
  // B10: the crisis week, the wall and the chips at once. In the catalogue
  // before any week names it; its first week comes with its migration
  // (supabase/migrations/*_weekly_rule_crisis_week.sql.draft until then).
  "crisis-week": Object.freeze({
    label: "CRISIS WEEK",
    ...ruleWords("crisis-week"),
    schema: Object.freeze({ wallShift: -CRISIS_WALL_SHIFT, chipsFactor: CRISIS_CHIPS }),
  }),
  // B4: idle money loses value, a case at a time. Its week, 2027-W19, comes
  // with its migration (20261121000000), as crisis-week's did.
  "idle-erosion": Object.freeze({
    label: "IDLE MONEY",
    ...ruleWords("idle-erosion"),
    rules: Object.freeze(["erosion"]),
  }),
  // c2: the market shock, once a case. Its week, 2027-W25, comes with its
  // migration (20261121000000), as crisis-week's did.
  "market-shock": Object.freeze({
    label: "MARKET SHOCK",
    ...ruleWords("market-shock"),
    rules: Object.freeze(["shock"]),
  }),
  // The test week, 2026-W47 (user, 2026-10-21; moved from W44 on 10-22,
  // 11-16 to 11-22): both devices at once, which RULES_MARK 3 then made rules
  // of the table from 프롤로그 04. A week gone by, kept because the calendar
  // and the server's weekly_rules name it and a season begun in it carries the
  // stamp; its line is the one that week showed (`W47_AUDIT` above; the
  // table's numbers are auditRisk.js's and cascadeRisk.js's now), and `rules`
  // is what it switched on, which nothing switches any more
  // (`WEEK_RULE_DEVICES` is empty; the table record reads it, auditRisk.js).
  "audit-cascade": Object.freeze({
    label: "AUDIT & CASCADE",
    ...ruleWords("audit-cascade"),
    rules: Object.freeze(["audit", "cascade"]),
  }),
});

/** The catalogue entry for an id, or null. `first` (17-a): a wall rule with the numbers of its first edition, as a season without the stamp plays it. */
export function getWeekRule(id, { first = false } = {}) {
  if (typeof id !== "string" || !Object.hasOwn(WEEK_RULE_CATALOGUE, id)) return null;
  const old = first && isWallWeekRule(id);
  return { id, ...WEEK_RULE_CATALOGUE[id], ...(old ? { schema: WALL_WEEK_FIRST[id] } : null), ...ruleWords(id, old) };
}

/**
 * A case's own rule (caseRules.js, N26) as its briefing prints it: the
 * catalogue's entry for `id`, with the line the case says in place of the
 * week's (src/copy/weekRules.js `caseRules`, 「이번 사건은」 where a week says
 * 「이번 주는」) and its line in the story. Null for a rule the catalogue does
 * not have and for a case with no words.
 *
 * `hearingCut` (RULES_MARK 21, 11-f): the season plays the hearing's shorter
 * stake clock, so 청문회's line says so (`stakeLine`); a season begun before
 * 21 reads the line as it was.
 *
 * `climb` (RULES_MARK 26, 13-e): the season plays 6막·7막·8막's climbing chips
 * (actTwists.js `CLIMB_CHIPS`), so 청문회 says its x1.3 and 진술 고정·실명 서명
 * say theirs (`climbLine`); a season begun before 26 reads them as they were.
 */
export function getCaseRule(caseId, id, { hearingCut = false, climb = false } = {}) {
  const twist = getActTwist(id);
  // 17-a: a case's own NEAR WALL or CRISIS WEEK (사건 11, 16) keeps the first edition's numbers.
  const rule = getWeekRule(id, { first: true }) ?? twist;
  // An act's twist (G5) says its own line in every case of the act.
  const words = typeof caseId === "string" && Object.hasOwn(weekRulesCopy.caseRules ?? {}, caseId) ? weekRulesCopy.caseRules[caseId] : twist && typeof caseId === "string" ? weekRulesCopy.actTwists[id] : null;
  if (!rule || !words) return null;
  const stake = hearingCut && id === "hearing" && words.stakeLine ? ` ${fill(words.stakeLine, { cut: HEARING_STAKE_CUT })}` : "";
  const climbs = climb && Object.hasOwn(CLIMB_CHIPS, id);
  const values = climbs && id === "hearing" ? { ...ruleValues(), hearingChips: CLIMB_CHIPS.hearing } : ruleValues(isWallWeekRule(id));
  const rise = climbs && words.climbLine ? ` ${fill(words.climbLine, { climb: CLIMB_CHIPS[id] })}` : "";
  return { ...rule, title: words.title ?? rule.title, text: `${fill(words.text, values)}${stake}${rise}`, world: words.world };
}

/**
 * An act's twist (actTwists.js, G5) as a catalogue entry: its numbers and its
 * words (src/copy/weekRules.js `actTwists`). Not a week's rule -- no week can
 * carry one, so `normalizeWeekRuleId` does not know it -- only a case's.
 */
export function getActTwist(id) {
  if (typeof id !== "string" || !Object.hasOwn(ALL_ACT_TWIST_RULES, id)) return null;
  const { title, text, world } = weekRulesCopy.actTwists[id];
  return { id, ...ALL_ACT_TWIST_RULES[id], title, text: fill(text, ruleValues()), world };
}

/** What a saved stamp is: a known id, or null. */
export function normalizeWeekRuleId(value) {
  return getWeekRule(value) ? value : null;
}

/** The week's rule at a moment, with its week key; null in a week without one. */
export function weekRuleAt(ms, calendar = WEEKLY_RULES) {
  const week = isoWeekKey(ms);
  const entry = week ? calendar.find((item) => item.week === week) : null;
  // 17-a: a week before `WALL_WEEK_FROM` (2026-W49's CRISIS WEEK) says the numbers its seasons play.
  const rule = entry ? getWeekRule(entry.id, { first: !weekEditionAt(ms, entry.id) }) : null;
  return rule ? { ...rule, week } : null;
}

/** The rule of the week after the one at `ms`, for the notice "다음 주의 규칙". */
export function nextWeekRuleAt(ms, calendar = WEEKLY_RULES) {
  return Number.isFinite(Number(ms)) ? weekRuleAt(Number(ms) + 7 * DAY_MS, calendar) : null;
}

/**
 * The week boards the ranking screen offers beside the ordinary one: this
 * week's rule first, then last week's (`last: true`) for the seven days after
 * it ends, so a season started in a rule week and finished after Monday 00:00
 * KST can still be seen on its board. The server keeps every week's rows
 * (public_rankings is filtered by week only by the caller), so the board is
 * there to read; only the switch to it was missing. Empty in a week with
 * neither.
 */
export function weekBoardsAt(ms, calendar = WEEKLY_RULES) {
  return [0, 1].flatMap((back) => {
    const rule = weekRuleAt(Number(ms) - back * 7 * DAY_MS, calendar);
    return rule ? [{ week: rule.week, rule: rule.id, label: rule.label, last: back === 1 }] : [];
  });
}

/**
 * The id a season takes when it starts: the week's rule unless the player
 * turned it down (D2) or the season is played in story mode, which is outside
 * every ranking already.
 *
 * A device's first season (`firstSeason`, no season finished yet) takes it
 * only when the player asked for it (`takenUp`, E-8, 결정 Q6 b (1)): the
 * event is for the analyst who came back. From the second season on it is on
 * unless turned down, as before (state/weeklyRuleChoice.js reads the device).
 */
export function pickSeasonWeekRule(ms, { declined = false, story = false, firstSeason = false, takenUp = false, calendar = WEEKLY_RULES } = {}) {
  if (story === true) return null;
  if (firstSeason === true ? takenUp !== true : declined === true) return null;
  return weekRuleAt(ms, calendar)?.id ?? null;
}

/**
 * The numbers a rule moves on a board, before clamping: the caller hands the
 * result to `normalizeSchema` (the engine; this module does not import it).
 */
export function weekRuleOverlay(id, schema, moves = null) {
  // 17-a: `moves` is also a wall rule's first edition (`WALL_WEEK_FIRST`), for 사건 11 and 16 and a season without the second edition's stamp.
  // `moves`: what the case chose under a twist that asks (G5 8막 실명 서명, actTwists.js `SIGN_WAYS`).
  // The numbers only: no words are filled on this path, which every board dealt walks.
  const own = (table) => (typeof id === "string" && Object.hasOwn(table, id) ? table[id].schema : undefined);
  const numbers = moves ?? own(WEEK_RULE_CATALOGUE) ?? own(ALL_ACT_TWIST_RULES);
  if (!numbers || !schema) return null;
  const overlay = {};
  for (const [key, value] of Object.entries(numbers)) {
    if (key === "wallShift") {
      overlay.wallMin = Number(schema.wallMin) + value;
      overlay.wallMax = Number(schema.wallMax) + value;
    } else if (key === "wallTopShift") {
      // G20's 합병 (RULES_MARK 8): only the band's top end moves.
      overlay.wallMax = Number(schema.wallMax) + value;
    } else if (key === "wallSpread") {
      // G5's 흩어진 자리: the band wider on both sides.
      overlay.wallMin = Number(schema.wallMin) - value;
      overlay.wallMax = Number(schema.wallMax) + value;
    } else if (key === "secondsShift") {
      overlay.seconds = Number(schema.seconds) + value;
    } else if (key === "secondsFactor") {
      // G5's 청문회: the clock a share of itself.
      overlay.seconds = Number(schema.seconds) * value;
    } else if (key === "chipsFactor") {
      overlay.chipsScale = Number(schema.chipsScale) * value;
    } else {
      overlay[key] = value;
    }
  }
  return overlay;
}

/** Whether the rule `id` switches on `device`, which has to be one `WEEK_RULE_DEVICES` allows. */
export function weekRuleHasDevice(id, device) {
  return WEEK_RULE_DEVICES.includes(device) && Boolean(getWeekRule(id)?.rules?.includes(device));
}
