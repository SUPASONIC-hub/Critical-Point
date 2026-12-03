/**
 * 12-03 (phone test on a Galaxy A32, 사건 34-1 showed the KD은행 계좌 at $0;
 * the user's (1)): the money a story between cases (사건 17-1, src/sideCases.js)
 * moves in the season's KD은행 계좌.
 *
 * A story opens on the season's vault as it stood when the case before it
 * closed, and plays its own table on it (state/sideRun.js). When it closes,
 * what it won or lost -- its purse (case pot and vault together) less the
 * vault it opened on -- goes into the season's vault, once
 * (gauntletEngine.js `carrySideCase`). The run carries the record of it
 * (`side`) to the next case's opening snapshot (`open.side`), where the chain
 * recheck (src/chainRecheck.js) opens that case on the vault the case before
 * closed on plus `amount`, the way it reads G34's payment (`open.paid`).
 *
 * The record: `caseId` the story (`sideNN`), `after` the season case it
 * follows (its `unlockAfter`, which the recheck holds against the case row
 * before), `amount` the whole number it moved. A gain is at most
 * SIDE_CARRY_MOST, far over what a story of 8 to 12 scenes can win; a loss is
 * at most the vault it opened on, which the recheck reads off the close
 * before. The server stores it as it stores the rest of the snapshot (no new
 * column, no new check): the story's windows never leave the device, so the
 * amount is the page's word, like the log, bounded here and read again
 * against the vault by the recheck.
 */
export const SIDE_CARRY_MOST = 1_000_000;

const SIDE_ID = /^side\d{2}$/;

/** A carry as the run and the opening snapshot hold it, or null for anything else. */
export function normalizeSideCarry(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { caseId, after, amount } = value;
  if (typeof caseId !== "string" || !SIDE_ID.test(caseId)) return null;
  if (typeof after !== "string" || !after || after.length > 32) return null;
  if (!Number.isSafeInteger(amount) || amount > SIDE_CARRY_MOST) return null;
  return { caseId, after, amount };
}
