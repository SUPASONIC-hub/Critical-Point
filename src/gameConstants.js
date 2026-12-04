// RULES_MARK 13's switch from the switches alone: nextTableRules.js stays out of the first paint.
import { marksOnByDefault } from "./gauntlet/rulesSwitch.js";

export const initialResources = {
  time: 72,
  capital: 100,
  trust: 50,
  legitimacy: 50,
  humanCost: 0,
  fatigue: 10,
};

/** One clamp for the rules, the risk readout and the table: `riskLogic.js` and the engine each kept their own. */
export const clamp = (value, min = 0, max = 100) => Math.min(max, Math.max(min, value));

/** A whole number with thousands separators. */
export function formatNumber(value) {
  return Math.round(Number(value) || 0).toLocaleString("en-US");
}

/**
 * Money as every pot, vault, purse and ledger line prints it: dollars, in every
 * language, because KD is a global financial group (2026-11-13, user). The
 * number itself is unchanged; only the sign is added.
 */
export const MONEY_SIGN = "$";
export function formatMoney(value) {
  return `${MONEY_SIGN}${formatNumber(value)}`;
}

/** Korean reads "$12,345" as "…달러", so the particle follows 달러, not the last digit. */
export const MONEY_READ_AS = "달러";

/**
 * The two resources where a rising number is the loss. Colour, arrows and the
 * balance guardrail all read direction from here rather than from the sign.
 */
export const costWhenRising = new Set(["humanCost", "fatigue"]);

/**
 * Which way an effect leans: toward the people in the scene (1: trust gained,
 * harm spared) or toward the position being held (-1: capital and time), and
 * 0 for a tie. The story's own axis -- the report's 일관성 score reads every
 * decision by it (gameLogic.js) -- and, since C-3 (2026-10-25), the axis the
 * logic streak is held on (gauntlet/logicStreak.js): one function, so the two
 * never read the same card two ways.
 */
export function getEffectLean(effect = {}) {
  const people = (effect?.trust ?? 0) - (effect?.humanCost ?? 0);
  const position = (effect?.capital ?? 0) + (effect?.time ?? 0);
  if (people === position) return 0;
  return people > position ? 1 : -1;
}

/**
 * Every surface that summarises an effect has to answer the same question:
 * was this good for the player? Reading the sign gets it backwards on the two
 * resources above, so the four places that print an effect -- the choice chips,
 * the trade-off line above them, the reveal's opened/closed columns and the
 * result ledger -- all ask here instead of comparing to zero themselves.
 */
export function isResourceGain(key, value) {
  return costWhenRising.has(key) ? value < 0 : value > 0;
}

/**
 * Effect objects are written in whatever order the author typed them, so the
 * first entry is not the one worth naming. Sorting by size lets a sentence name
 * the resource that actually moved.
 */
export function byEffectWeight([, a], [, b]) {
  return Math.abs(b) - Math.abs(a);
}

export const triggerLabels = {
  protection: "보호",
  injustice: "부당함",
  // The grudge. 사건 08 runs on it the way 사건 09 runs on affection: the season's
  // claim is that both wake the same obsessive thinking and aim it differently.
  revenge: "복수",
  responsibility: "책임",
  competition: "경쟁",
  reward: "보상",
  curiosity: "호기심",
  order: "질서",
  trust: "신뢰",
  affection: "애정",
  recognition: "인정",
  fear: "공포",
  system: "시스템",
  helplessness: "무력감",
  selfAwareness: "자기 인식",
  manipulation: "조종",
  choice: "선택",
};

export const cognitionLabels = {
  persistence: "끝까지 버티기",
  inference: "꼼꼼히 확인하기",
  reframing: "판 바꾸기",
  risk: "위험 다루기",
};

/**
 * The ending's gates a player is told about: the report's failure advice and
 * the season goals quote these rather than numbers of their own. The rest of
 * the ruling's gates live beside `getEndingVariant`. Placed against the
 * season `npm run report:endings` replays (55 cases, about 490 windows).
 */
export const ENDING_GATES = Object.freeze({
  // Collapse is harm: the mean human cost a case closed on (season p50 about 6;
  // spending people for position closes near 25, putting them first at 0) --
  // G47 (RULES_MARK 13): 13 a case, with a table cashed at ×32 or more taking half its scene's harm.
  collapseHarmPerCase: marksOnByDefault(13) ? 13 : 20, // 13: nextTableRules.js COLLAPSE_HARM_THIRTEEN
  // 17-a (the user's Q17-1b (1) of 2026-12-04): 14 for a season under the second edition of a rule of the week that pulls
  // the wall in (NEAR WALL, CRISIS WEEK; weeklyRules.js `playsWallWeek`): with the wall 2 closer every ending stands at 5% or more.
  collapseHarmWallWeek: marksOnByDefault(13) ? 14 : 20,
  // -- or overreach people paid for: a fifth of the windows busted (about the
  // season's p85) while cases still closed on half that harm.
  collapseBustRate: 0.2,
  collapseOverreachHarm: 10,
  // -- or, 15-a (RULES_MARK 30), a season played blind: this share of its boards
  // busted, whatever its harm. Null before 30 (no such door).
  collapseRecklessRate: marksOnByDefault(30) ? 0.4 : null, // nextTableRules.js RECKLESS_BUST_RATE_THIRTY
  // -- and, Q16-2c (the user's (1) of 2026-12-03), on a season begun under a rule
  // of the week, this higher share: the week's rule stands in for the case rules
  // and pulls the wall in, so a hand that does not listen busts more often.
  collapseRecklessWeekRate: marksOnByDefault(30) ? 0.5 : null, // nextTableRules.js RECKLESS_BUST_RATE_WEEK
  // The record endings ask for nine in ten of the cases' records (p10 is about 0.93).
  clueRate: 0.9,
  // OPEN OVERSIGHT's trust, on the season's mean closing value (p50 77).
  oversightTrust: 85,
});
