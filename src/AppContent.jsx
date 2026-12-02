import { Suspense, useEffect, useMemo, useState } from "react";

import {
  NEW_GAME_PLUS_KEY,
  NEXT_PARTICIPANT_MESSAGE_KEY,
  OPERATOR_ORIGIN_KEY,
  RECOVERY_CENTER_STORAGE_KEY,
  SAVE_BACKUP_STORAGE_KEY,
  SAVE_SCHEMA_VERSION,
  STORAGE_KEY,
  backUpUnreadableSave,
  claimTabToken,
  debugToolsEnabled,
  normalizePlayerName,
  getInvalidSavedStateKeys,
  hasRecoverySlots,
  isSavedStateShapeValid,
  parseCurrentSavedState,
  readNewGamePlusMemory,
  readStoredSeasonRecord,
  readStoredValue,
  readUnreadableSave,
  writeSaveState,
  writeStoredValue,
} from "./appConfig.js";
import { SEASON_ENTRY_CASE } from "./gameCases.js";
import { triggerLabels } from "./gameConstants.js";
import { getLeaderboardHeadline } from "./ranking.js";
import { AdaptiveMusic } from "./components/AdaptiveMusic.jsx";
import { LazyScreen } from "./components/LazyScreen.jsx";
import { IntroScreen, loadGameRuntime, prefetchGameRuntime, queueRuntimeStartAction } from "./screens/IntroScreen.jsx";
import { createIntroViewModel } from "./viewModels/introViewModel.js";
import { useLocalRanking } from "./state/useLocalRanking.js";
import { useLeaderboard } from "./state/useLeaderboard.js";
import { useBoard } from "./state/useBoard.js";
import { useOverlayScreens } from "./state/useOverlayScreens.js";
import { clearForNewStart, createStartSave } from "./state/shellStartSave.js";
import { getReplaySeedFromLocation } from "./state/trace.js";
import { getOperatorProfiles, isStaleBook } from "./advancedSystems.js";
import { GAME_TITLE } from "./appCopy.js";
import shellNotices from "./shellNotices.js";
import { getSessionCode, getSessionId } from "./telemetry.js";
import { recordAppError } from "./state/errorRecovery.js";
import { loadedChunk } from "./state/chunkReload.js";
import { storageNeedsEveryCase } from "./state/savedRunScope.js";
import { retryableLazy } from "./state/retryableLazy.js";
import { adminSheetWanted } from "./boardAdminEntry.js";
import { useStableEvent } from "./state/useStableEvent.js";
import { isAwayReturn, noteLastPlay, noteReturnHome, noteReturnResume, opensHomeOnReturn, pausedForHome } from "./returnVisit.js";

// The intro is the first thing painted, so it ships in the entry chunk: lazy()
// put a second round trip between the page and its first screen. The runtime
// stays lazy and starts downloading while the intro is read (see below).
// The runtime is what deals the table, and the table reads this tab's token, so
// it mounts once the token is known to be this tab's own (appConfig.claimTabToken).
// A first visit mounts once the season's first case has arrived; a device with
// a run under way, or a page opened from a replay link, once every case has
// (state/savedRunScope.js): both name scenes anywhere in the season. This runs
// when the runtime is first drawn, which is after `startGame` below has written
// the new save -- so it asks what the save holds, not whether there is one.
const GameRuntime = retryableLazy(() =>
  Promise.all([loadGameRuntime(), claimTabToken()]).then(async ([runtime]) => {
    await runtime.prepareGameRuntime({
      hasSave: storageNeedsEveryCase({
        saved: readShellSave(),
        unreadable: readUnreadableSave() !== null,
        hasSlots: hasRecoverySlots(),
        hasBackup: readStoredValue(SAVE_BACKUP_STORAGE_KEY, null) !== null,
        replay: Boolean(getReplaySeedFromLocation()),
      }),
    });
    return { default: runtime.GameRuntime };
  }),
);
const RankingScreen = retryableLazy(() => import("./screens/RankingScreen.jsx").then(loadedChunk).then(({ RankingScreen }) => ({ default: RankingScreen })));
const BoardScreen = retryableLazy(() => import("./screens/BoardScreen.jsx").then(loadedChunk).then(({ BoardScreen }) => ({ default: BoardScreen })));
// The makers' sign-in sheet, opened by `?admin` or `#admin` only (boardAdminEntry.js).
const BoardAdminSheet = retryableLazy(() => import("./components/BoardAdmin.jsx").then(loadedChunk).then(({ BoardAdminSheet }) => ({ default: BoardAdminSheet })));

// How long the intro waits for an idle moment before it fetches the runtime anyway.
const RUNTIME_PREFETCH_TIMEOUT_MS = 4000;

let saveSuppressed = false;

export function suppressSaves() {
  saveSuppressed = true;
}

export function resumeSaves() {
  saveSuppressed = false;
}

/**
 * The save as the shell reads it. It repairs nothing: which scene a case may
 * resume at is a question for the scene graph, and the runtime's
 * `repairSavedState` answers it when the run is opened. The shell used to keep
 * a second, looser rule of its own and write its answer back.
 */
function readShellSave() {
  return parseCurrentSavedState(readStoredValue(STORAGE_KEY, "null"), SAVE_SCHEMA_VERSION);
}

// The table's record is left out: an older one is brought up to date by the
// runtime's repair, and is not a fault until that has been tried.
const isShellSaveValid = (saved) => isSavedStateShapeValid(saved, { dynamics: false });

function reportInvalidShellSave(saved) {
  if (!saved || isShellSaveValid(saved)) return;
  const error = new Error(`[silent:save-shape] ${JSON.stringify({
    currentCase: saved?.currentCase,
    nodeId: saved?.nodeId,
    invalidKeys: getInvalidSavedStateKeys(saved),
  })}`);
  error.name = "SilentRouteFailure";
  recordAppError(error, {}, "silent-save-shape");
}

/**
 * Whether the save in storage is one the player should be shown the recovery
 * centre for: it is there, this build cannot use it as it stands, and there are
 * slots to go back to. The shell has no recovery centre of its own, so it hands
 * over to the runtime, which keeps a copy of the save before anything writes
 * over it (useRuntimeSavedState).
 */
function needsRecovery(saved) {
  const unusable = saved ? !isShellSaveValid(saved) : readUnreadableSave() !== null;
  return unusable && hasRecoverySlots();
}

/** The three fields the runtime's own resume flips, over an existing save. */
function createResumedSave(current) {
  const now = Date.now();
  return {
    ...current,
    started: true,
    paused: false,
    nodeEnteredAt: now,
    savedAt: new Date(now).toISOString(),
  };
}

/**
 * The shell's reasons to open the runtime at once whatever the save's age (a
 * replay link, the recovery centre, an error to show, telemetry waiting, the
 * debug tools): a return's start screen is not put in their way.
 */
function opensRuntimeDirectly(loaded, replaySeed) {
  return (
    debugToolsEnabled ||
    readStoredValue(RECOVERY_CENTER_STORAGE_KEY, "") === "1" ||
    Boolean(replaySeed) ||
    Boolean(loaded?.lastError) ||
    Boolean(loaded?.dataConsent === true && loaded?.pendingTelemetry?.length > 0) ||
    needsRecovery(loaded)
  );
}

/**
 * 재방문 for a tab that was never closed (#725 리뷰 3·4, 12-02). While the
 * runtime is up, the page going to the background stamps the last play
 * (returnVisit.js `noteLastPlay`): a phone reading a scene, with no table to
 * write, used to leave the save's time at the last choice, so a 6-minute trip
 * to another app after 25 minutes of reading read as 31 minutes away. And a
 * tab come back to after 30 minutes or more, or on another day in Seoul, is
 * sent to the start screen the way a page load is: saves are held (the
 * runtime's own visibility and pagehide handlers would write the run as just
 * played) and the page reloads into the load-time decision, which writes the
 * run back paused with the table's window the hidden page kept. Registered on
 * the window in the capture phase, so it runs before the runtime's handler on
 * the document.
 */
function useReturnOnShow(runtimeActive, replaySeed) {
  useEffect(() => {
    if (!runtimeActive) return undefined;
    const onVisibility = () => {
      const current = readShellSave();
      if (!current?.started) return;
      if (globalThis.document?.visibilityState === "hidden") {
        noteLastPlay();
        return;
      }
      if (!opensHomeOnReturn(current, { direct: opensRuntimeDirectly(current, replaySeed) })) return;
      suppressSaves();
      globalThis.location.reload();
    };
    globalThis.addEventListener("visibilitychange", onVisibility, true);
    return () => globalThis.removeEventListener("visibilitychange", onVisibility, true);
  }, [runtimeActive, replaySeed]);
}

/** Whether the browser says it is online, kept current by its events. */
function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(() => globalThis.navigator?.onLine !== false);
  useEffect(() => {
    const update = () => setIsOnline(globalThis.navigator?.onLine !== false);
    globalThis.addEventListener("online", update);
    globalThis.addEventListener("offline", update);
    return () => {
      globalThis.removeEventListener("online", update);
      globalThis.removeEventListener("offline", update);
    };
  }, []);
  return isOnline;
}

export function AppContent({ onSuppressSaves = suppressSaves }) {
  const replaySeed = useMemo(() => getReplaySeedFromLocation(), []);
  const recoveryCenterRequested = readStoredValue(RECOVERY_CENTER_STORAGE_KEY, "") === "1";
  // Decided once, from the save as the page found it and before the runtime
  // mounts: the runtime's own page events write `savedAt` again. A run come
  // back to after 30 minutes, or on another day in Seoul, opens on this screen
  // as the paused save 「저장하고 나가기」 leaves (returnVisit.js, 재방문 Q1);
  // the ways in that open the runtime at once keep doing so.
  const { saved, returnHome } = useMemo(() => {
    const loaded = readShellSave();
    const home = opensHomeOnReturn(loaded, { direct: opensRuntimeDirectly(loaded, replaySeed) });
    return { saved: home ? pausedForHome(loaded) : loaded, returnHome: home };
    // Once a page: the save as it was loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [runtimeActive, setRuntimeActive] = useState(
    () =>
      debugToolsEnabled ||
      recoveryCenterRequested ||
      Boolean(replaySeed) ||
      Boolean(saved?.started) ||
      Boolean(saved?.lastError) ||
      Boolean(saved?.dataConsent === true && saved?.pendingTelemetry?.length > 0) ||
      needsRecovery(saved),
  );
  useReturnOnShow(runtimeActive, replaySeed);
  // A preference write goes through persist(), which materialises a full save
  // when none exists -- so currentCase and nodeId alone are also true for a
  // player who only ticked a box. The hero shows 이어하기 for a resumable run,
  // so the branch has to ask for evidence of an actual run, the way the
  // runtime's own hasResumableSave does (GameRuntime.jsx).
  const hasResumableSave = Boolean(
    saved?.currentCase &&
      saved?.nodeId &&
      (saved.paused ||
        (Array.isArray(saved.log) && saved.log.length > 0) ||
        (Array.isArray(saved.completedCases) && saved.completedCases.length > 0)),
  );
  // This start screen is a return to a run (재방문): the one Q1 sent here, or a
  // run left paused 30 minutes ago or more. Its screen, its 이어하기 and its
  // message list are what the funnel counts (returnVisit.js).
  const [returnVisit] = useState(() => !runtimeActive && hasResumableSave && (returnHome || isAwayReturn(saved?.savedAt)));
  useEffect(() => {
    if (returnVisit) noteReturnHome(Date.now(), saved?.savedAt ?? null);
    // Once a page whatever the save says later (noteReturnHome keeps the first).
  }, [returnVisit, saved?.savedAt]);
  const [initialStartState, setInitialStartState] = useState(null);
  const { showRanking, showBoard, setShowRanking, setShowBoard } = useOverlayScreens();
  const newGamePlusMemory = useMemo(() => readNewGamePlusMemory(), []);
  const [newGamePlusRecord, setNewGamePlusRecord] = useState(readStoredSeasonRecord);
  const [playerName, setPlayerName] = useState(() => normalizePlayerName(saved?.playerName));
  const [playStyle, setPlayStyle] = useState(saved?.playStyle ?? "instinct");
  // The box starts ticked on a device with no save. Where there is a save,
  // only `true` is consent: the shell reads the save unrepaired, and a save
  // edited to hold the string "false" used to tick the box.
  const [dataConsent, setDataConsent] = useState(saved ? saved.dataConsent === true : true);
  const [saveStatus, setSaveStatus] = useState("");
  const [operatorOrigin, setOperatorOriginState] = useState(() => readStoredValue(OPERATOR_ORIGIN_KEY, "courier"));
  const sessionId = useMemo(() => getSessionId(), []);
  const sessionCode = useMemo(() => getSessionCode(sessionId), [sessionId]);
  const [pendingTelemetry, setPendingTelemetry] = useState(() => saved?.pendingTelemetry ?? []);
  const { localRankingRows } = useLocalRanking();
  const isOnline = useOnlineStatus();
  const { leaderboard, leaderboardStatus, leaderboardError } = useLeaderboard({
    showRanking,
    isOnline,
    localLeaderboardRows: localRankingRows,
    localSeasonLeaderboardRow: null,
  });
  const board = useBoard({ showBoard, isOnline });
  const [adminSheetOpen, setAdminSheetOpen] = useState(() => adminSheetWanted());
  const adminSheet = adminSheetOpen ? (
    <LazyScreen>
      <Suspense fallback={null}>
        <BoardAdminSheet
          onClose={() => setAdminSheetOpen(false)}
          onOpenBoard={
            runtimeActive
              ? null
              : () => {
                  setAdminSheetOpen(false);
                  setShowBoard(true);
                }
          }
        />
      </Suspense>
    </LazyScreen>
  ) : null;

  const saveControls = useMemo(
    () => ({
      suppress: suppressSaves,
      resume: resumeSaves,
      isSuppressed: () => saveSuppressed,
    }),
    [],
  );

  // Reported once, after the first paint, rather than from inside a render.
  // The run sent here is written back paused once the start screen has
  // mounted (its children's effects run first, and none of them writes the
  // run), so 이어하기 -- and a reload from this screen -- finds it so.
  useEffect(() => {
    // Storage that will not take it leaves the run as it was; 이어하기 writes the same way and says so.
    if (returnHome) writeSaveState(saved, { force: true });
  }, [returnHome, saved]);

  // On a return's start screen, Enter is 이어하기 (재방문 Q4): a press with
  // nothing focused, so a field, a link or a button keeps its own Enter.
  const enterResumes = !runtimeActive && returnVisit && !showRanking && !showBoard;
  const resumeOnEnter = useStableEvent(() => resumeSavedGame());
  useEffect(() => {
    if (!enterResumes) return undefined;
    const onKey = (event) => {
      if (event.key !== "Enter" || event.defaultPrevented || event.isComposing) return;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target;
      if (target && target !== globalThis.document?.body && target !== globalThis.document?.documentElement) return;
      event.preventDefault();
      resumeOnEnter();
    };
    globalThis.addEventListener("keydown", onKey);
    return () => globalThis.removeEventListener("keydown", onKey);
  }, [enterResumes, resumeOnEnter]);

  useEffect(() => {
    reportInvalidShellSave(saved);
    // A save that would not read is kept before a preference typed on this
    // screen, or a new run started from it, is written in its place.
    if (!saved) backUpUnreadableSave(readUnreadableSave());
  }, [saved]);

  // The intro is up; fetch the runtime while the player reads it -- once the
  // page has loaded, not before. Asked for while the intro's own files were
  // still arriving, the runtime (about 176KB with the season copy beside it)
  // shared a phone's slow connection with them and ran its modules before
  // the first paint: on 4x CPU and slow 4G the Korean intro, which paints
  // without waiting for a dictionary and so reached this effect soonest,
  // painted at 11.5s instead of 8s, with 3.5s of blocking (perf-first-visit,
  // 2026-11-03). Pointing at or focusing 시작 still fetches it at once
  // (IntroScreen). A 결말 도감 written in another language than the page's
  // (a season finished in Korean, read in English) is written again by the
  // runtime once it is in (isStaleBook), and the panel redrawn with it.
  useEffect(() => {
    if (runtimeActive) return undefined;
    let cancel = () => {};
    const fetchRuntime = () => {
      if (!isStaleBook(readStoredSeasonRecord())) return prefetchGameRuntime();
      loadGameRuntime().then((runtime) => setNewGamePlusRecord(runtime.refreshSeasonRecord()), () => {});
    };
    const whenIdle = () => {
      if (typeof globalThis.requestIdleCallback === "function") {
        const handle = globalThis.requestIdleCallback(fetchRuntime, { timeout: RUNTIME_PREFETCH_TIMEOUT_MS });
        cancel = () => globalThis.cancelIdleCallback?.(handle);
      } else {
        const handle = globalThis.setTimeout(fetchRuntime, RUNTIME_PREFETCH_TIMEOUT_MS / 2);
        cancel = () => globalThis.clearTimeout(handle);
      }
    };
    if (globalThis.document?.readyState === "complete") {
      whenIdle();
    } else {
      globalThis.addEventListener("load", whenIdle, { once: true });
      cancel = () => globalThis.removeEventListener("load", whenIdle);
    }
    return () => cancel();
  }, [runtimeActive]);

  if (runtimeActive) {
    return (
      <>
        <LazyScreen>
          <GameRuntime
            onSuppressSaves={onSuppressSaves}
            saveControls={saveControls}
            initialStartState={initialStartState}
          />
        </LazyScreen>
        {adminSheet}
      </>
    );
  }

  if (showRanking) {
    return (
      <LazyScreen>
        <RankingScreen
          Music={AdaptiveMusic}
          gameTitle={GAME_TITLE}
          leaderboardStatus={leaderboardStatus}
          rankingHeadline={getLeaderboardHeadline(leaderboard)}
          leaderboardError={leaderboardError}
          leaderboard={leaderboard}
          runId={saved?.runId ?? ""}
          sessionCode={sessionCode}
          triggerLabels={triggerLabels}
          onClose={() => setShowRanking(false)}
        />
      </LazyScreen>
    );
  }

  if (showBoard) {
    return (
      <LazyScreen>
        <BoardScreen
          {...board}
          Music={AdaptiveMusic}
          gameTitle={GAME_TITLE}
          onClose={() => setShowBoard(false)}
        />
      </LazyScreen>
    );
  }

  // On a return's start screen a preference (consent, play style, name) keeps
  // the run's own `savedAt`: it is the last play, which the 「돌아옴」 screen
  // and its 「N분 전」 read, and a reload used to open the plain start screen
  // after a tick of the consent box (#725 리뷰 5, 12-02).
  function persist(nextState) {
    const current = readShellSave() ?? createStartSave({ playerName, playStyle, dataConsent, operatorOrigin });
    const keepsLastPlay = returnVisit && typeof current.savedAt === "string" && current.savedAt;
    const payload = { ...current, ...nextState, started: false, savedAt: keepsLastPlay ? current.savedAt : new Date().toISOString() };
    const storageSaved = writeSaveState(payload, { force: true }).saved;
    if (!storageSaved) setSaveStatus(shellNotices.save.unavailable);
    return { ...payload, storageSaved };
  }

  function startGame() {
    const payload = createStartSave({ playerName, playStyle, dataConsent, operatorOrigin });
    clearForNewStart();
    if (!writeSaveState(payload, { force: true }).saved) {
      setSaveStatus(shellNotices.save.unavailable);
      setInitialStartState(payload);
    }
    resumeSaves();
    setRuntimeActive(true);
  }

  // A case card and NEW GAME+ keep the season they were pressed on. The shell
  // writes the preferences typed here into the save (without starting it), then
  // hands the press to the runtime, which performs it with the scene graph.
  function handOverToRuntime(action) {
    const name = normalizePlayerName(playerName);
    persist({ ...(name ? { playerName: name } : {}), playStyle, dataConsent });
    queueRuntimeStartAction(action);
    resumeSaves();
    setRuntimeActive(true);
  }

  function startCase(caseId) {
    handOverToRuntime({ type: "case", caseId });
  }

  function startNewGamePlus() {
    handOverToRuntime({ type: "new-game-plus" });
  }

  // GameRuntime reads `started` from the save, so a paused save handed to it
  // unchanged renders the intro a second time and 이어하기 takes two clicks.
  // The shell has to write the resume itself, the way the runtime's own
  // resumeSavedGame does. persist() cannot be reused: it clamps started to
  // false, which is the whole point of that clamp for preference writes.
  function persistResumedRun() {
    const current = readShellSave();
    if (!current) return;
    if (!writeSaveState(createResumedSave(current), { force: true }).saved) {
      setSaveStatus(shellNotices.save.unavailable);
    }
  }

  function resumeSavedGame() {
    noteReturnResume();
    persistResumedRun();
    resumeSaves();
    setRuntimeActive(true);
  }

  function setOperatorOrigin(value) {
    const nextOrigin = getOperatorProfiles().some((profile) => profile.id === value) ? value : "courier";
    setOperatorOriginState(nextOrigin);
    writeStoredValue(OPERATOR_ORIGIN_KEY, nextOrigin);
  }

  const introView = createIntroViewModel({
    AdaptiveMusic,
    playerName,
    setPlayerName,
    playStyle,
    setPlayStyle,
    dataConsent,
    setDataConsent,
    operatorOrigin,
    setOperatorOrigin,
    sessionCode,
    isOnline,
    hasResumableSave,
    returnVisit,
    lastSavedAt: saved?.savedAt ?? "",
    log: Array.isArray(saved?.log) ? saved.log : [],
    caseResults: saved?.caseResults ?? {},
    completedCases: saved?.completedCases ?? [],
    currentCase: saved?.currentCase ?? SEASON_ENTRY_CASE,
    nodeId: saved?.nodeId,
    openingLegacy: saved?.openingLegacy ?? null,
    newGamePlusUnlocked: readStoredValue(NEW_GAME_PLUS_KEY, "false") === "true",
    // Read once: it is every case summary of a finished season, and this
    // object is rebuilt on each keystroke in the name field.
    newGamePlusMemory,
    seasonRecord: newGamePlusRecord,
    runId: saved?.runId ?? null,
    nextParticipantMessage: readStoredValue(NEXT_PARTICIPANT_MESSAGE_KEY, ""),
    startGame,
    startCase,
    startNewGamePlus,
    resumeSavedGame,
    persist,
    setShowRanking,
    setShowBoard,
    pendingTelemetry,
    setPendingTelemetry,
    // The same always-mounted region the runtime draws (components/SaveStatus.jsx).
    renderSaveStatus: () => (
      <div className="save-status-region" role="status" aria-live="polite" aria-atomic="true">
        {saveStatus && <p className="save-status">{saveStatus}</p>}
      </div>
    ),
  });

  return (
    <>
      <IntroScreen view={introView} />
      {adminSheet}
    </>
  );
}
