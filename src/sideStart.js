import { initialResources } from "./gameConstants.js";

/**
 * 게임성 10차 10-a (2026-12-01, 3안): where a story between cases (사건 17-1)
 * starts. Until 12-01 every story opened on its pack's own resources
 * (`startState.resources`, 「a table from just before 사건 19」), so a run
 * that had just closed 사건 18 at 사람 피해 40 met a story at 20. Now it
 * opens on what the case before it closed on (`finalResources` of its
 * `caseResults` row) -- the numbers on the report the player has just read.
 * The story stays out of the score and the ranking (번외 Q3 (1)): what it
 * does to these numbers never goes back to the season.
 *
 * The guard (user, 12-01): scripts/report-side-tables.mjs plays the stories
 * from the run's resources and from the pack's, and compares their BUST share
 * with the season's own windows in the two cases around them. More than 10
 * percentage points over, and the story starts from the midpoint of the two
 * instead. `SIDE_START_RULE` is the rule that measurement chose.
 *
 * A run that has no closing row for the case before (a new device, the debug
 * address `?side=`) starts from the pack's own, as before.
 */
export const SIDE_START_RULE = "run";

const KEYS = Object.keys(initialResources);

/** The resources a story starts from: `mode` "fixed" (the pack's), "run" (the closing row's) or "mid" (halfway, rounded). */
export function sideStartResources(pack, closing, mode = SIDE_START_RULE) {
  const own = pack?.startState?.resources ?? initialResources;
  const fixed = Object.fromEntries(KEYS.map((key) => [key, Number.isFinite(own[key]) ? own[key] : initialResources[key]]));
  const usable = closing && typeof closing === "object" && KEYS.every((key) => Number.isFinite(closing[key]));
  if (mode === "fixed" || !usable) return fixed;
  if (mode === "mid") return Object.fromEntries(KEYS.map((key) => [key, Math.round((fixed[key] + closing[key]) / 2)]));
  return Object.fromEntries(KEYS.map((key) => [key, closing[key]]));
}
