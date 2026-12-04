import { formatNumber } from "./gameConstants.js";
import { ACT_TALLY_CASES } from "./gauntlet/actCardCopy.js";
import { CASE_SEQUENCE, caseDisplayCode } from "./gameCases.js";
import { getEndingVariant, getSeasonLogic, getSeasonStrain } from "./gameLogic.js";
import { getJudgementHabit, habitCardLine } from "./judgementHabit.js";
import { nearestEnding } from "./nearestEnding.js";
import { easyResourceLabels, subjectParticle } from "./playerLanguage.js";
import { buildResultCardModel } from "./resultCardModel.js";
import { shareAddress } from "./shareLink.js";
import { cutPerCase, getSeasonStanding, readClosedCases, SEASON_STANDING_NEAR } from "./seasonStanding.js";
import { countCovers, PAY_MOST, payPriceAt } from "./gauntlet/settlementPay.js";
import { isMarkNineOn } from "./gauntlet/nextTableRules.js";
import actTallyCopy from "./copy/actTally.js";
import reportLinesCopy from "./copy/reportLines.js";
import seasonEndCopy from "./copy/seasonEnd.js";
import { fill } from "./locale.js";

/**
 * N1 막 끝 중간 결산 (owner's answer Q2 (1), 2026-11-12): at the end of 프롤로그,
 * 사건 18 and 사건 36 -- the act cards of 사건 01, 19 and 37 -- the season so
 * far on one card: 지금까지의 판단 유형, 가장 큰 판돈 and 가까운 결말, with the
 * finale's share path (ResultCardShare.jsx, resultCard.js).
 *
 * Display only. It reads the case summaries the season has already stored,
 * through the same functions the finale reads them with -- the 판단 습관
 * (judgementHabit.js), the ruling (`getEndingVariant` over `getSeasonStrain`)
 * and the nearest other ending (nearestEnding.js) -- and writes nothing: no
 * rule, score, ending or ranking moves. Like the finale's card it prints
 * nothing that says who played.
 */

/** The act cards that carry the tally (actCardCopy.js). */
export { ACT_TALLY_CASES };

/**
 * N23 (2026-11-16): the small tally on 사건 07's report, at the end of 1막
 * (actProgress.js, ActProgress.jsx), keyed like the act cards' by the case
 * the act it closes leads into.
 */
export const MINI_TALLY_CASES = Object.freeze(["case08"]);

const toCount = (value) => (Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : 0);

/** 「사건 12」 or 「프롤로그 3」, as a row of the card names a case. */
export function tallyCaseLabel(caseId) {
  const code = caseDisplayCode(caseId);
  return /^P\d+$/.test(code) ? fill(actTallyCopy.prologueNo, { n: code.slice(1) }) : fill(actTallyCopy.caseNo, { code });
}

/**
 * The season's largest pot, case by case: what one case put in the vault or
 * lost at the wall (its table record, `pushRecord`). The kept one wins a tie;
 * an earlier case wins a tie of the same kind. Null when no case moved a pot.
 */
export function readLargestStake(caseResults = {}) {
  let best = null;
  for (const [caseId, summary] of readClosedCases(caseResults)) {
    if (!summary || typeof summary !== "object" || caseId === "final") continue;
    const kept = toCount(summary.pushRecord?.potBanked);
    const lost = toCount(summary.pushRecord?.potLost);
    const pot = Math.max(kept, lost);
    if (pot > 0 && (!best || pot > best.pot)) best = { caseId, pot, kept: kept >= lost };
  }
  return best;
}

/** The nearest other ending as one line, in the report's own words for each gap. */
export function describeNearLine(nearest) {
  if (!nearest?.gaps?.length) return "";
  const { trust, legitimacy } = easyResourceLabels;
  const words = reportLinesCopy.nearest.gaps;
  const gaps = nearest.gaps.map(({ key, value }) => Object.hasOwn(words, key) && fill(words[key], {
    value,
    label: easyResourceLabels[key === "trustOver" ? "trust" : key] ?? "",
    trust,
    legitimacy,
    particle: subjectParticle(key === "pactGap" ? trust : legitimacy),
  })).filter(Boolean);
  return fill(actTallyCopy.nearLine, { ending: nearest.label, gaps: gaps.join(" · ") });
}

/**
 * 게임성 9차 9-c·9-d (12-01, the user's (1)s): the act cards of 사건 19 and 37
 * carry one more line, display only. A season whose harm a case stands at
 * SEASON_STANDING_NEAR (0.8) or more of the collapse line reads how far it is
 * from it and what the cases left may take (9-c); any other reads the nearest
 * ending's gaps as a pace over the cases left (9-d). The cases are the main
 * story's (CASE_SEQUENCE, 55): a side story is never counted (user, 12-01).
 */
export const STANDING_LINE_CASES = Object.freeze(["case19", "case37"]);
const SEASON_CASES = CASE_SEQUENCE.length;

/** What the cases left may take a case and stay under the line: cut to a tenth, never rounded up. */
export function collapseAllowance(harmTotal, gate, left) {
  if (left <= 0) return null;
  return Math.floor(((gate * SEASON_CASES - (Number(harmTotal) || 0)) * 10) / left) / 10;
}

/** 9-c: the collapse line as the act card reads it, or null under SEASON_STANDING_NEAR. */
export function readCollapseLine(caseResults = {}, { story = false } = {}) {
  const standing = getSeasonStanding({ caseResults });
  const { harm } = standing;
  const share = harm.gate > 0 ? harm.perCase / harm.gate : 0;
  if (share < SEASON_STANDING_NEAR - 1e-9) return null;
  const left = Math.max(0, SEASON_CASES - standing.casesClosed);
  const allow = collapseAllowance(harm.total, harm.gate, left);
  const paid = countCovers(caseResults);
  const covers = story || !isMarkNineOn() ? null : Math.max(0, PAY_MOST - paid);
  const nextPay = covers ? payPriceAt(paid) : null;
  const perCase = cutPerCase(harm.total, Math.max(1, standing.casesCounted));
  return { share, perCase, gate: harm.gate, over: harm.level === "over", left, allow, covers, nextPay, bust: readBustDoor(standing) };
}

/**
 * 사건 18 회복 1안 (12-02, the user's 「1」): the collapse's other door, display
 * only. At OVERREACH_HARM (10) a case or more, a season whose BUSTs reach a
 * fifth of its tables collapses even under the harm line (seasonStanding.js
 * `readCollapseGate`, cause "overreach"), so the line says how near that door
 * is. The rate is cut to a whole percent, never rounded up to the gate. Null
 * under 10 a case.
 */
export function readBustDoor(standing) {
  const door = standing?.overreach;
  if (!door || !(standing.harm.perCase >= door.harmGate)) return null;
  return {
    rate: Math.floor(door.bustRate * 100 + 1e-9),
    gate: Math.round(door.bustGate * 100),
    harmGate: door.harmGate,
    reached: door.bustLevel === "over",
  };
}

/**
 * 16-c (12-03, the user's (1)): the collapse's third door (RULES_MARK 30,
 * `getSeasonStanding().reckless`) on the act card, from SEASON_STANDING_NEAR
 * of it -- 「피해 10 이상 또는 BUST >= 0.8×R」 with `readBustDoor` above. The
 * door is the standing's own (`reckless.gate`), never a number here. Null
 * under the share, or before 30.
 */
export function readRecklessDoor(standing) {
  const door = standing?.reckless;
  if (!door?.gate || door.level === "clear") return null;
  return { rate: Math.floor(door.bustRate * 100 + 1e-9), gate: Math.round(door.gate * 100), reached: door.level === "over" };
}

/** The third door as the card prints it: its own line and the screen reader's, or (`after`) the tail put after the 10-a-case door's. */
function describeRecklessDoor(door, after) {
  const copy = actTallyCopy.collapse;
  const values = { rate: door.rate, bustGate: door.gate };
  if (after) return { tail: fill(copy.recklessAlso, values) };
  const tail = fill(door.reached ? copy.recklessShut : copy.recklessOpen, values);
  return { bust: fill(copy.bust, values) + tail, bustSpoken: fill(copy.bustSpoken, values) + tail };
}

const RESOURCE_GAPS = new Set(["trust", "legitimacy", "capital", "trustOver", "coldGap", "pactGap"]);
/**
 * 9-d: the nearest ending's gaps as a pace. A mean short by `value` over the
 * season is `value` × 55 ÷ the cases left more a case from here on; a count
 * (records, reframed routes) is the rate the gap asks for carried to the
 * season's end. Both near enough to say 「약」: the means pass the softer
 * curve and the 유지비 first. Null with no gap or no case left.
 */
export function readPace(nearest, { casesClosed = 0, casesCounted = casesClosed, clues = 0, reframes = 0 } = {}) {
  const left = SEASON_CASES - casesClosed;
  if (!nearest?.gaps?.length || nearest.burn || left <= 0) return null;
  const items = nearest.gaps.map(({ key, value }) => {
    if (RESOURCE_GAPS.has(key)) return { key, value, pace: Math.max(1, Math.ceil((value * SEASON_CASES) / left)) };
    const have = key === "clues" ? clues : key === "reframes" ? reframes : null;
    if (have === null) return null;
    const rate = (have + value) / Math.max(1, casesCounted);
    return { key, value, count: Math.max(value, Math.ceil(rate * SEASON_CASES) - have) };
  }).filter(Boolean);
  return items.length ? { id: nearest.id, label: nearest.label, left, items } : null;
}

/** The pace's items in the card's words. */
export function describePaceItems(pace) {
  const { trust, legitimacy } = easyResourceLabels;
  const words = actTallyCopy.pace.items;
  return pace.items.map(({ key, pace: step, count }) => fill(words[key], {
    pace: step,
    count,
    label: easyResourceLabels[key === "trustOver" ? "trust" : key] ?? "",
    trust,
    legitimacy,
  })).join(" · ");
}

/**
 * The line as the card prints it: `kind` "collapse" or "pace", `level` (the
 * collapse line's "near" or "over"), a title, the short part in bold and the
 * sentence under it. Null when neither reads.
 */
export function buildStandingLine(caseId, season = {}, nearest = null, input = {}) {
  if (!STANDING_LINE_CASES.includes(caseId)) return null;
  const caseResults = season?.caseResults ?? {};
  const collapse = readCollapseLine(caseResults, { story: season?.dynamics?.story === true });
  const copy = actTallyCopy;
  const recklessDoor = readRecklessDoor(getSeasonStanding({ caseResults }));
  const reckless = recklessDoor ? describeRecklessDoor(recklessDoor, Boolean(collapse?.bust)) : null;
  if (collapse) {
    const covers = collapse.covers === null ? "" : fill(copy.collapse.covers, { n: collapse.covers });
    const words = collapse.allow === null || collapse.allow < 0 ? copy.collapse.shut : collapse.over ? copy.collapse.over : copy.collapse.under;
    const pay = collapse.nextPay === null ? covers : fill(copy.collapse.nextPay, { cost: formatNumber(collapse.nextPay), n: collapse.covers });
    const { bust } = collapse;
    const door = bust ? fill(bust.reached ? copy.collapse.bustShut : copy.collapse.bustOpen, { bustGate: bust.gate, harmGate: bust.harmGate }) : "";
    return {
      kind: "collapse",
      level: collapse.over ? "over" : "near",
      title: copy.collapse.title,
      short: fill(copy.collapse.short, { perCase: collapse.perCase.toFixed(1), gate: collapse.gate, harmLabel: easyResourceLabels.humanCost }),
      sentence: fill(words, { left: collapse.left, allow: collapse.allow === null ? "" : Math.max(0, collapse.allow).toFixed(1) }) + pay,
      bust: bust ? fill(copy.collapse.bust, { rate: bust.rate, bustGate: bust.gate }) + door + (reckless?.tail ?? "") : (reckless?.bust ?? ""),
      // The same line as a sentence for a screen reader (ActTally.jsx), the two percents named.
      bustSpoken: bust ? fill(copy.collapse.bustSpoken, { rate: bust.rate, bustGate: bust.gate }) + door + (reckless?.tail ?? "") : (reckless?.bustSpoken ?? ""),
    };
  }
  const closed = readClosedCases(caseResults).length;
  const pace = readPace(nearest, { casesClosed: closed, casesCounted: Number(input.casesPlayed) || closed, clues: input.discoveredClues?.length ?? 0, reframes: Number(input.seasonReframeRoutes) || 0 });
  if (!pace) return null;
  return {
    kind: "pace",
    level: null,
    title: copy.pace.title,
    short: pace.label,
    sentence: fill(copy.pace.lead, { left: pace.left, items: describePaceItems(pace) }),
    bust: reckless?.bust ?? "",
    bustSpoken: reckless?.bustSpoken ?? "",
  };
}

/**
 * The tally as data, or null for an act card that carries none or a season
 * with no closed case. `season` is the stored run: its case summaries, the
 * clues found, the log and the standing.
 *
 * @param {string} caseId The case the act card opens.
 * @param {{ caseResults?: object, discoveredClues?: any[], log?: any[], resources?: object }} [season]
 */
export function buildActTallyModel(caseId, season = {}) {
  if (!ACT_TALLY_CASES.includes(caseId) && !MINI_TALLY_CASES.includes(caseId)) return null;
  const caseResults = season?.caseResults && typeof season.caseResults === "object" ? season.caseResults : {};
  if (!readClosedCases(caseResults).length) return null;
  const input = {
    resources: season?.resources ?? {},
    discoveredClues: Array.isArray(season?.discoveredClues) ? season.discoveredClues : [],
    log: Array.isArray(season?.log) ? season.log : [],
    ...getSeasonStrain(caseResults),
  };
  const ending = getEndingVariant(input);
  const nearest = nearestEnding({ ...input, endingId: ending.id });
  const habit = getJudgementHabit(caseResults);
  const stake = readLargestStake(caseResults);
  const end = actTallyCopy.ends[caseId];
  return {
    caseId,
    end,
    heading: fill(actTallyCopy.heading, { end }),
    habitTitle: habit?.title ?? actTallyCopy.habitPending,
    habitLine: habit?.line ?? "",
    habitCard: habit ? habitCardLine(habit) : "",
    // The habit's id, for the shared address (shareLink.js); never printed.
    habitId: habit?.id ?? "",
    stakeLine: stake
      ? fill(stake.kept ? actTallyCopy.stakeKept : actTallyCopy.stakeLost, { pot: formatNumber(stake.pot), where: tallyCaseLabel(stake.caseId) })
      : actTallyCopy.stakeNone,
    stakePot: stake?.pot ?? 0,
    endingId: ending.id,
    endingName: seasonEndCopy.names[ending.id] ?? ending.label,
    endingLabel: ending.label,
    failure: ending.failure === true,
    nearLine: nearest?.burn ? "" : describeNearLine(nearest),
    standingLine: buildStandingLine(caseId, season, nearest?.burn ? null : nearest, input),
    logicHold: getSeasonLogic(caseResults).logicHold,
    caseResults,
  };
}

/**
 * The line copied with the picture, ending at the site's address when there
 * is one: the start page in the page's language, marked as a shared card's
 * the way the finale's is (shareLink.js `shareAddress`).
 */
export function buildActTallyShareText(model, origin = "", language) {
  if (!model) return "";
  const address = shareAddress(origin, model.habitId, language);
  const line = fill(actTallyCopy.shareLine, { end: model.end, habit: model.habitTitle, ending: model.endingName });
  return [line, address].filter(Boolean).join(" ");
}

/**
 * The tally as the finale's picture draws it (resultCard.js `drawResultCard`):
 * the habit in the large line, 가까운 결말 where the ending is, the nearest
 * other ending as its line, and the largest pot beside the 논리 유지력. The
 * three cells are the season's best table so far, as the finale's are.
 */
export function toResultCardModel(model, host = "") {
  const card = buildResultCardModel({
    fingerprint: { modeTitle: model.habitTitle, habit: model.habitCard ? { title: model.habitTitle, card: model.habitCard } : null },
    endingVariant: { label: model.endingLabel, title: model.nearLine, failure: model.failure },
    endingName: model.endingName,
    caseResults: model.caseResults,
    logicHold: model.logicHold,
    host,
    season: actTallyCopy.corners[model.caseId],
    vaultLine: model.stakePot > 0 ? fill(actTallyCopy.stakeShort, { pot: formatNumber(model.stakePot) }) : "",
  });
  return { ...card, endingHeading: actTallyCopy.ending };
}
