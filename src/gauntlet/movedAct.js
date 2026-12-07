import { ALL_ACT_TWIST_RULES, ENDING_TWIST_ORDERS, TWIST_SHUFFLE_GROUPS } from "./actTwists.js";
import { isMarkNineOn, isNextOn, runPlaysThirtyFour } from "./nextTableRules.js";
import actCardCopy from "../copy/actCard.js";
import seasonEndCopy from "../copy/seasonEnd.js";
import { fill } from "../locale.js";

/**
 * 게임성 17차 17-e (12-04, the user's 「전부 1」): the act card of an act whose
 * twist the last season's ending moved (RULES_MARK 34, actTwists.js
 * `ENDING_TWIST_ORDERS`) says so in one line. Display only: it reads the place
 * the season already deals from (caseRules.js `readTwistShuffle`) and moves
 * nothing.
 *
 * `run` is the table's run. Null for a first season, a season begun before 34
 * (`runPlaysThirtyFour`), a story or week's-rule season (neither deals an act
 * twist, caseRules.js `caseRuleFor`), an ending that places none, and an act
 * the ending left where it was -- a group the season's seed moved (G36) is
 * not the ending's and has no line. `from` is the act the twist now dealt here
 * is at home in.
 */
export function readMovedAct(act, run) {
  if (run?.veteran !== true || typeof run.twistSeed !== "string" || !run.twistSeed || typeof run.lastEnding !== "string") return null;
  if (run.story === true || (typeof run.weekRule === "string" && run.weekRule)) return null;
  if (!isNextOn() || !isMarkNineOn() || !runPlaysThirtyFour(run) || !Object.hasOwn(ENDING_TWIST_ORDERS, run.lastEnding)) return null;
  for (const [group, placed] of Object.entries(ENDING_TWIST_ORDERS[run.lastEnding])) {
    const slots = TWIST_SHUFFLE_GROUPS[group];
    const at = slots.findIndex((slot) => ALL_ACT_TWIST_RULES[slot].act === act);
    if (at >= 0 && placed[at] !== slots[at]) return { ending: run.lastEnding, from: ALL_ACT_TWIST_RULES[placed[at]].act };
  }
  return null;
}

/** The line as the card prints it, the ending named in the page's language (src/copy/seasonEnd.js `names`), or null. */
export function describeMovedAct(act, run) {
  const moved = readMovedAct(act, run);
  return moved ? fill(actCardCopy.moved, { ending: seasonEndCopy.names[moved.ending], from: moved.from }) : null;
}
