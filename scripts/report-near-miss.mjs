import { CASE_SEQUENCE } from "../src/gameData.js";
import { createWindow, drawStep, getMultiplier, normalizeSchema } from "../src/gauntlet/gauntletEngine.js";
import { AUDIT_HEAT } from "../src/gauntlet/auditRisk.js";
import { STAGED } from "../src/gauntlet/tableUnlocks.js";
import { coldCashShare, pushIndexRates } from "./sim/round-nine.mjs";
import { ACT_HEADER, actOf, actVaultGains, formatActRow, timeoutShare, TIMEOUT_FLAG } from "./sim/round-eleven.mjs";
import { createSeasonBot, POPULATION, SIGN_POLICY } from "./sim/season-bot.mjs";
import { addAfterBust, FIRST_HOUR_CASES, FIRST_HOUR_LAST, longestBustRun, PAIRED, pairSeed } from "./sim/round-twelve.mjs";
import { addCaseGain, addCaseWindow, CASE_VAULT_HEADER, caseTwistOf, caseVaultGains, formatCaseVaultRow, newCaseTally, sumCaseTallies, valleyReadings } from "./sim/round-fifteen.mjs";

/**
 * Where the simulated players stop, and how close they were.
 *
 * `report:endings` says how seasons end and `check:pressure` asserts the bet
 * is a bet; neither says where a window ends against its wall. This does, for
 * the same population `check-endings.mjs` plays (`season-bot.mjs`), on seeds of
 * its own, so it moves nothing either script prints. It asserts nothing and is
 * not run in CI: it is a measuring tape for the rule work (improvement note F2,
 * "the point where it almost worked").
 *
 * Every settled window is read twice. A cash asks what one more push would have
 * done: the next step is dealt from the window's own seed (`drawStep`), so the
 * answer is the table's, not a guess -- except that the clock's creep during
 * that push is left out and the gauge is the verdict's rounded one, which can
 * move a window sitting within a point of the line. A push bust asks where the
 * push before it stood: how far from the wall, whether any step could have
 * cleared it (closer than `stepMin` and no push was safe), and what the pot
 * multiplier was at the gauge it gave up.
 *
 * The window's seed and the table it was dealt from (case rule, act twist and
 * the rest laid over the run's board) are the ones `playSeason` hands `watch`
 * (11-c: they used to be rebuilt from the season, a count of its windows and
 * the run's bare board, and 27,711 windows of 240 seasons -- the act-twist and
 * case-rule tables -- dealt another wall and were left out). The wall is still
 * dealt again from them and checked against the verdict's; a window where they
 * differ is counted and left out (the line after the cases says how many).
 */

const SEASONS = Number(process.env.NEAR_MISS_SEASONS) || 240;
const SEED = 20261015;
// 게임성 15차 15-c: the case vault lines at the end, only when asked (the default output stays byte for byte).
const CASE_VAULT = process.env.NEAR_MISS_CASE_VAULT === "1";
const bot = createSeasonBot({ seed: SEED, staged: STAGED });
const { pick, playSeason, reseed } = bot;

const newTally = () => ({
  windows: 0,
  cashes: 0,
  busts: { push: 0, creep: 0, timeout: 0, other: 0 },
  // A cash, by what one more push would have done.
  nextSafe: 0,
  nextBust: 0,
  leftSum: 0,
  // A push bust, by where the push before it stood.
  prevDoomed: 0,
  prevGapSum: 0,
  forgone: [],
  // 게임성 9차 9-a: each window's pushes by how it settled, and each cash's gauge (the lines at the end).
  cashPushes: [],
  pushBustPushes: [],
  otherBustPushes: [],
  cashGauges: [],
});

function addTally(into, from) {
  for (const [key, value] of Object.entries(from)) {
    if (typeof value === "number") into[key] += value;
    else if (Array.isArray(value)) into[key].push(...value);
    else for (const [inner, amount] of Object.entries(value)) into[key][inner] += amount;
  }
  return into;
}

let mismatched = 0;

function watchSeason() {
  const byCase = new Map();
  const total = newTally();
  // 11-c: the windows by act (round-eleven.mjs `actOf`).
  const byAct = new Map();
  // 12-f: every settled window in season order (case, BUST or not), and 사람 피해 by act.
  const sequence = [];
  const harmByAct = new Map();
  const tools = {
    caseNumber: 0,
    // The draft `playSeason` takes without tools, from the same stream.
    draft: (run) => pick(run.relicOffer),
    harm: (caseId, delta) => {
      const act = actOf(caseId);
      harmByAct.set(act, (harmByAct.get(act) ?? 0) + delta);
    },
  };
  // 15-c: every settled window's chips, board scale and pot, by case (the mismatched ones too: the vault has them).
  const caseWindows = new Map();
  const watch = ({ verdict, table: board, seed }) => {
    sequence.push({ caseNumber: tools.caseNumber, bust: verdict.outcome === "bust" });
    const caseId = CASE_SEQUENCE[tools.caseNumber - 1];
    if (!caseWindows.has(caseId)) caseWindows.set(caseId, newCaseTally());
    addCaseWindow(caseWindows.get(caseId), verdict, normalizeSchema(board).chipsScale);
    if (createWindow({ schema: board, seed }).wall !== verdict.wall) {
      mismatched += 1;
      return;
    }
    const caseNumber = tools.caseNumber;
    if (!byCase.has(caseNumber)) byCase.set(caseNumber, newTally());
    const act = actOf(CASE_SEQUENCE[caseNumber - 1]);
    if (!byAct.has(act)) byAct.set(act, newTally());
    for (const tally of [total, byCase.get(caseNumber), byAct.get(act)]) {
      tally.windows += 1;
      if (verdict.outcome === "cash") {
        tally.cashes += 1;
        tally.cashPushes.push(verdict.pushes);
        tally.cashGauges.push(verdict.gauge);
        const left = verdict.wall - verdict.gauge;
        tally.leftSum += left;
        if (verdict.gauge + drawStep(board, seed, verdict.pushes + 1) >= verdict.wall) tally.nextBust += 1;
        else tally.nextSafe += 1;
        continue;
      }
      const cause = ["push", "creep", "timeout"].includes(verdict.cause) ? verdict.cause : "other";
      tally.busts[cause] += 1;
      (cause === "push" ? tally.pushBustPushes : tally.otherBustPushes).push(verdict.pushes);
      if (cause !== "push" || verdict.pushes < 1) continue;
      const before = verdict.gauge - drawStep(board, seed, verdict.pushes);
      const gap = verdict.wall - before;
      tally.prevGapSum += gap;
      if (gap <= normalizeSchema(board).stepMin) tally.prevDoomed += 1;
      tally.forgone.push(getMultiplier(Math.max(0, before)));
    }
  };
  return { watch, tools, byCase, byAct, total, sequence, harmByAct, caseWindows };
}

const groups = new Map();
const group = (name) => {
  if (!groups.has(name)) groups.set(name, newTally());
  return groups.get(name);
};
const perCase = new Map();
// 11-c·11-f: by act, all hands and split by whether the hand listens; and what each act banked a case.
const perAct = new Map();
const actGroup = (act, name) => {
  const key = `${act}:${name}`;
  if (!perAct.has(key)) perAct.set(key, newTally());
  return perAct.get(key);
};
const actVault = new Map();
// 12-f.
const afterBust = new Map();
const firstHour = { seasons: 0, twice: 0, thrice: 0 };
const firstHourAfter = new Map();
const actHarm = new Map();
// 15-c.
const caseVault = new Map();

for (let index = 0; index < SEASONS; index += 1) {
  const archetype = POPULATION[index % POPULATION.length];
  // Y3 짝 측정: each season on its own seed (round-twelve.mjs `PAIRED`).
  if (PAIRED) reseed(pairSeed(SEED, index));
  const seen = watchSeason();
  const season = playSeason(index, archetype, false, seen.watch, seen.tools);
  addTally(group("all"), seen.total);
  addTally(group(archetype), seen.total);
  addTally(group(season.policy.listens ? "listens to heartbeat" : "cashes at a heat"), seen.total);
  for (const [caseNumber, tally] of seen.byCase) {
    if (!perCase.has(caseNumber)) perCase.set(caseNumber, newTally());
    addTally(perCase.get(caseNumber), tally);
  }
  for (const [act, tally] of seen.byAct) {
    addTally(actGroup(act, "all"), tally);
    addTally(actGroup(act, season.policy.listens ? "listens" : "heat"), tally);
  }
  // 12-f: the boards after a BUST by act, the first hour's longest BUST run, 사람 피해 by act.
  addAfterBust(seen.sequence, actOf, afterBust);
  addAfterBust(seen.sequence.filter((entry) => entry.caseNumber <= FIRST_HOUR_CASES), () => "first", firstHourAfter);
  const firstRun = longestBustRun(seen.sequence, FIRST_HOUR_CASES);
  firstHour.seasons += 1;
  if (firstRun >= 2) firstHour.twice += 1;
  if (firstRun >= 3) firstHour.thrice += 1;
  for (const [act, harm] of seen.harmByAct) actHarm.set(act, (actHarm.get(act) ?? 0) + harm);
  for (const [act, { gain, cases }] of actVaultGains(season.caseDynamics, season.caseResults)) {
    const row = actVault.get(act) ?? { gain: 0, cases: 0 };
    row.gain += gain;
    row.cases += cases;
    actVault.set(act, row);
  }
  for (const [caseId, tally] of seen.caseWindows) {
    if (!caseVault.has(caseId)) caseVault.set(caseId, newCaseTally());
    const into = caseVault.get(caseId);
    for (const key of ["windows", "chips", "scale", "cashes", "multiplier", "pot"]) into[key] += tally[key];
  }
  for (const [caseId, gain] of caseVaultGains(season.caseDynamics, season.caseResults)) {
    if (!caseVault.has(caseId)) caseVault.set(caseId, newCaseTally());
    addCaseGain(caseVault.get(caseId), gain);
  }
}

const pct = (part, whole) => (whole ? `${((part / whole) * 100).toFixed(1)}%` : "-");
const mean = (sum, count) => (count ? (sum / count).toFixed(1) : "-");
const median = (values) => {
  if (!values.length) return "-";
  const sorted = [...values].sort((a, b) => a - b);
  return String(sorted[Math.floor(sorted.length / 2)]);
};
const bustCount = (tally) => Object.values(tally.busts).reduce((sum, value) => sum + value, 0);

function row(name, tally) {
  const busts = bustCount(tally);
  return [
    name.padEnd(22),
    String(tally.windows).padStart(6),
    pct(tally.cashes, tally.windows).padStart(7),
    pct(busts, tally.windows).padStart(7),
    `${pct(tally.busts.push, busts)}/${pct(tally.busts.creep, busts)}/${pct(tally.busts.timeout, busts)}`.padStart(20),
    pct(tally.nextSafe, tally.cashes).padStart(8),
    pct(tally.nextBust, tally.cashes).padStart(8),
    mean(tally.leftSum, tally.cashes).padStart(6),
    pct(tally.prevDoomed, tally.busts.push).padStart(8),
    mean(tally.prevGapSum, tally.busts.push).padStart(6),
    `x${median(tally.forgone)}`.padStart(8),
  ].join(" ");
}

const header = [
  "group".padEnd(22),
  "n".padStart(6),
  "cash".padStart(7),
  "bust".padStart(7),
  "push/creep/timeout".padStart(20),
  "c:safe+1".padStart(8),
  "c:bust+1".padStart(8),
  "c:left".padStart(6),
  "b:doomed".padStart(8),
  "b:gap".padStart(6),
  "b:gaveup".padStart(8),
].join(" ");

console.log(`Near-miss report: ${SEASONS} seasons, seed ${SEED}${PAIRED ? " (paired: a seed a season)" : ""}, ${STAGED ? "staged" : "whole"} rules.`);
console.log("n = settled windows. c: cashes -- one more push safe / would bust, mean heat left under the wall.");
console.log("b: push busts -- the push before stood closer than stepMin (no step was safe), its mean gap to the wall, median multiplier it gave up.");
console.log("");
console.log(header);
for (const name of ["all", "listens to heartbeat", "cashes at a heat", ...new Set(POPULATION)]) {
  if (groups.has(name)) console.log(row(name, groups.get(name)));
}

console.log("");
console.log("By case (season order). The five busiest and the five quietest by bust share are marked.");
const caseRows = [...perCase.entries()].sort(([a], [b]) => a - b);
const byBust = [...caseRows].sort(([, a], [, b]) => bustCount(b) / b.windows - bustCount(a) / a.windows);
const busiest = new Set(byBust.slice(0, 5).map(([caseNumber]) => caseNumber));
const quietest = new Set(byBust.slice(-5).map(([caseNumber]) => caseNumber));
console.log(header.replace("group".padEnd(22), "case".padEnd(22)));
for (const [caseNumber, tally] of caseRows) {
  const mark = busiest.has(caseNumber) ? " ▲" : quietest.has(caseNumber) ? " ▽" : "";
  console.log(row(`${String(caseNumber).padStart(2)} ${CASE_SEQUENCE[caseNumber - 1] ?? "?"}${mark}`, tally));
}

console.log("");
console.log(`Windows left out (rebuilt seed dealt a different wall): ${mismatched}.`);

// 게임성 9차 9-a, added after every line above (which stay as they were).
const PUSH_INDEX_MAX = 10;
console.log("");
console.log(`By push index (게임성 9차 9-a), push 1..${PUSH_INDEX_MAX}: BUST rate = busted on push i / windows that made an i-th push; cash rate = cashed after exactly i pushes / windows standing after i (i 0 = every window).`);
console.log(`Cold cash = a cash under heat ${AUDIT_HEAT} (the AUDIT zone): share of cashes, share of windows.`);
for (const name of ["all", "listens to heartbeat", "cashes at a heat", ...new Set(POPULATION)]) {
  if (!groups.has(name)) continue;
  const tally = groups.get(name);
  const rows = pushIndexRates({ cash: tally.cashPushes, pushBust: tally.pushBustPushes, otherBust: tally.otherBustPushes }, PUSH_INDEX_MAX);
  const cold = coldCashShare(tally.cashGauges, tally.windows, AUDIT_HEAT);
  console.log(`${name.padEnd(22)} BUST by push ${rows.slice(1).map((entry) => pct(entry.busts, entry.tried)).join(" ")}`);
  console.log(`${"".padEnd(22)} cash by push ${rows.map((entry) => pct(entry.cashes, entry.stood)).join(" ")}`);
  console.log(`${"".padEnd(22)} cold cash ${pct(cold.cold, tally.cashes)} of cashes, ${pct(cold.cold, tally.windows)} of windows`);
}

// 게임성 11차 11-c·11-f, added after every line above (which stay as they were).
console.log("");
console.log(`By act (게임성 11차 11-c·11-f): settled windows, BUST share, BUST share of the 1st/2nd/3rd push, vault banked a case (보상금 left in), timeout share of the act's BUSTs (hands that listen to the heartbeat / cash at a heat); ◆ past ${TIMEOUT_FLAG * 100}%.`);
console.log(ACT_HEADER);
for (const act of [...new Set([...perAct.keys()].map((key) => Number(key.split(":")[0])))].sort((a, b) => a - b)) {
  const tally = actGroup(act, "all");
  const rows = pushIndexRates({ cash: tally.cashPushes, pushBust: tally.pushBustPushes, otherBust: tally.otherBustPushes }, 3);
  const vault = actVault.get(act);
  console.log(formatActRow({
    act,
    windows: tally.windows,
    bust: tally.windows ? bustCount(tally) / tally.windows : null,
    pushBust: rows.slice(1).map((entry) => entry.bust),
    vaultPerCase: vault?.cases ? vault.gain / vault.cases : null,
    timeout: timeoutShare(tally.busts),
    timeoutListens: perAct.has(`${act}:listens`) ? timeoutShare(perAct.get(`${act}:listens`).busts) : null,
    timeoutHeat: perAct.has(`${act}:heat`) ? timeoutShare(perAct.get(`${act}:heat`).busts) : null,
  }));
}

// 게임성 12차 12-f, added after every line above (which stay as they were).
console.log("");
console.log(`After a BUST (게임성 12차 12-f): BUST share of the boards right after a BUST in the same case (the board BLACKOUT deals) and of the rest, by act; 사람 피해 the act added a case (the windows' humanCost, 보상금 left out). Signing in 8막: ${SIGN_POLICY ?? "never answered (conditions)"}.`);
for (const act of [...afterBust.keys()].sort((a, b) => a - b)) {
  const { after, fresh } = afterBust.get(act);
  const cases = actVault.get(act)?.cases ?? 0;
  const harm = cases ? (actHarm.get(act) ?? 0) / cases : null;
  console.log(`${(act === 0 ? "prologue" : `act ${act}`).padEnd(8)} after a BUST ${pct(after.busts, after.boards).padStart(6)} of ${String(after.boards).padStart(6)}, the rest ${pct(fresh.busts, fresh.boards).padStart(6)} of ${String(fresh.boards).padStart(6)}; 사람 피해 ${harm === null ? "-" : harm.toFixed(2)} a case`);
}
const { after: firstAfter, fresh: firstFresh } = firstHourAfter.get("first") ?? { after: { boards: 0, busts: 0 }, fresh: { boards: 0, busts: 0 } };
console.log(`First hour (프롤로그 01 to ${FIRST_HOUR_LAST}, cases 1-${FIRST_HOUR_CASES}): seasons with 2+ BUSTs in a row ${pct(firstHour.twice, firstHour.seasons)}, 3+ ${pct(firstHour.thrice, firstHour.seasons)} of ${firstHour.seasons}; after a BUST ${pct(firstAfter.busts, firstAfter.boards)} of ${firstAfter.boards}, the rest ${pct(firstFresh.busts, firstFresh.boards)} of ${firstFresh.boards}`);

// 게임성 15차 15-c, only with NEAR_MISS_CASE_VAULT=1, after every line above (which stay as they were).
if (CASE_VAULT) {
  const pctOf = (value) => (value === null ? "-" : `${(value * 100).toFixed(1)}%`);
  const round = (value) => (value === null ? "-" : String(Math.round(value)));
  console.log("");
  console.log("By case, the vault's parts (게임성 15차 15-c): closes, settled windows a case, paid chips a window, the board's chip scale (twist x case rule x the rest), card chips before it (chips / scale), cash share, multiplier a cash, pot a cash, vault banked a case (보상금 left in, as the act line).");
  console.log(CASE_VAULT_HEADER);
  const ids = CASE_SEQUENCE.filter((caseId) => caseVault.has(caseId));
  let act = null;
  for (const caseId of ids) {
    if (actOf(caseId) !== act) {
      if (act !== null) {
        const inAct = ids.filter((id) => actOf(id) === act);
        console.log(formatCaseVaultRow(act === 0 ? "prologue" : `act ${act}`, `(${inAct.length} cases)`, sumCaseTallies(inAct.map((id) => caseVault.get(id)))));
      }
      act = actOf(caseId);
    }
    console.log(formatCaseVaultRow(caseId, caseTwistOf(caseId), caseVault.get(caseId)));
  }
  const last = ids.filter((id) => actOf(id) === act);
  console.log(formatCaseVaultRow(`act ${act}`, `(${last.length} cases)`, sumCaseTallies(last.map((id) => caseVault.get(id)))));
  const readings = valleyReadings(caseVault);
  console.log("");
  console.log("8막 against 3막, vault a case (15-c's causes): as played; 8막 without the rest cases 45·47; 3막 with the merger's chips taken off (its twist cases over x1.35); both.");
  for (const [name, { eight, three, ratio }] of Object.entries(readings)) {
    console.log(`${name.padEnd(9)} 8막 ${round(eight).padStart(6)} / 3막 ${round(three).padStart(6)} = ${pctOf(ratio).padStart(6)}`);
  }
}
