/**
 * The table's numbers, written down once.
 *
 * Every one of these was a literal in `buildNextSchema` or `applyRelics` and
 * the same literal again in the sentence that tells the player about it
 * (`MUTATIONS`, `RELICS`). Tuning a rule meant editing the rule and then
 * remembering which copy quoted it. The rule and its sentence read from here.
 *
 * A leaf module: the engine and the relic catalogue both import it, and the
 * engine imports the catalogue.
 */

/** The heat at which a COLD FEET seal opens, before LOCKPICK. */
export const SEAL_BREAK_GAUGE = 30;
/** What FRACTURE bills the cracked axis, before SPLINT. */
export const FRACTURE_RATE = 1.5;

/** BLACKOUT: how much closer a bust pulls the wall's band. */
export const BLACKOUT_WALL_SHIFT = 6;
/** AFTERSHOCK: the heat a board opens on after a bust. */
export const AFTERSHOCK_START = 22;
/** SILENCE: the clock a timed-out window leaves the next one. */
export const SILENCE_SECONDS = 30;
/** HEAT DEBT: the heat a cash has to reach, the share of it carried in, and the clock it costs. */
export const HEAT_DEBT_GAUGE = 60;
export const HEAT_DEBT_SHARE = 3;
export const HEAT_DEBT_SECONDS = 12;
/** The two heats the rules read, marked on the gauge: a seal breaks at 30, HEAT DEBT starts at 60. */
export const GAUGE_MARKS = [SEAL_BREAK_GAUGE, HEAT_DEBT_GAUGE];

/** The decision window's clock on a plain board, in seconds, before the stake takes any. */
export const WINDOW_SECONDS = 45;
/** The stake's three layers, 25 / 45 / 65 (stakeLayers.js, a leaf the score shares). */
export { STAKE_LAYER_GAUGES } from "./stakeLayers.js";
/**
 * The stake clock (개선 포인트 B5, 2026-11-05, the user's answer 1): the
 * window loses this many seconds at each of the stake's two upper tiers -- a
 * plain board's 45 is 40 with the pot worth losing and 35 with it inside the
 * band -- and no board is cut below the shortest clock `normalizeSchema`
 * allows. Shown as-is on the clock: nothing runs faster than it reads.
 */
export const STAKE_CLOCK_CUT = 5;
export const STAKE_CLOCK_FLOOR = 12;
/** A cash at this multiplier or better builds the chain; this many in a row OVERCLOCK the board. */
export const HOT_CASH_MULTIPLIER = 4;
export const OVERCLOCK_STREAK = 2;
export const OVERCLOCK_CHIPS = 2;
/**
 * How much wider an OVERCLOCK board's push is (`stepMin`, `stepMax`): 7~15
 * becomes 11~21. N18 tried +4/+5 (11~20, 2026-11-17) to keep a bet in 사건
 * 01 to 03 once AFTERSHOCK moved to 사건 04. Merged with RULES_MARK 7 that
 * failed check:pressure (a pressed EXPOSE +8.3% against its 6%, the tools'
 * spread x1.142 under x1.15), while +4/+6 holds every line there with heat 50
 * still the best blind policy in 사건 01 to 03, so the owner chose +4/+6 on
 * 2026-11-23. FRONT PAGE takes back about half of it (FRONT_PAGE_STEP).
 */
export const OVERCLOCK_STEP = Object.freeze([4, 6]);
export const COLD_FEET_CHIPS = 0.6;
/** What a charged stance carries into the next board. */
export const STRIKE_WAKE_CHIPS = 1.25;
export const STEADY_LINE_COOL = 8;
export const STEADY_LINE_SECONDS = 4;
export const STEADY_LINE_WALL = 3;

/**
 * What each step of the streak adds to the pot, and where that stops: x1.6 at
 * a streak of 10. Until 2026-10-16 it stopped at x1.5 (a streak of 8), 6.4
 * points of heat where the smallest push is 7.
 */
export const LOGIC_RATE = 0.0625;
export const LOGIC_CAP = 0.6;
/**
 * 11-a (RULES_MARK 20, the user's 「1」 of 2026-12-02): a streak built only by
 * holding one direction stops here (x1.3, a streak of 5); only a streak with a
 * change of direction that answered the pressure in it (`advanceLogic`'s
 * "switch") goes on to `LOGIC_CAP` (nextTableRules.js `getLogicCapFor`).
 */
export const LOGIC_HELD_CAP = 0.3;
/** A direction (사람 or 자리, logicStreak.js) held this many windows in a row starts to grow the streak. */
export const LOGIC_HOLD = 3;
/** The table clock one LOCK press costs. */
export const LOCK_PRESS_SECONDS = 1.5;
/**
 * G18 LOCK 충전 비용 (RULES_MARK 7, nextTableRules.js `isMarkSevenOn`): on a
 * board with a short clock (SHORT CLOCK, a week's or 사건 09's, and 7막 청문회:
 * the schema's `lockDrag`) a LOCK press takes LOCK_DRAG times LOCK_PRESS_SECONDS.
 * Only there, for now: LOCK is the table's centre (게임성 개선점 G18's risk), so
 * the rest of the season charges as before.
 */
export const LOCK_DRAG = 1.15;
/** The rules whose boards carry the drag (gauntletEngine.js `getWeekBoard`): a week's or 사건 09's SHORT CLOCK, and 7막's hearing. */
export const LOCK_DRAG_RULES = Object.freeze(["short-clock", "hearing"]);
/**
 * SCOUT (B1, 11일차 초안): what one look at the wall costs on the table clock,
 * once a window, and how far the band it draws reaches -- a band
 * `2 * SCOUT_REACH` wide that holds the wall at a seeded place inside it, cut
 * to the board's own band. Measured in check:pressure ("scout" rows).
 */
export const SCOUT_SECONDS = 3;
export const SCOUT_REACH = 10;
/**
 * B1 (사용자 결정 11-05 (1)): what the look costs in 믿음 (trust), on top of
 * the clock. Billed when the window settles (`applyGauntletEffect`): never
 * multiplied by the heat, never fractured, and kept on a bust like every
 * other cost. The stage and the bots do not look with less than this.
 */
export const SCOUT_TRUST = 1;
/**
 * B1's next step (2026-11-18): a second look on the same window narrows the
 * band it drew to `2 * SCOUT_NARROW_REACH` (20 to 14), still holding the wall
 * at a seeded place inside it and inside the first band. It costs this much
 * more 믿음 and the same clock (SCOUT_SECONDS): the closer the read, the
 * dearer. Once a window, after the first look. Measured in check:pressure
 * ("scout narrow") and check:endings ("Scout spend", `narrow`).
 */
export const SCOUT_NARROW_REACH = 7;
export const SCOUT_NARROW_TRUST = 2;

/** METRONOME: how many windows after the pressure rose a change of type still counts as a switch. */
export const METRONOME_REACH = 2;
export const COLD_BLOOD_START = 11;
export const HEAT_SINK_SHARE = 6;
export const HEAT_SINK_SECONDS = 6;
/** INSURANCE leaves one part in this many of the pot. */
export const INSURANCE_SHARE = 3;
export const KINETIC_GRIP_CHIPS = 1.08;
/**
 * The five tools of C-7 (2026-10-25), in the place of LOCKPICK, SPLINT, HIGH
 * ROLLER, STEADY ANCHOR and GLASS LENS, which check:pressure measured lifting
 * the best heartbeat play by -1.8% to +0.1%. CARBON COPY takes this much of
 * BLACKOUT's pull back; FRONT PAGE takes this much of OVERCLOCK's wider push
 * back (`stepMin`, `stepMax`). FIELD NOTES holds a type one window shorter
 * (`LOGIC_HOLD - 1`), TESTIMONY leaves one part in this many of the pot when
 * the clock runs a window out, and AUDIT CONTACT's slack is the audit's own
 * (auditRisk.js).
 */
export const CARBON_COPY_HOLD = 3;
export const TESTIMONY_SHARE = 2;
export const FRONT_PAGE_STEP = Object.freeze([2, 3]);

/**
 * 「숨 고르기」 (C-7): passing on a draft that offered something. The case's
 * first board -- the one the draft holds the clock of -- is dealt again with
 * this much more clock and its wall's band this much further. Once a draft,
 * and only on that board: the board after it is dealt from what happened on it.
 */
export const BREATHER_SECONDS = 10;
export const BREATHER_WALL = 3;

/**
 * 「고점 판」 (C-10, 2026-10-25): every board of an act's last case
 * (`PEAK_CASES`, tableUnlocks.js) is dealt with the wall's band this much
 * closer and the chips this many times thicker.
 */
export const PEAK_WALL = 5;
export const PEAK_CHIPS = 1.25;
/**
 * The cases it is dealt in: the last of each of B-11's eight acts, 41 for act
 * 7 (whose last, 42, is a rest). Here, with its numbers, so the debug jump and
 * a replay link (state/runState.js `jumpToNode`) can lay a peak case's first
 * board without the ladder's copy (tableUnlocks.js, which reads it from here).
 */
export const PEAK_CASES = Object.freeze(["case07", "case12", "case18", "case24", "case30", "case36", "case41", "final"]);

/*
 * AUDIT's and CASCADE's numbers (B3 and B2, rules of the table since
 * RULES_MARK 3) are not here but in auditRisk.js and cascadeRisk.js, each in
 * its own chunk: imported from this module, the build split this one into a
 * chunk of its own beside the engine's and every budget around it went over
 * (check:bundle, 2026-10-21; the rule switch's question 5 measured). The
 * engine, the ladder's lines (tableUnlocks.js) and the bots read them there.
 */
