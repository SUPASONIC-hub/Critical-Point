import {
  createRunId,
  DEFAULT_PLAYER_NAME,
  makeEmptyScores,
  MESSAGE_INBOX_KEY,
  normalizePlayerName,
  RECOVERY_CENTER_STORAGE_KEY,
  removeStoredValue,
  SAVE_SCHEMA_VERSION,
} from "../appConfig.js";
import { SEASON_ENTRY_CASE, SEASON_ENTRY_NODE } from "../gameCases.js";
import { cognitionLabels, triggerLabels } from "../gameConstants.js";
import { RETURN_TALLY_KEY } from "../returnVisit.js";
import { createOpeningResources, openingEcho } from "./openingState.js";

/**
 * What the shell's 시작 clears of the run it starts over, the way 초기화
 * (runStorageReset.js `RESET_STORAGE_KEYS`) clears them: the recovery centre's
 * flag, the message list (the runtime's own new game clears it too,
 * runLifecycle.js) and the 재방문 tally. #725 리뷰 2 (12-02): 「새로 시작」 on a
 * return's start screen kept the old run's 「돌아옴」 lines unread in the new
 * season, and the new season's first case row carried the old run's `returnFlow`.
 */
export const START_CLEARED_KEYS = [RECOVERY_CENTER_STORAGE_KEY, MESSAGE_INBOX_KEY, RETURN_TALLY_KEY];

/** Clears `START_CLEARED_KEYS`; answers the keys storage would not let go. */
export function clearForNewStart() {
  return START_CLEARED_KEYS.filter((key) => !removeStoredValue(key));
}

/**
 * The save 시작 writes from the pre-start shell, before the runtime is there.
 *
 * It is the save the runtime's own new game writes (`RUN_FIELDS`' newGame, in
 * runState.js), typed out a second time: the shell cannot read it off that
 * table, because the table imports the engine and the shell is the entry
 * chunk. `shell-start-save.test.mjs` holds the two together key by key, so a
 * field added to the run fails there until it is added here.
 *
 * Two keys are the shell's own answer, and the test names both:
 *   dynamics          null, the save format's "no table yet". The runtime reads
 *                     that as the opening table and writes it out in full.
 *   pendingTelemetry  empty. A new game in the runtime keeps the queue; the
 *                     shell never starts one over a queue it may send, because
 *                     a save holding one opens the runtime instead (AppContent).
 */
export function createStartSave(
  { playerName, playStyle, dataConsent, operatorOrigin },
  { now = Date.now(), runId = createRunId() } = {},
) {
  return {
    saveSchemaVersion: SAVE_SCHEMA_VERSION,
    runId,
    playerName: normalizePlayerName(playerName) || DEFAULT_PLAYER_NAME,
    playStyle,
    openingLegacy: null,
    dataConsent,
    started: true,
    currentCase: SEASON_ENTRY_CASE,
    completedCases: [],
    discoveredClues: [],
    caseResults: {},
    playtestFeedback: {},
    nodeId: SEASON_ENTRY_NODE,
    resources: createOpeningResources(operatorOrigin),
    log: [],
    triggers: makeEmptyScores(triggerLabels),
    cognition: makeEmptyScores(cognitionLabels),
    echo: openingEcho(),
    nodeEnteredAt: now,
    pendingTelemetry: [],
    dynamics: null,
    paused: false,
    savedAt: new Date(now).toISOString(),
  };
}
