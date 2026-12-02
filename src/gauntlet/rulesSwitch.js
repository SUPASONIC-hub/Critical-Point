// G1~G7 (2026-11-19): the next table rules, on by default since bundle 11-20 (#628, RULES_MARK 5).
// Scripts turn them off with RULES_NEXT=0 (nextTableRules.js `wantsNextRules`, `marksOnByDefault` below).
export const RULES_NEXT_DEFAULT = true;
/** Whether the next rules play on this page: always, since 11-20 (the `?rules=next` trial flag is gone). */
export const rulesNextOn = () => RULES_NEXT_DEFAULT;

/**
 * What nextTableRules.js's `isMarkThirteenOn()` (and the marks under it) reads
 * with no rule set, from the switches alone: the next rules (`RULES_NEXT`) and
 * RULES_MARK 7 to `mark` (`RULES_MARKn=0` turns one off in a script). For
 * gameConstants.js's collapse gate, which the start screen loads without
 * nextTableRules.js (rules-mark13.test.mjs holds the two together).
 */
export function marksOnByDefault(mark, scope = globalThis) {
  const env = scope.process?.env ?? {};
  if (env.RULES_NEXT === "0" || (env.RULES_NEXT !== "1" && !rulesNextOn())) return false;
  for (let n = 7; n <= mark; n += 1) if (env[`RULES_MARK${n}`] === "0") return false;
  return true;
}
