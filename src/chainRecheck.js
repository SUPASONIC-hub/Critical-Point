/**
 * Server checks, phase 3, piece S4 (F1, 서버검증-설계안.md, "10-21 저녁 3단계
 * 점검"): the chain checker's frame. Phase 2 (rankingRecheck.js, #216) shows
 * that each window comes out of its record; it trusts what the record stands
 * on. This reads one run's case rows in CASE_SEQUENCE order and checks that
 * they chain: what a case closed on is what the next case opened on, and inside
 * a case what one decision left is what the next one started from.
 *
 * The answer is a mark, never a refusal (decision 2 (1)), and one mark,
 * `chain-off-log` (question 3 (1)); where the chain broke, and on what, goes in
 * the report the Actions summary prints.
 *
 * What a row carries today is checked; what it does not is counted as not
 * checked ("검증 안 함"), never passed:
 *
 *   inside a case   each entry's `caseId` is its row's case, and its
 *                   `resourcesBefore` is the entry before's `resourcesAfter`.
 *                   The next scene and `resourcesAfter` itself are played
 *                   again by settlementRecheck.js when the checker hands it
 *                   in (`settle`, F1 step 1); the board, the audit and the
 *                   CASCADE need run state the snapshot does not carry yet.
 *   between cases   the run counters in `dynamics` (createRunSummary) only
 *                   move forward and by no more than the windows between:
 *                   `windowIndex` by at least the next case's decisions (more
 *                   is practice windows, which leave no row), `busts` by at
 *                   least the busts that case logged and at most those plus the
 *                   practice windows, `cashes` by at most its windows, `vault`
 *                   and `handVault` never down but by what the case's draft
 *                   paid (C9, `relicDraft.cost`), what a story between
 *                   the two lost (`open.side`, 12-03) and, under IDLE MONEY's
 *                   week (B4), its share of the close before (`getIdleErosion`;
 *                   a practice run restores them,
 *                   the audit takes from what is being secured, not from the
 *                   vault), and the table mark and the week stamp the same.
 *   the opening     the snapshot each case row carries as `dynamics.open`
 *                   (S3, question 8 (1); gauntletEngine's `createCaseOpen`)
 *                   against the close before it, "닫힘 = 다음 열림": the vault
 *                   and its hand share the same (less a G34 payment,
 *                   `open.paid`, and moved by a story between the two,
 *                   `open.side`, sideCarry.js), the window count not behind
 *                   the close and at least the case's decisions behind its
 *                   own close, every tool one the close held or was offering
 *                   (`relicOffer`), NEW GAME+ the same as the case before's;
 *                   when no window but practice lay between (a replay hands
 *                   all of it back), the stance mastery, the logic streak and
 *                   the links (`linksIn` = the close's `linksOut`, none in
 *                   story mode) the same as well. The season's first case
 *                   opens empty: no vault, tools or links, and with no window
 *                   played no busts, cashes, mastery or streak. The opening
 *                   resources are its first decision's `resourcesBefore`.
 *                   LOCK's carry (`focusCarry`, F1 step 2) is the close's
 *                   board read the way openCaseRun reads it: the REBOOT
 *                   board a close deals kept (its marks the close's
 *                   `mutations`), and the stance carry it held; the season's
 *                   first case on a fresh table, neither. A board kept is
 *                   the close's board; a board laid fresh holds neither
 *                   REBOOT nor a stance carry. Read only when no window lay
 *                   between (a replay leaves its own board, a case left half
 *                   way its own). The route a case opened on (`openingRoute`)
 *                   against the case before's result is played again by
 *                   settlementRecheck.js when the checker hands it in
 *                   (`opening`, F1 step 2). Each of the two is counted as
 *                   not checked where it could not be read (UNCHECKED.between):
 *                   a row from a build before them carries them null. A row
 *                   from a build before the snapshot counts all of the
 *                   opening as not checked (UNCHECKED.open).
 *
 * A gap in the rows (a case not delivered, or past retention) breaks no link:
 * the two sides of it are counted as not checked.
 */
import { CASE_SEQUENCE } from "./gameCases.js";
import { getIdleErosion, RULES_MARK_KEY, STANCE_CARRY_MUTATIONS } from "./gauntlet/gauntletEngine.js";
import { normalizePaid } from "./gauntlet/settlementPay.js";
import { normalizeSideCarry } from "./gauntlet/sideCarry.js";

/**
 * What a case row's drafts paid out of the vault (C9): the first decision
 * after a draft carries it (`relicDraft.cost`). The vault and its hand share
 * may be down by this much from the close before, and no more; whether the
 * cost is a price the draft could come to is rankingRecheck.js's
 * `recheckRelicDraft`. Counted here, not imported, so this file keeps to the
 * engine's one import. 14-b (RULES_MARK 28, recordBuy.js): a record bought at
 * the act card is paid the same way, after the case opened, and its first
 * decision carries it (`recordBuy.cost`); a row stamped before 28 cannot have one.
 */
function draftSpend(log, mark = null) {
  const bought = (entry) => (mark === null || mark >= 28 ? Math.max(0, numberOf(entry?.recordBuy?.cost) ?? 0) : 0);
  return (Array.isArray(log) ? log : []).reduce((sum, entry) => sum + Math.max(0, numberOf(entry?.relicDraft?.cost) ?? 0) + bought(entry), 0);
}

/**
 * The one mark the chain adds to a ranking row (question 3 (1)); its only
 * home (rankingRecheck.js points here, check:grants imports it). It goes to
 * ranking_set_recheck_marks with the phase 2 marks in the same call (S6).
 */
export const CHAIN_MARK = "chain-off-log";

/** The six resources a decision moves (resourcesBefore / resourcesAfter). */
const RESOURCE_KEYS = ["time", "capital", "trust", "legitimacy", "humanCost", "fatigue"];

/** The `dynamics` counters the chain between two cases reads. */
const COUNTERS = ["windowIndex", "busts", "cashes", "vault", "handVault"];

/**
 * What this frame cannot check yet, by where it waits. Each is counted once
 * per case (inside) or per link (between) in `unchecked`.
 */
export const UNCHECKED = Object.freeze({
  // The settlement inside a case. With a `settle` checker handed to
  // recheckChain (settlementRecheck.js, F1 step 1: the checker passes it),
  // the next scene and `resourcesAfter` are played again and only what it
  // could not read is counted; the board each window was dealt
  // (buildNextSchema, with LOCK's carry), the audit on the vault and the
  // CASCADE link need run state the opening snapshot does not carry (F1
  // step 2) and are counted on every case. `board` stays first: the report
  // counts the cases by it.
  inside: Object.freeze(["board", "scene", "resourcesAfter", "audit", "cascade"]),
  // F1 step 2's two records of the opening snapshot, counted on a link only
  // where they could not be read: null (a build before them), a replay, a
  // window between the close and the opening, or (`openingRoute`) no
  // `opening` checker handed in.
  between: Object.freeze(["focusCarry", "openingRoute"]),
  // What a row without the snapshot (a build before S3) leaves unchecked.
  open: Object.freeze(["open", "relics", "stanceMastery", "links", "logic", "openingResources", "newGamePlusStart"]),
});

/** What a `settle` checker (settlementRecheck.js) answers of UNCHECKED.inside: counted only where it could not read. */
export const SETTLED_INSIDE = Object.freeze(["scene", "resourcesAfter"]);

const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const numberOf = (value) => (typeof value === "number" && Number.isFinite(value) ? value : null);

function sameResources(left, right) {
  if (!isObject(left) || !isObject(right)) return false;
  return RESOURCE_KEYS.every((key) => numberOf(left[key]) !== null && left[key] === right[key]);
}

/**
 * One case's decisions, chained. A row with no readable log is not checked;
 * a log entry without both resource sets leaves its link not checked.
 */
export function recheckCaseLinks(row, { settled = false } = {}) {
  const log = Array.isArray(row?.decision_log) ? row.decision_log : null;
  if (!log) return { status: "unchecked", breaks: [], unchecked: ["log"] };
  const breaks = [];
  const unchecked = settled ? UNCHECKED.inside.filter((field) => !SETTLED_INSIDE.includes(field)) : [...UNCHECKED.inside];
  // The case opened on the hand its first decision started from (S3).
  const opening = row?.dynamics?.open?.resources;
  if (isObject(opening) && isObject(log[0]?.resourcesBefore) && !sameResources(opening, log[0].resourcesBefore)) {
    breaks.push({ entry: 0, field: "resourcesBefore", expected: opening, found: log[0].resourcesBefore });
  }
  log.forEach((entry, index) => {
    if (!isObject(entry)) {
      breaks.push({ entry: index, field: "entry" });
      return;
    }
    if (entry.caseId !== undefined && entry.caseId !== row.case_id) breaks.push({ entry: index, field: "caseId", expected: row.case_id, found: entry.caseId });
    if (index === 0) return;
    const before = log[index - 1]?.resourcesAfter;
    if (!isObject(before) || !isObject(entry.resourcesBefore)) {
      if (!unchecked.includes("resources")) unchecked.push("resources");
      return;
    }
    if (!sameResources(before, entry.resourcesBefore)) breaks.push({ entry: index, field: "resourcesBefore", expected: before, found: entry.resourcesBefore });
  });
  return { status: breaks.length ? "broken" : "linked", breaks, unchecked };
}

/**
 * 12-03: the story-between-cases carry an opening snapshot holds (`open.side`,
 * sideCarry.js) against the case row before it: `amount` what it moved (0 with
 * none), `broken` when it is there and not one the story after `before` could
 * make -- unreadable, after another case, or a loss deeper than the vault the
 * case before closed on (less a G34 payment).
 */
function readSide(snapshot, before) {
  if (snapshot?.side === undefined) return { amount: 0, broken: false };
  const side = normalizeSideCarry(snapshot.side);
  const paid = normalizePaid(snapshot.paid);
  const vault = (numberOf(before?.dynamics?.vault) ?? 0) - (paid?.caseId === before?.case_id ? paid.cost : 0);
  if (!side || side.after !== before?.case_id || side.amount < -Math.max(0, vault)) return { amount: side?.after === before?.case_id ? side.amount : 0, broken: true };
  return { amount: side.amount, broken: false };
}

const loggedBusts = (log) => log.filter((entry) => entry?.threshold?.busted === true).length;

const sameList = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const STANCES = ["strike", "steady", "expose"];

/** The carry openCaseRun reads off a board's marks: REBOOT kept, and the stance carry on it. */
function carryOf(mutations) {
  return { rebooted: mutations.includes("reboot"), stance: STANCE_CARRY_MUTATIONS.find((id) => mutations.includes(id)) ?? null };
}

/**
 * LOCK's carry the snapshot records (F1 step 2) against what it was read off
 * (`expected`, null when no window-free close is there to read it from), and
 * against the board the snapshot itself opened on: a board kept is the
 * close's (`kept`, its marks), a board laid fresh holds neither REBOOT nor a
 * stance carry. Returns whether it was read.
 */
function recheckFocusCarry(snapshot, expected, kept, breaks) {
  const carry = snapshot.focusCarry;
  if (!isObject(carry) || typeof carry.rebooted !== "boolean") return false;
  const found = { rebooted: carry.rebooted, stance: carry.stance ?? null };
  const board = Array.isArray(snapshot.schema?.mutations) ? snapshot.schema.mutations : null;
  if (board) {
    const fresh = !board.includes("reboot") && !board.some((id) => STANCE_CARRY_MUTATIONS.includes(id));
    if (found.rebooted ? kept && !sameList(board, kept) : !fresh) breaks.push({ field: "open.schema", expected: found.rebooted ? kept : "a fresh board", found: board });
  }
  if (!expected) return Boolean(board);
  if (found.rebooted !== expected.rebooted || found.stance !== expected.stance) breaks.push({ field: "open.focusCarry", expected, found });
  return true;
}

/**
 * The opening snapshot of `after` (S3) against the close of `before`, or
 * against an empty start when `before` is null. Pushes onto `breaks` and
 * `unchecked`; a field the close does not carry (a build before it) leaves
 * its comparison not checked rather than broken.
 */
function recheckOpening(before, after, snapshot, breaks, unchecked) {
  const log = after.decision_log;
  const caseClose = numberOf(after.dynamics.windowIndex);
  if (snapshot.caseId !== after.case_id) breaks.push({ field: "open.caseId", expected: after.case_id, found: snapshot.caseId });
  if (caseClose !== null && numberOf(snapshot.windowIndex) !== null && caseClose - snapshot.windowIndex < log.length) {
    breaks.push({ field: "open.windowIndex", expected: `${caseClose - log.length} or less`, found: snapshot.windowIndex });
  }
  // A first close sent from a replay is the replay's table: not read as the season's.
  if (snapshot.practice === true) {
    unchecked.push("practice", "focusCarry");
    return;
  }
  const relics = Array.isArray(snapshot.relics) ? snapshot.relics : null;
  const links = Array.isArray(snapshot.linksIn) ? snapshot.linksIn : null;
  if (!before) {
    // 12-03: no story lies before the season's first case.
    if (snapshot.side !== undefined) breaks.push({ field: "open.side", expected: null, found: snapshot.side });
    for (const key of ["vault", "handVault"]) {
      if (snapshot[key] !== 0) breaks.push({ field: `open.${key}`, expected: 0, found: snapshot[key] ?? null });
    }
    if (!relics || relics.length) breaks.push({ field: "open.relics", expected: [], found: snapshot.relics ?? null });
    if (!links || links.length) breaks.push({ field: "open.linksIn", expected: [], found: snapshot.linksIn ?? null });
    // Left half way and opened again: the windows of the first try moved these.
    if (snapshot.windowIndex !== 0) {
      unchecked.push("reopened");
      // The board it opened on is still read against its own carry; the carry is not.
      recheckFocusCarry(snapshot, null, null, breaks);
      unchecked.push("focusCarry");
      return;
    }
    // A fresh table: no REBOOT board kept, no stance carried.
    if (!recheckFocusCarry(snapshot, carryOf([]), null, breaks)) unchecked.push("focusCarry");
    for (const key of ["busts", "cashes"]) {
      if (snapshot[key] !== 0) breaks.push({ field: `open.${key}`, expected: 0, found: snapshot[key] ?? null });
    }
    if (!STANCES.every((mode) => snapshot.stanceMastery?.[mode] === 0)) breaks.push({ field: "open.stanceMastery", expected: "none", found: snapshot.stanceMastery ?? null });
    if (snapshot.logic?.streak !== 0 || snapshot.logic?.best !== 0) breaks.push({ field: "open.logic", expected: "none", found: snapshot.logic ?? null });
    return;
  }
  const close = before.dynamics;
  // A draft paid for and the case then opened again (left half way) opens on the vault less what was paid.
  const spent = draftSpend(after.decision_log, numberOf(after.dynamics?.[RULES_MARK_KEY]));
  // G34 (RULES_MARK 9): the case before paid off at its close (`open.paid`) opens on its vault less the price, once.
  const paid = normalizePaid(snapshot.paid);
  if (snapshot.paid !== undefined && (!paid || paid.caseId !== before.case_id)) breaks.push({ field: "open.paid", expected: before.case_id, found: snapshot.paid });
  const owed = paid?.caseId === before.case_id ? paid.cost : 0;
  // 12-03 (sideCarry.js): the story between the two moved the vault by its `amount`, once, never under $0.
  const side = readSide(snapshot, before);
  if (side.broken) breaks.push({ field: "open.side", expected: { after: before.case_id, vault: `${-Math.max(0, (numberOf(close.vault) ?? 0) - owed)} or more` }, found: snapshot.side });
  const opensOn = { vault: numberOf(close.vault) === null ? null : close.vault - owed + side.amount };
  opensOn.handVault = numberOf(close.handVault) === null ? null : Math.min(close.handVault, opensOn.vault ?? close.handVault);
  for (const key of ["vault", "handVault"]) {
    const expected = opensOn[key];
    if (expected === null || snapshot[key] === expected) continue;
    if (spent > 0 && numberOf(snapshot[key]) !== null && snapshot[key] < expected && snapshot[key] >= expected - spent) continue;
    breaks.push({ field: `open.${key}`, expected, found: snapshot[key] ?? null });
  }
  const between = numberOf(close.windowIndex) === null || numberOf(snapshot.windowIndex) === null ? null : snapshot.windowIndex - close.windowIndex;
  if (between !== null && between < 0) breaks.push({ field: "open.windowIndex", expected: `${close.windowIndex} or more`, found: snapshot.windowIndex });
  const held = new Set([...(Array.isArray(close.relics) ? close.relics : []), ...(Array.isArray(close.relicOffer) ? close.relicOffer : [])]);
  if (!relics) breaks.push({ field: "open.relics", expected: "a list", found: snapshot.relics ?? null });
  else if (relics.some((id) => !held.has(id))) {
    // A close from a build before `relicOffer` cannot say what was offered.
    if (Array.isArray(close.relicOffer)) breaks.push({ field: "open.relics", expected: [...held], found: relics });
    else unchecked.push("relics");
  }
  const veteran = close.open?.veteran;
  if (typeof veteran === "boolean" && snapshot.veteran !== veteran) breaks.push({ field: "open.veteran", expected: veteran, found: snapshot.veteran ?? null });
  // Only practice between the two (a replay hands its table back), or nothing.
  const practiceBetween = numberOf(close.practiceWindows) === null || numberOf(snapshot.practiceWindows) === null ? null : snapshot.practiceWindows - close.practiceWindows;
  // LOCK's carry is the close's board only with no window between (a replay's board is its own).
  const closeBoard = Array.isArray(close.mutations) ? close.mutations.filter((id) => typeof id === "string") : null;
  const carried = recheckFocusCarry(snapshot, between === 0 && closeBoard ? carryOf(closeBoard) : null, between === 0 ? closeBoard : null, breaks);
  if (!carried || between !== 0 || !closeBoard) unchecked.push("focusCarry");
  if (between === null || (between !== 0 && practiceBetween !== between)) {
    unchecked.push("reopened");
    return;
  }
  if (!STANCES.every((mode) => snapshot.stanceMastery?.[mode] === close.stanceMastery?.[mode])) breaks.push({ field: "open.stanceMastery", expected: close.stanceMastery ?? null, found: snapshot.stanceMastery ?? null });
  if (numberOf(close.logicStreak) !== null && (snapshot.logic?.streak !== close.logicStreak || snapshot.logic?.best !== close.bestLogic)) {
    breaks.push({ field: "open.logic", expected: { streak: close.logicStreak, best: close.bestLogic }, found: snapshot.logic ?? null });
  }
  if (!Array.isArray(close.linksOut)) unchecked.push("links");
  else {
    const expected = snapshot.story === true ? [] : close.linksOut;
    if (!links || !sameList(links, expected)) breaks.push({ field: "open.linksIn", expected, found: snapshot.linksIn ?? null });
  }
}

/**
 * The link from the case `before` closed on to the case `after`, both rows as
 * stored. `before` null is the run's start: every counter from zero.
 *
 * `opening` (F1 step 2) is the opening route's checker, settlementRecheck.js's
 * `recheckOpeningRoute(after, before)`, handed in like `settle`; without it
 * the route is counted as not checked.
 */
export function recheckCaseGap(before, after, { opening = null } = {}) {
  const close = before ? before.dynamics : {};
  const open = after?.dynamics;
  const log = Array.isArray(after?.decision_log) ? after.decision_log : null;
  if ((before && !isObject(close)) || !isObject(open) || !log) return { status: "unchecked", breaks: [], unchecked: ["dynamics"] };
  const read = (state, key) => (before || state === open ? numberOf(state[key]) : 0);
  const values = Object.fromEntries(COUNTERS.map((key) => [key, { from: read(close, key), to: numberOf(open[key]) }]));
  const unchecked = [];
  const breaks = [];
  const missing = COUNTERS.filter((key) => values[key].from === null || values[key].to === null);
  if (missing.length) unchecked.push(...missing);
  const delta = (key) => (missing.includes(key) ? null : values[key].to - values[key].from);
  const windows = delta("windowIndex");
  const busts = delta("busts");
  const cashes = delta("cashes");
  const own = loggedBusts(log);
  if (windows !== null && windows < log.length) breaks.push({ field: "windowIndex", expected: `+${log.length} or more`, found: windows });
  if (busts !== null && busts < own) breaks.push({ field: "busts", expected: `+${own} or more`, found: busts });
  if (busts !== null && windows !== null && busts > own + Math.max(0, windows - log.length)) breaks.push({ field: "busts", expected: `+${own + Math.max(0, windows - log.length)} or less`, found: busts });
  if (cashes !== null && windows !== null && (cashes < 0 || cashes > Math.max(0, windows - own))) breaks.push({ field: "cashes", expected: `0 to +${Math.max(0, windows - own)}`, found: cashes });
  // A draft's price (C9) is one way down; the other is IDLE MONEY's (B4), a
  // week's device: the close may take at most its share of what the close
  // before left (the vault it held through the case is that less a price).
  // G34 (RULES_MARK 9): and a 보상금 the case before was paid off with, as the opening snapshot carries it.
  const paid = normalizePaid(open.open?.paid);
  // 12-03: and what the story between the two lost, as the opening snapshot carries it (sideCarry.js).
  const sideLoss = before && isObject(open.open) ? Math.max(0, -readSide(open.open, before).amount) : 0;
  const spent = draftSpend(log, numberOf(open[RULES_MARK_KEY])) + (paid && paid.caseId === before?.case_id ? paid.cost : 0) + sideLoss;
  for (const key of ["vault", "handVault"]) {
    const down = spent + (before ? getIdleErosion(close.weekRule, numberOf(close[key]) ?? 0) : 0);
    if (delta(key) !== null && delta(key) < -down) breaks.push({ field: key, expected: down ? `-${down} or more` : "+0 or more", found: delta(key) });
  }
  if (before) {
    for (const key of [RULES_MARK_KEY, "weekRule"]) {
      if ((close[key] ?? null) !== (open[key] ?? null)) breaks.push({ field: key, expected: close[key] ?? null, found: open[key] ?? null });
    }
  }
  if (isObject(open.open)) {
    recheckOpening(before, after, open.open, breaks, unchecked);
    const route = opening ? opening(after, before) : { breaks: [], unchecked: ["openingRoute"] };
    breaks.push(...route.breaks);
    unchecked.push(...route.unchecked);
  } else unchecked.push(...UNCHECKED.open, ...UNCHECKED.between);
  return { status: breaks.length ? "broken" : "linked", breaks, unchecked };
}

/**
 * One run's case rows, in any order, chained. The rows are ordered by
 * CASE_SEQUENCE; the season row (`season-final`) and any other row not a case
 * are left out. A case delivered twice is a break (the server keeps one row per
 * close). Returns the mark, the breaks with where they are, and how many
 * links and fields were not checked.
 *
 * `settle` (F1 step 1) is the settlement checker, settlementRecheck.js's
 * `recheckCaseSettlement(row, before)`, handed in by the checker so this file
 * stays light for the page: its breaks are the chain's ("inside"), and of
 * UNCHECKED.inside only what it did not answer is counted. `opening` (F1 step
 * 2) is the opening route's checker, settlementRecheck.js's
 * `recheckOpeningRoute(row, before)`, handed in the same way.
 */
export function recheckChain(rows = [], { settle = null, opening = null } = {}) {
  const byCase = new Map();
  const breaks = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const caseId = row?.case_id;
    if (!CASE_SEQUENCE.includes(caseId)) continue;
    if (byCase.has(caseId)) breaks.push({ case: caseId, field: "case", found: "twice" });
    else byCase.set(caseId, row);
  }
  const cases = [];
  const unchecked = { cases: 0, links: 0, fields: {} };
  const count = (fields) => {
    for (const field of fields) unchecked.fields[field] = (unchecked.fields[field] ?? 0) + 1;
  };
  let before = null;
  let gap = false;
  for (const caseId of CASE_SEQUENCE) {
    const row = byCase.get(caseId);
    if (!row) {
      if (before || cases.length) gap = true;
      continue;
    }
    const inside = recheckCaseLinks(row, { settled: Boolean(settle) });
    if (settle && inside.status !== "unchecked") {
      // The case before in the season, only when it is the row before here.
      const settlement = settle(row, before && !gap ? before : null);
      inside.breaks.push(...settlement.breaks);
      inside.unchecked.push(...settlement.unchecked);
      if (settlement.breaks.length) inside.status = "broken";
    }
    // The run's start is read only when prologue01 is the first row; after a
    // gap the link is not checked.
    const link = gap || (!before && caseId !== CASE_SEQUENCE[0]) ? { status: "unchecked", breaks: [], unchecked: ["gap"] } : recheckCaseGap(before, row, { opening });
    if (inside.status === "unchecked") unchecked.cases += 1;
    if (link.status === "unchecked") unchecked.links += 1;
    count(inside.unchecked);
    count(link.unchecked);
    for (const found of inside.breaks) breaks.push({ case: caseId, where: "inside", ...found });
    for (const found of link.breaks) breaks.push({ case: caseId, where: "between", after: before?.case_id ?? null, ...found });
    cases.push({ caseId, inside: inside.status, link: link.status });
    before = row;
    gap = false;
  }
  return { status: cases.length ? (breaks.length ? "broken" : "linked") : "unchecked", marks: breaks.length ? [CHAIN_MARK] : [], breaks, cases, unchecked };
}
