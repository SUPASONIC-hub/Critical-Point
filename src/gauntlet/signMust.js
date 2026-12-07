import { asksToSign } from "./gauntletEngine.js";
import { runPlaysThirtySix } from "./nextTableRules.js";
import { isSignChosen } from "./signCount.js";

/**
 * Q-가 「서명 꼭 고르게」 (with RULES_MARK 36, the owner's Q-36 (1) of
 * 2026-12-07): in a season of 36 a case that asks how to sign must be
 * answered before its first board opens. The page's gate only
 * (GauntletStage.jsx `openTable`, the panel SignAskThirtySix.jsx): the engine
 * still reads a case nobody signed as conditions (actTwists.js `readSignWay`),
 * so a save from before, the replay and the server's reading do not move. A
 * season begun before 36 asks as it did, 「조건을 단다」 pressed from the start.
 */
export const mustSign = (run) => runPlaysThirtySix(run) && asksToSign(run) && !isSignChosen(run?.open);

/**
 * The three proposals of the mark-36 signature panel, for the owner's choice
 * (design rule of 11-17: 1 improves the panel there is, 2 is all new, 3
 * combines them): `?sign=1|2|3` in the address, 1 without it. Until one is
 * chosen; the other two go out with the switch.
 */
export const SIGN_PROPOSALS = Object.freeze([1, 2, 3]);
export function readSignProposal(scope = globalThis) {
  try {
    const asked = Number(new URLSearchParams(scope.location?.search ?? "").get("sign"));
    return SIGN_PROPOSALS.includes(asked) ? asked : 1;
  } catch {
    return 1;
  }
}
