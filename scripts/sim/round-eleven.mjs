import { CASE_SEQUENCE } from "../../src/gameCases.js";
import { ACT_START_CASES } from "../../src/gauntlet/actCardGate.js";
import { AUDIT_LIMIT, SMOOTH_LIMIT } from "../../src/gauntlet/auditRisk.js";
import { RELICS } from "../../src/gauntlet/relics.js";
import { RELIC_BOOSTS } from "../../src/gauntlet/relicsNext.js";
import { STANCE_CHARGE } from "../../src/gauntlet/gauntletEngine.js";

/**
 * The pure pieces of the 게임성 11차 measurements (cp-archive 메모-20261202
 * 게임성-11차-후보.md): 11-c's act lines and 11-f's timeout share
 * (report-near-miss.mjs), 11-d's late tool draft (check-endings.mjs). Read
 * only: nothing here plays, draws or writes.
 */

/** 11-f: an act whose BUSTs are timeouts more than this often is marked (the decision's line, 결정-20261202 Q6). */
export const TIMEOUT_FLAG = 0.1;

/** 11-d: the drafts counted as late are those answered after this case closed. */
export const LATE_DRAFT_AFTER = "case10";

const START_AT = ACT_START_CASES.map((caseId) => CASE_SEQUENCE.indexOf(caseId));

/** The act (1-8) a case is played in, 0 for the prologues, null for an unknown id. 8막 runs to the finale. */
export function actOf(caseId) {
  const at = CASE_SEQUENCE.indexOf(caseId);
  if (at < 0) return null;
  return START_AT.reduce((act, start, index) => (at >= start ? index + 1 : act), 0);
}

/** The first and last case of an act, as ids. */
export function actSpan(act) {
  const ids = CASE_SEQUENCE.filter((caseId) => actOf(caseId) === act);
  return ids.length ? [ids[0], ids.at(-1)] : null;
}

/**
 * What each closed case banked, by act: the vault at its close less the vault
 * the case before handed on (its close, less a 보상금 paid there -- the
 * summary's `covered`). `caseDynamics` and `caseResults` are `playSeason`'s.
 * Returns act -> { gain, cases }.
 */
export function actVaultGains(caseDynamics = {}, caseResults = {}) {
  const byAct = new Map();
  let handedOn = 0;
  for (const caseId of CASE_SEQUENCE) {
    const close = caseDynamics[caseId];
    if (!close) continue;
    const vault = Number(close.vault) || 0;
    const act = actOf(caseId);
    const row = byAct.get(act) ?? { gain: 0, cases: 0 };
    row.gain += vault - handedOn;
    row.cases += 1;
    byAct.set(act, row);
    handedOn = vault - (Number(caseResults[caseId]?.covered?.cost) || 0);
  }
  return byAct;
}

/** Timeouts among the BUSTs (`busts` as report-near-miss tallies them), null with none. */
export function timeoutShare(busts = {}) {
  const total = Object.values(busts).reduce((sum, value) => sum + value, 0);
  return total ? (busts.timeout ?? 0) / total : null;
}

const pct = (share) => (share === null || share === undefined ? "-" : `${(share * 100).toFixed(1)}%`);

/**
 * One act's line (11-c, 11-f). `pushBust` is the BUST share of the 1st, 2nd and
 * 3rd push (pushIndexRates), `timeout` the timeout share of the act's BUSTs,
 * `timeoutListens` / `timeoutHeat` the same for the hands that listen to the
 * heartbeat and those that cash at a heat. Marked ◆ past TIMEOUT_FLAG.
 */
export function formatActRow({ act, windows = 0, bust = null, pushBust = [], vaultPerCase = null, timeout = null, timeoutListens = null, timeoutHeat = null }) {
  const span = actSpan(act);
  const name = act === 0 ? "prologue" : `act ${act}`;
  const cases = span ? `${span[0]}-${span[1]}` : "?";
  const flag = timeout !== null && timeout > TIMEOUT_FLAG ? " ◆ timeout > 10%" : "";
  return [
    `${name.padEnd(8)} ${cases.padEnd(21)}`,
    String(windows).padStart(7),
    pct(bust).padStart(7),
    [0, 1, 2].map((index) => pct(pushBust[index] ?? null)).join("/").padStart(20),
    (vaultPerCase === null ? "-" : String(Math.round(vaultPerCase))).padStart(9),
    `${pct(timeout)} (${pct(timeoutListens)}/${pct(timeoutHeat)})`.padStart(24),
  ].join(" ") + flag;
}

/** The header over formatActRow's lines. */
export const ACT_HEADER = [
  `${"act".padEnd(8)} ${"cases".padEnd(21)}`,
  "n".padStart(7),
  "bust".padStart(7),
  "BUST push 1/2/3".padStart(20),
  "vault/case".padStart(9),
  "timeout (listens/heat)".padStart(24),
].join(" ");

/**
 * The most-held tool over some seasons' tool lists. A tie at the top is a tie
 * (11-d): `label` reads 「동점(a=b)」 instead of the first by name.
 */
export function topHeldTool(lists = []) {
  const held = new Map();
  for (const relics of lists) for (const id of relics) held.set(id, (held.get(id) ?? 0) + 1);
  const most = Math.max(0, ...held.values());
  const tied = [...held.entries()].filter(([, count]) => count === most && most > 0).map(([id]) => id).sort((a, b) => a.localeCompare(b));
  const label = tied.length === 0 ? "(none)" : tied.length === 1 ? tied[0] : `동점(${tied.join("=")})`;
  return { top: tied.length === 1 ? tied[0] : null, tied, count: most, label };
}

/** The tool sets the seasons ended on, as sorted keys: how many kinds, and the commonest's share. */
export function toolCombos(builds = []) {
  const kinds = new Map();
  for (const relics of builds) {
    const key = [...relics].sort((a, b) => a.localeCompare(b)).join("+") || "(none)";
    kinds.set(key, (kinds.get(key) ?? 0) + 1);
  }
  const [topKey, topCount] = [...kinds.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0] ?? ["(none)", 0];
  return { kinds: kinds.size, top: topKey, topShare: builds.length ? topCount / builds.length : null };
}

/**
 * 11-d: from one season's `caseDynamics`, the case closes after `after` and
 * how many of them held a tool the close before held and this one did not
 * (a tool put down for another: a swap). A close with the same tools kept
 * every draft it answered (or passed it).
 */
export function lateSwaps(caseDynamics = {}, after = LATE_DRAFT_AFTER) {
  const from = CASE_SEQUENCE.indexOf(after);
  let closes = 0;
  let swapped = 0;
  let before = caseDynamics[after]?.relics ?? null;
  for (const caseId of CASE_SEQUENCE.slice(from + 1)) {
    const relics = caseDynamics[caseId]?.relics;
    if (!relics) continue;
    if (before) {
      closes += 1;
      if (before.some((id) => !relics.includes(id))) swapped += 1;
    }
    before = relics;
  }
  return { closes, swapped };
}

/** 11-d's line for one archetype: kinds of end-of-season sets, the commonest's share, late swaps. */
export function formatDraftRow(name, { kinds, topShare }, { closes, swapped }) {
  return `${name} ${kinds} kind${kinds === 1 ? "" : "s"} (top ${pct(topShare)}), swapped after ${LATE_DRAFT_AFTER} ${pct(closes ? swapped / closes : null)} of ${closes} closes`;
}

/**
 * 11-d 재측정 (결정 Q-J (1), 2026-12-02): what a season has needed each tool
 * for, counted off each settled verdict as report:endings' tool table counts
 * it (`toolTable.see` in check-endings.mjs): the rule a tool softens, as it is
 * dealt; INSURANCE a lost pot, ENCORE a streak a bust ended, METRONOME a
 * streak a change of type ended, FIELD NOTES a type held but not yet grown,
 * AUDIT CONTACT an audit one short of its limit, TESTIMONY a window the clock
 * bust. `weight` is what one sighting adds.
 *
 * 게임성 20차 20-b (12-08, Q20-b2 (1)): with the board it was played on
 * (`board`: `{ run, window }`), a paid cash also counts for every tool whose
 * G4 condition (relicsNext.js RELIC_BOOSTS) it met, held or not, under
 * `pay:<id>` (`needOf` adds it). Without it TESTIMONY was counted only on a
 * clock bust, which the bot never has, so the season-need hand put it down
 * in 97% of seasons although check:pressure measures it +15.6% (5th); with it
 * TESTIMONY is held in every season and HEAT SINK falls 93.8 -> 64.8%
 * (cp-archive 메모-20261208 20차-측정.md 4절). METRONOME's G21 「held past」
 * board is not read here (the engine's streak count), so its count is low.
 */
export function countNeed(need, verdict, weight = 1, board = null) {
  const add = (key) => {
    need[key] = (need[key] ?? 0) + weight;
  };
  for (const mutation of verdict.nextMutations ?? []) add(mutation.id);
  if (verdict.outcome === "bust" && (verdict.lostPot ?? 0) + (verdict.insuredPot ?? 0) > 0) add("tool:insurance");
  if (verdict.logic?.move === "bust") add("tool:encore");
  if (verdict.logic?.move === "break") add("tool:metronome");
  if (verdict.logic?.move === "build" && verdict.logic.held > 1) add("tool:fieldNote");
  if ((verdict.audit?.level ?? verdict.audit?.count ?? 0) >= (verdict.audit?.level === undefined ? AUDIT_LIMIT : SMOOTH_LIMIT) - 1) add("tool:auditContact");
  if (verdict.cause === "creep" || verdict.cause === "timeout") add("tool:testimony");
  const cash = board ? readBoostCash(verdict, board) : null;
  if (cash) for (const [id, { when }] of Object.entries(RELIC_BOOSTS)) if (when(cash)) add(`pay:${id}`);
  return need;
}

/** 20-b: what the tools' G4 conditions read off a paid cash (gauntletEngine.js resolveWindow's `readRelicBoost` call), rebuilt from the verdict and its board; null for anything else. */
export function readBoostCash(verdict, { run, window } = {}) {
  if (verdict?.outcome !== "cash" || !(verdict.pot > 0) || !run) return null;
  const seconds = Number(window?.schema?.seconds) || Number(run.schema?.seconds) || 1;
  return {
    gauge: verdict.gauge,
    pushes: verdict.pushes,
    move: verdict.logic?.move,
    heldPast: false,
    streak: verdict.logic?.streak ?? 0,
    afterBust: run.lastOutcome === "bust",
    mutations: run.schema?.mutations ?? [],
    clockLeft: 1 - (Number(verdict.elapsed) || 0) / Math.max(1, seconds),
    focusMode: verdict.focus?.mode,
    focusCharged: (verdict.focus?.charge ?? 0) >= STANCE_CHARGE,
  };
}

/** How much a season has needed a tool so far (`countNeed`'s key for it). */
export const needOf = (need, id) => (need[RELICS[id]?.softens?.mutation ?? `tool:${id}`] ?? 0) + (need[`pay:${id}`] ?? 0);

/** The ways the 11-d measuring bot puts a tool down: the fixed order (the default bot), the season's need, the need of the act it is in. */
export const DROP_MODES = Object.freeze(["order", "season", "act"]);

/**
 * 11-d 재측정: a season bot's way of putting a tool down when its slots are
 * full (`createSeasonBot`'s `drop`, `takeIntoSlots`' `tools.weakest`). The
 * least needed goes -- the tool with the lowest expected use for this hand
 * under the rules it has been dealt -- and a tie goes by `order` (the bot's
 * RELIC_DROP_ORDER, weakest first), so a hand that has needed nothing puts
 * down what the default bot would.
 *
 * "season" counts the whole season so far (report:endings' "the least-needed
 * put down" rows). "act" reads the rules of the act it is in: as each act
 * opens (ACT_START_CASES) what came before counts half (`ACT_CARRY`), so the
 * hand turns towards the rules its act deals. "order" is the default bot and
 * returns null: no tracker, the season played as check:endings plays it.
 *
 * Returns a factory: one tracker a season, `{ enterCase, see, weakest, need }`.
 */
export const ACT_CARRY = 0.5;
export function createNeedDrop(mode = "season", order = []) {
  if (!DROP_MODES.includes(mode)) throw new Error(`drop mode: ${mode} (one of ${DROP_MODES.join(", ")})`);
  if (mode === "order") return null;
  const rank = (id) => order.indexOf(id);
  return () => {
    const need = {};
    return {
      need,
      enterCase(caseId) {
        if (mode !== "act" || !ACT_START_CASES.includes(caseId)) return;
        for (const key of Object.keys(need)) need[key] *= ACT_CARRY;
      },
      see(verdict, board = null) {
        countNeed(need, verdict, 1, board);
      },
      weakest(ids) {
        return ids.reduce((low, id) => {
          const gap = needOf(need, id) - needOf(need, low);
          return gap < 0 || (gap === 0 && rank(id) < rank(low)) ? id : low;
        });
      },
    };
  };
}

/**
 * 11-b (결정 Q-F (1), 2026-12-02): CASCADE boards against the other boards,
 * like with like. 「bust on them 8.4% (every board 10.7%)」 read as CASCADE
 * being safer, but a CASCADE board never follows a bust (the board after one
 * is BLACKOUT, which a link skips) and comes more often to the hands that
 * listen to the heartbeat (cp-archive 메모-20261202 11ab-측정.md). The split
 * counts both kinds of board over the same conditions: every board, the
 * hands that listen and those that do not, the boards right after a cash,
 * and the boards with no rule but (for CASCADE) the link.
 */
const CASCADE_SPLITS = ["all", "listens", "deaf", "afterCash", "bare"];
const newPair = () => ({ cascade: { boards: 0, busts: 0 }, other: { boards: 0, busts: 0 } });

export function newCascadeSplit() {
  return Object.fromEntries(CASCADE_SPLITS.map((key) => [key, newPair()]));
}

/**
 * A season's watcher: hand it every settled window in order (`watch`'s
 * `{ verdict, board }`); `close(into, listens)` adds the season to a split,
 * its boards under the listening or the deaf hands.
 */
export function cascadeSeason() {
  const season = newCascadeSplit();
  let previous = null;
  const watch = ({ verdict, board }) => {
    const mutations = board?.mutations ?? [];
    const side = mutations.includes("cascade") ? "cascade" : "other";
    const bust = verdict.outcome === "bust" ? 1 : 0;
    const keys = ["all", ...(previous === "cash" ? ["afterCash"] : []), ...(mutations.every((id) => id === "cascade") ? ["bare"] : [])];
    for (const key of keys) {
      season[key][side].boards += 1;
      season[key][side].busts += bust;
    }
    previous = verdict.outcome;
  };
  const close = (into, listens) => {
    for (const key of ["all", "afterCash", "bare"]) addPair(into[key], season[key]);
    addPair(into[listens ? "listens" : "deaf"], season.all);
    return into;
  };
  return { watch, close };
}

function addPair(into, from) {
  for (const side of ["cascade", "other"]) {
    into[side].boards += from[side].boards;
    into[side].busts += from[side].busts;
  }
}

/** The split as one line: BUST on CASCADE boards / on the others, for each condition. */
export function formatCascadeSplit(split) {
  const rate = ({ boards, busts }) => (boards ? `${((busts / boards) * 100).toFixed(1)}%` : "-");
  const names = { all: "every board", listens: "hands that listen", deaf: "hands that do not", afterCash: "right after a cash", bare: "no other rule" };
  return `BUST on CASCADE / other boards: ${CASCADE_SPLITS.map((key) => `${names[key]} ${rate(split[key].cascade)} / ${rate(split[key].other)} (${split[key].cascade.boards}/${split[key].other.boards})`).join(", ")}`;
}
