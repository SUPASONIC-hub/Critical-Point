import { normalizeSavedText, SAVE_SCHEMA_VERSION, SAVE_STATE_KEYS } from "../appConfig.js";
import { SEASON_ENTRY_CASE, SEASON_ENTRY_NODE } from "../gameCases.js";
import { cognitionLabels, initialResources, triggerLabels } from "../gameConstants.js";
import { makeEmptyScores } from "../gameLogic.js";
import { layCasePeak, normalizeRunState, RUN_INITIAL_STATE, serializeRunState, stampCaseOpen } from "../gauntlet/gauntletEngine.js";
import { fill } from "../locale.js";
import seasonLines from "../copy/seasonLines.js";
import { getEndingTwistActs } from "../gauntlet/actTwists.js";
import { thirtyFourByDefault } from "../gauntlet/nextTableRules.js";
import { ENDING_NAMES } from "../runtimeSystems.js";
import { normalizeWeekRuleId, pickSeasonWeekRule, weekEditionAt } from "../gauntlet/weeklyRules.js";
import { getAccessibility } from "./accessibilitySettings.js";
import { createOpeningResources, OPENING_ECHO, openingEcho } from "./openingState.js";
import { weeklyRuleNow } from "./weeklyClock.js";
import { weekRuleChoice } from "./weeklyRuleChoice.js";

/**
 * The run, defined once.
 *
 * A run is the fields below. Each row says where the field is kept in the save
 * (or that it is not), what it is read as when a save is loaded, what it is
 * when nothing has happened yet, and what each of the four transitions that
 * replace a run does to it:
 *
 *   newGame     시작 / NEW GAME+: a new run of the season, on this device's setup.
 *   openCase    a case opened from the intro or the result page, inside the run.
 *   jumpToNode  a scene entered directly: the debug jump and a replay link.
 *   reset       초기화: the run and what the player set up for it, both gone.
 *
 * Until 2026-10 these were four lists of `setX(...)` calls -- `startGame`,
 * `startCaseNow`, `startAtNode`, `reset` -- each with a save payload typed out
 * beside it, and nothing held a list to its payload or to the other lists. They
 * drifted three times that were found: a new game reset everything but the
 * echo, a reset left the stale-tab lock on, and the payload for a new game
 * held an echo the run did not. A field is now reset by a rule in its row, the
 * state change and the save payload are both read off the patch that rule
 * produces (`runTransition`, `toSavePatch`), and a field added without a rule
 * for every transition fails the unit test instead of the player.
 *
 * A rule is `KEEP`, `FRESH` (the row's `fresh` value), or a function of the
 * event and the run as it stands. The events carry what only the caller knows:
 * the clock, a new id, the scene a case opens on.
 */
export const KEEP = Symbol("keep");
export const FRESH = Symbol("fresh");

export { OPENING_ECHO };

const given = (key) => (event) => event[key];
const now = (event) => event.now;
const emptyTriggers = () => makeEmptyScores(triggerLabels);
const emptyCognition = () => makeEmptyScores(cognitionLabels);
/**
 * The table a run opens on, with the two marks a start can give it: NEW GAME+
 * (`veteran`) and story mode (`story`, the comfort setting as it stood at the
 * start). The engine's own opening table when it has neither.
 */
const openingTable = (veteran, story, weekRule = null, runId = null, lastEnding = null) => {
  const week = story ? null : normalizeWeekRuleId(weekRule);
  // G36: a NEW GAME+ season's act twists are placed by its run id (caseRules.js `readTwistShuffle`).
  // 15-d (RULES_MARK 34): and one group of them by the ending the season before reached.
  const ending = typeof lastEnding === "string" && lastEnding && thirtyFourByDefault() ? { lastEnding } : null;
  const seed = veteran && typeof runId === "string" && runId ? { twistSeed: runId, ...ending } : null;
  // 17-a: a season that takes NEAR WALL or CRISIS WEEK from 2026-W50 on is stamped with the second edition of its numbers (weeklyRules.js).
  // 18-a: one that takes any rule of the week from 2026-W51 on, with the third: those numbers, and 8막's signature asked and counted (caseRules.js).
  const edition = weekEditionAt(weeklyRuleNow(), week);
  return veteran || story || week ? { ...RUN_INITIAL_STATE, veteran, story, weekRule: week, ...(edition ? { weekEdition: edition } : {}), ...seed } : RUN_INITIAL_STATE;
};
/**
 * 15-d (RULES_MARK 34): the line after a NEW GAME+ season's opening echo that
 * says which acts the last ending moved (actTwists.js `ENDING_TWIST_ORDERS`),
 * or null where it moves none or the page does not play 34. The ending is
 * named in the page's language (src/copy/seasonLines.js `twistEcho`).
 */
export function getTwistEcho(lastEnding) {
  const acts = thirtyFourByDefault() ? getEndingTwistActs(lastEnding) : [];
  // Every ending moves two to five twists (ENDING_TWIST_ORDERS).
  const line = seasonLines.twistEcho[["two", "three", "four", "five"][acts.length - 2]];
  if (!line) return null;
  const [a, b, c, d, e] = acts;
  return fill(line, { ending: ENDING_NAMES[lastEnding] ?? lastEnding, a, b, c, d, e });
}
/** The route a case opened on with no case before it (F1 step 2): its scene, or the season's first. */
const seasonRoute = (nodeId = SEASON_ENTRY_NODE) => ({ after: null, rank: null, nodeId: nodeId || SEASON_ENTRY_NODE });

export const RUN_FIELDS = {
  runId: {
    save: "runId",
    load: (saved, context) => saved?.runId || context.runId,
    fresh: (event) => event.runId,
    newGame: FRESH,
    openCase: KEEP,
    // A debug jump is a run of its own; a replay is somebody's run being looked at.
    jumpToNode: given("runId"),
    reset: FRESH,
  },
  playerName: {
    save: "playerName",
    load: (saved) => saved?.playerName ?? "",
    fresh: () => "",
    newGame: given("playerName"),
    openCase: KEEP,
    jumpToNode: KEEP,
    reset: FRESH,
  },
  playStyle: {
    save: "playStyle",
    load: (saved) => saved?.playStyle ?? "instinct",
    fresh: () => "instinct",
    newGame: KEEP,
    openCase: KEEP,
    jumpToNode: KEEP,
    reset: FRESH,
  },
  dataConsent: {
    save: "dataConsent",
    // Ticked until the player unticks it: a device with no save starts with the
    // box on. A save answers for itself, and there only `true` is consent.
    load: (saved) => (saved ? saved.dataConsent === true : true),
    fresh: () => true,
    newGame: KEEP,
    openCase: KEEP,
    jumpToNode: KEEP,
    reset: FRESH,
  },
  // Kept under a key of its own (OPERATOR_ORIGIN_KEY), not in the save.
  operatorOrigin: {
    save: null,
    load: (_saved, context) => context.operatorOrigin,
    fresh: () => "courier",
    newGame: KEEP,
    openCase: KEEP,
    jumpToNode: KEEP,
    reset: FRESH,
  },
  // The id this device's telemetry rows are filed under. A reset ends it.
  sessionId: {
    save: null,
    load: (_saved, context) => context.sessionId,
    fresh: (event) => event.sessionId,
    newGame: KEEP,
    openCase: KEEP,
    jumpToNode: KEEP,
    reset: FRESH,
  },
  started: {
    save: "started",
    load: (saved) => saved?.started ?? false,
    fresh: () => false,
    newGame: () => true,
    openCase: () => true,
    jumpToNode: () => true,
    reset: FRESH,
  },
  isPausedSave: {
    save: "paused",
    load: (saved) => saved?.paused ?? false,
    fresh: () => false,
    newGame: FRESH,
    openCase: FRESH,
    jumpToNode: FRESH,
    reset: FRESH,
  },
  currentCase: {
    save: "currentCase",
    load: (saved) => saved?.currentCase ?? SEASON_ENTRY_CASE,
    fresh: () => SEASON_ENTRY_CASE,
    newGame: FRESH,
    openCase: given("caseId"),
    jumpToNode: given("caseId"),
    reset: FRESH,
  },
  completedCases: {
    save: "completedCases",
    load: (saved) => saved?.completedCases ?? [],
    fresh: () => [],
    newGame: FRESH,
    openCase: KEEP,
    // Every case before the one jumped into, so the roadmap is open that far.
    jumpToNode: given("completedCases"),
    reset: FRESH,
  },
  // A jump keeps the clues, results and feedback of the run it was made from.
  // The debug jump takes a new run id and still carries them; see the report
  // this refactor was made with before changing that.
  discoveredClues: {
    save: "discoveredClues",
    load: (saved) => saved?.discoveredClues ?? [],
    fresh: () => [],
    newGame: FRESH,
    openCase: KEEP,
    jumpToNode: KEEP,
    reset: FRESH,
  },
  caseResults: {
    save: "caseResults",
    load: (saved) => saved?.caseResults ?? {},
    fresh: () => ({}),
    newGame: FRESH,
    openCase: KEEP,
    jumpToNode: KEEP,
    reset: FRESH,
  },
  playtestFeedback: {
    save: "playtestFeedback",
    load: (saved) => saved?.playtestFeedback ?? {},
    fresh: () => ({}),
    newGame: FRESH,
    openCase: KEEP,
    jumpToNode: KEEP,
    reset: FRESH,
  },
  nodeId: {
    save: "nodeId",
    load: (saved) => saved?.nodeId ?? SEASON_ENTRY_NODE,
    fresh: () => SEASON_ENTRY_NODE,
    newGame: FRESH,
    openCase: given("nodeId"),
    jumpToNode: given("nodeId"),
    reset: FRESH,
  },
  resources: {
    save: "resources",
    load: (saved) => saved?.resources ?? initialResources,
    fresh: () => initialResources,
    // The origin's opening hand belongs to the season's first scene.
    newGame: (_event, run) => createOpeningResources(run.operatorOrigin),
    openCase: given("resources"),
    jumpToNode: FRESH,
    reset: FRESH,
  },
  log: {
    save: "log",
    load: (saved) => saved?.log ?? [],
    fresh: () => [],
    newGame: FRESH,
    openCase: FRESH,
    jumpToNode: FRESH,
    reset: FRESH,
  },
  triggers: {
    save: "triggers",
    load: (saved) => saved?.triggers ?? emptyTriggers(),
    fresh: emptyTriggers,
    newGame: FRESH,
    openCase: FRESH,
    jumpToNode: FRESH,
    reset: FRESH,
  },
  cognition: {
    save: "cognition",
    load: (saved) => saved?.cognition ?? emptyCognition(),
    fresh: emptyCognition,
    newGame: FRESH,
    openCase: FRESH,
    jumpToNode: FRESH,
    reset: FRESH,
  },
  openingLegacy: {
    save: "openingLegacy",
    load: (saved) => saved?.openingLegacy ?? null,
    fresh: () => null,
    newGame: FRESH,
    openCase: given("openingLegacy"),
    jumpToNode: FRESH,
    reset: FRESH,
  },
  echo: {
    save: "echo",
    load: (saved) => normalizeSavedText(saved?.echo) || openingEcho(),
    fresh: () => openingEcho(),
    // A season begun with NEW GAME+ opens on the line its caller chose from
    // how the last season ended (newGamePlusCarry.getOpeningEcho); every other
    // start, and a NEW GAME+ with nothing to carry, on the opening line.
    // 15-d: and the line that says which acts the last ending moved (`getTwistEcho`), after it.
    newGame: (event) => {
      const echo = (event.veteran === true && normalizeSavedText(event.echo).trim()) || openingEcho();
      const twist = event.veteran === true ? getTwistEcho(event.lastEnding) : null;
      return twist ? `${echo} ${twist}` : echo;
    },
    openCase: given("echo"),
    jumpToNode: given("echo"),
    reset: FRESH,
  },
  nodeEnteredAt: {
    save: "nodeEnteredAt",
    load: (saved, context) => (Number.isFinite(saved?.nodeEnteredAt) ? saved.nodeEnteredAt : context.now),
    fresh: now,
    newGame: FRESH,
    openCase: FRESH,
    jumpToNode: FRESH,
    reset: FRESH,
  },
  // The run's gauntlet: pot, vault, and the rules the next window is dealt
  // from. Saved under `dynamics`, the key the save format reserves for it.
  gauntletRun: {
    save: "dynamics",
    toSave: serializeRunState,
    // A save whose table is null is the one 시작 wrote from the pre-start shell
    // (shellStartSave.js): a run with no table yet. The shell cannot stamp the
    // story mark -- the table is the engine's, and the engine is not in the
    // entry chunk -- so the opening table is made here, as the device's
    // setting stands. Any table the save does hold keeps the mark it has.
    // The week's rule is stamped here for the same reason (D2: on by default,
    // unless this device turned it down on the start screen, 결정 27; off for a
    // device's first season unless it was taken up there, E-8).
    // The opening snapshot (S3) is stamped on that table too, with the case
    // and the hand the shell's save holds.
    load: (saved) => {
      if (saved?.dynamics !== null) return normalizeRunState(saved?.dynamics);
      const story = getAccessibility().storyMode;
      const table = openingTable(false, story, pickSeasonWeekRule(weeklyRuleNow(), { ...weekRuleChoice(), story }));
      return stampCaseOpen(table, { caseId: saved?.currentCase ?? SEASON_ENTRY_CASE, resources: saved?.resources ?? initialResources, route: seasonRoute(saved?.nodeId) });
    },
    fresh: () => RUN_INITIAL_STATE,
    // A run begun with NEW GAME+ is marked: its table has every rule from the
    // first window, where a plain start turns them on case by case
    // (gauntlet/tableUnlocks.js). The mark is the run's, not the device's.
    // The story mark is the caller's reading of the comfort setting. The
    // season's first case is played from here without being opened, so this is
    // where it gets its mark; every later case gets its own as it opens.
    // The week's rule is the caller's too (createRunLifecycle.startGame): the
    // week the season starts in, unless the player turned it down. Kept to the
    // season's end, across a week's end (D3).
    // The season's first case opens here, so its opening snapshot (S3) is
    // stamped here, on the hand the `resources` row deals it.
    newGame: (event, run) => stampCaseOpen(openingTable(event.veteran === true, event.story === true, event.weekRule, event.runId, event.lastEnding), { caseId: SEASON_ENTRY_CASE, resources: createOpeningResources(run.operatorOrigin), route: seasonRoute() }),
    // A closed case keeps its REBOOT board and its relic draft; an abandoned
    // one forfeits its pot (gauntletEngine.openCaseRun, done by the caller).
    openCase: given("gauntletRun"),
    // A peak case's first board is a peak (C-10), as it would be had the case been opened.
    jumpToNode: (event) => stampCaseOpen(layCasePeak(openingTable(false, event.story === true), event.caseId), { caseId: event.caseId, resources: initialResources, route: seasonRoute(event.nodeId) }),
    reset: FRESH,
  },
  // The queue the telemetry sender empties. The save holds it; the sender's
  // own ref is what a write reads (useAppPersistence.persist).
  pendingTelemetry: {
    save: "pendingTelemetry",
    load: (saved) => saved?.pendingTelemetry ?? [],
    fresh: () => [],
    newGame: KEEP,
    openCase: KEEP,
    jumpToNode: KEEP,
    reset: FRESH,
  },
  // When the last write landed. The save's own `savedAt` is stamped by the write.
  lastSavedAt: {
    save: null,
    load: (saved) => saved?.savedAt ?? "",
    fresh: () => "",
    newGame: KEEP,
    openCase: KEEP,
    jumpToNode: KEEP,
    reset: FRESH,
  },
  // The error the recovery notice is about. It is in the save only while the
  // notice stands: written by the error path, and by a write that clears it.
  lastRecoveredError: {
    save: "lastError",
    patchOnly: true,
    load: (saved) => saved?.lastError ?? null,
    fresh: () => null,
    newGame: FRESH,
    openCase: KEEP,
    jumpToNode: KEEP,
    reset: FRESH,
  },
  // The reveal over the scene a commit just left. Never saved.
  decisionReveal: {
    save: null,
    load: () => null,
    fresh: () => null,
    newGame: FRESH,
    openCase: FRESH,
    jumpToNode: FRESH,
    reset: FRESH,
  },
  // Set when this tab's run is older than the save: another tab moved on. The
  // tab stops -- no table, no writes -- until it reloads from storage. A new
  // run is this tab's own, and a reset leaves storage with nothing to be behind.
  staleSave: {
    save: null,
    load: () => false,
    fresh: () => false,
    newGame: FRESH,
    openCase: KEEP,
    jumpToNode: KEEP,
    reset: FRESH,
  },
  // Asked for by the last page (a reset that reloaded), or by a save that could not be read.
  showRecoveryCenter: {
    save: null,
    load: (_saved, context) => context.openRecovery,
    fresh: () => false,
    newGame: FRESH,
    openCase: KEEP,
    jumpToNode: KEEP,
    reset: FRESH,
  },
  showErrorLog: {
    save: null,
    load: (_saved, context) => context.openRecovery,
    fresh: () => false,
    newGame: FRESH,
    openCase: KEEP,
    // The debug jump is pressed from inside the panel it closes.
    jumpToNode: FRESH,
    reset: FRESH,
  },
};

export const RUN_FIELD_NAMES = Object.keys(RUN_FIELDS);
export const RUN_TRANSITIONS = ["newGame", "openCase", "jumpToNode", "reset"];

/**
 * The transitions that change a few fields and leave the rest: each is the
 * whole of what it does. `pause` is leaving the table for the intro -- the
 * season map and the recovery notice both do it.
 */
const SMALL_TRANSITIONS = {
  resume: (event) => ({ started: true, isPausedSave: false, nodeEnteredAt: event.now, decisionReveal: null }),
  pause: () => ({ started: false, isPausedSave: true }),
};

/** The run a page starts from: `saved` is the save as loaded and repaired, or null. */
export function initialRunState(saved, context) {
  return Object.fromEntries(RUN_FIELD_NAMES.map((name) => [name, RUN_FIELDS[name].load(saved, context)]));
}

/** What an event changes, as a patch over the run. The rest of the run is kept. */
export function runTransition(run, event) {
  const small = SMALL_TRANSITIONS[event.type];
  if (small) return small(event, run);
  if (!RUN_TRANSITIONS.includes(event.type)) throw new Error(`The run has no transition named ${event.type}.`);
  const patch = {};
  for (const name of RUN_FIELD_NAMES) {
    const field = RUN_FIELDS[name];
    const rule = field[event.type];
    if (rule === KEEP) continue;
    patch[name] = rule === FRESH ? field.fresh(event, run) : rule(event, run);
  }
  return patch;
}

export function applyRunPatch(run, patch) {
  const changed = Object.keys(patch).some((name) => !Object.is(run[name], patch[name]));
  return changed ? { ...run, ...patch } : run;
}

/** The run after the event. */
export function transition(run, event) {
  return applyRunPatch(run, runTransition(run, event));
}

/** A patch over the run, as the keys and values the save holds for it. */
export function toSavePatch(patch) {
  const savePatch = {};
  for (const [name, value] of Object.entries(patch)) {
    const field = RUN_FIELDS[name];
    if (!field) throw new Error(`The run has no field named ${name}.`);
    if (field.save) savePatch[field.save] = field.toSave ? field.toSave(value) : value;
  }
  return savePatch;
}

/**
 * The whole save for a run, key for key what `SAVE_STATE_KEYS` lists. The
 * queue is passed in because the sender's ref is ahead of the run's copy of
 * it between renders, and the stamp because the write decides it.
 */
export function toSavePayload(run, { pendingTelemetry = run.pendingTelemetry, savedAt } = {}) {
  const held = { saveSchemaVersion: SAVE_SCHEMA_VERSION, savedAt };
  for (const name of RUN_FIELD_NAMES) {
    const field = RUN_FIELDS[name];
    if (!field.save || field.patchOnly) continue;
    held[field.save] = field.toSave ? field.toSave(run[name]) : run[name];
  }
  held.pendingTelemetry = pendingTelemetry;
  return Object.fromEntries(SAVE_STATE_KEYS.map((key) => [key, held[key]]));
}

/**
 * `{ type: "patch", patch }` merges fields; `{ type: "set", field, value }`
 * sets one, and takes a function of the old value the way a state setter does.
 * Both hand back the same object when nothing changed, so React skips the render.
 */
export function runReducer(run, action) {
  if (action.type === "patch") return applyRunPatch(run, action.patch);
  if (action.type === "set") {
    const value = typeof action.value === "function" ? action.value(run[action.field]) : action.value;
    return applyRunPatch(run, { [action.field]: value });
  }
  return transition(run, action);
}

/** `setPlayerName`, `setStarted`, ...: one per field, for the callers that set a single thing. */
export function createRunSetters(dispatch) {
  return Object.fromEntries(
    RUN_FIELD_NAMES.map((name) => [
      `set${name[0].toUpperCase()}${name.slice(1)}`,
      (value) => dispatch({ type: "set", field: name, value }),
    ]),
  );
}
