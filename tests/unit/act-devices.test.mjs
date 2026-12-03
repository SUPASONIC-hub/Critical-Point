// G5's acts 1, 2, 4, 6 and 8 (src/gauntlet/actTwists.js): the device twists, under the next rules.
process.env.RULES_NEXT = "1";
const assert = (await import("node:assert/strict")).default;
const { readFileSync } = await import("node:fs");
const { thresholdOfVerdict } = await import("./helpers/windowRecorder.mjs");
const { test } = await import("node:test");
const engine = await import("../../src/gauntlet/gauntletEngine.js");
const {
  ACT_DEVICE_CASES, ACT_DEVICE_TWIST_RULES, ACT_DEVICE_TWISTS_DEALT, ACT_DEVICES, ACT_TWIST_CASES, actTwistFor, LATE_BILL_CHIPS, LATE_BILL_KEEP, PASSED_DOWN_HARM, SIGN_NAME_CHIPS, SIGN_TERMS_CHIPS, SIGN_TERMS_WALL, SIGN_TERMS_WALL_TWENTY_FOUR, TRAINED_ABOVE, TRAINED_BELOW, TRAINED_MIN_WIDTH, twistHasDevice,
} = await import("../../src/gauntlet/actTwists.js");
const { caseDeviceOn, caseRuleFor, CASE_RULES } = await import("../../src/gauntlet/caseRules.js");
const { getActTwist, getCaseRule } = await import("../../src/gauntlet/weeklyRules.js");
const { HEAT_DEBT_GAUGE, HEAT_DEBT_SECONDS, INSURANCE_SHARE, PEAK_CASES, SCOUT_NARROW_REACH } = await import("../../src/gauntlet/tableRules.js");
const { NEXT_RULE, OLD_RULE } = await import("../../src/gauntlet/nextTableRules.js");
const koWeek = (await import("../../src/copy/weekRules.js")).default;
const enWeek = (await import("../../src/locales/en/screens/weekRules.js")).default;
const jaWeek = (await import("../../src/locales/ja/screens/weekRules.js")).default;

const DEVICE_TWISTS = Object.keys(ACT_DEVICE_TWIST_RULES);

test("each device twist names one device the list allows, and its act's cases leave out the quiet, the peak and the ladder", () => {
  assert.deepEqual(DEVICE_TWISTS, ["passedDown", "lateBill", "trainedWall", "onRecord", "signedByName"]);
  for (const id of DEVICE_TWISTS) {
    const { devices } = ACT_DEVICE_TWIST_RULES[id];
    assert.ok(devices.length > 0 && devices.every((device) => ACT_DEVICES.includes(device)), id);
    assert.equal(twistHasDevice(id, devices[0]), true, id);
  }
  assert.equal(twistHasDevice("lateBill", "trainedWall"), false, "a twist switches on only its own");
  assert.equal(twistHasDevice("merger", "lateBill"), false, "3, 5 and 7 move numbers only");
  assert.equal(twistHasDevice("lateBill", "erosion"), false, "a week's device is not a twist's");
  assert.equal(twistHasDevice(null, "lateBill"), false);
  const dealtIn = Object.keys(ACT_DEVICE_CASES);
  assert.equal(dealtIn.length, 15);
  for (const caseId of ["case01", "case02", "case03", "case07", "case08", "case19", "case21", "case24", "case31", "case36", "case42", "case43", "case45", "case47"]) {
    assert.ok(!dealtIn.includes(caseId), caseId);
  }
  for (const caseId of dealtIn) {
    assert.ok(!PEAK_CASES.includes(caseId), `${caseId} is a peak`);
    assert.ok(!Object.hasOwn(ACT_TWIST_CASES, caseId), `${caseId} has an act twist of 3, 5 or 7`);
  }
});

test("a device twist is dealt only once its engine part is in, behind a case's own rule and never beside a week's", () => {
  assert.deepEqual(ACT_DEVICE_TWISTS_DEALT, DEVICE_TWISTS, "all five are built");
  assert.equal(actTwistFor("case44", []), null, "a twist not built is not dealt");
  assert.equal(actTwistFor("case44"), "signedByName");
  assert.equal(actTwistFor("case05"), "passedDown");
  assert.equal(actTwistFor("case13"), "merger", "3, 5 and 7 as before");
  assert.equal(caseRuleFor("case10", {}), "lateBill");
  assert.equal(caseRuleFor("case10", { weekRule: "short-clock" }), null);
  assert.equal(caseRuleFor("case10", { story: true }), null);
  assert.equal(caseRuleFor("case10", {}, true, false), null, "the old table");
  assert.equal(caseRuleFor("case09", {}), CASE_RULES.case09, "N26's own rule stands where it was");
  assert.equal(caseDeviceOn("case10", {}, "lateBill"), true);
  assert.equal(caseDeviceOn("case10", { weekRule: "short-clock" }, "lateBill"), false);
  assert.equal(caseDeviceOn("case11", {}, "lateBill"), false);
});

test("the engine reads the case's twist under the case's rules", () => {
  const run = { open: { caseId: "case10" } };
  assert.equal(engine.getCaseTwist(run), "lateBill");
  assert.equal(engine.getCaseTwist(run, new Set([NEXT_RULE])), "lateBill");
  assert.equal(engine.getCaseTwist(run, new Set([OLD_RULE])), null, "a row played on the old table is checked on it");
  assert.equal(engine.getCaseTwist({ ...run, story: true }), null);
  assert.equal(engine.tableDeviceOn(run, "lateBill"), true);
  assert.equal(engine.tableDeviceOn({ open: { caseId: "case15" } }, "lateBill"), false);
});

test("2막 뒤늦은 청구서: sharper HEAT DEBT, thicker chips, HEAT SINK still wins", () => {
  const plain = engine.getTableSchema({});
  assert.equal(engine.getTableSchema({ open: { caseId: "case10" } }).chipsScale, plain.chipsScale * LATE_BILL_CHIPS);
  const cash = { outcome: "cash", gauge: 80, pushes: 2, streak: 0 };
  const billed = engine.buildNextSchema({ ...cash, twist: "lateBill" });
  const usual = engine.buildNextSchema(cash);
  assert.equal(billed.startGauge, Math.min(Math.round(80 * LATE_BILL_KEEP), billed.wallMin - 8));
  assert.equal(usual.startGauge, Math.round(80 / 3));
  assert.equal(billed.seconds, usual.seconds, "the clock's cut is the debt's as before");
  assert.equal(billed.lateBill, true);
  assert.equal(engine.normalizeSchema(billed).lateBill, true, "a saved board keeps it");
  assert.equal(engine.normalizeSchema(usual).lateBill, undefined);
  const sunk = engine.buildNextSchema({ ...cash, twist: "lateBill", relics: ["heatSink"] });
  assert.equal(sunk.startGauge, engine.buildNextSchema({ ...cash, relics: ["heatSink"] }).startGauge);
  assert.equal(sunk.lateBill, undefined);
  assert.equal(engine.buildNextSchema({ ...cash, gauge: HEAT_DEBT_GAUGE - 1, twist: "lateBill" }).lateBill, undefined, "under the debt's line, no bill");
  const [debt] = engine.describeMutations(billed);
  assert.equal(debt.id, "heatDebt");
  assert.match(debt.text, /4분의 3/);
  assert.match(debt.text, new RegExp(`${HEAT_DEBT_SECONDS}초`));
  assert.match(engine.describeMutations(usual)[0].text, /3분의 1/);
  // 11-20 (the user's 「1」): the thicker chips pay only a cash under the debt's line.
  const chip = { id: "c", effect: { capital: 7, trust: 11, humanCost: 4 } };
  const board10 = engine.getTableSchema({ open: { caseId: "case10" } });
  assert.equal(engine.getPaidChips(chip, board10, HEAT_DEBT_GAUGE - 1, "lateBill"), engine.getCardChips(chip, board10));
  assert.equal(engine.getPaidChips(chip, board10, HEAT_DEBT_GAUGE, "lateBill"), engine.getCardChips(chip, plain));
  assert.equal(engine.getPaidChips(chip, board10, 80, null), engine.getCardChips(chip, board10), "no twist, the board's");
});

test("1막 떠넘겨진 손실: the case's first BUST keeps a third of the pot and costs 사람 피해; the tool goes first, and never twice", () => {
  const bust = { status: "bust", cause: "push", gauge: 70, wall: 66, pushes: 3, elapsed: 10, focus: 0, focusMode: "strike" };
  const card = { id: "c", effect: { trust: 4 } };
  const at = (caseId, extra = {}) => engine.normalizeRunState({ open: { caseId }, runPot: 900, runHand: 300, ...extra });
  const first = engine.resolveWindow({ run: at("case05"), window: bust, card });
  assert.equal(first.verdict.passedDown, true);
  assert.equal(first.verdict.insuredPot, Math.floor(900 / INSURANCE_SHARE));
  assert.equal(first.verdict.lostPot, 900 - Math.floor(900 / INSURANCE_SHARE));
  assert.equal(first.nextRun.insuranceSpent, true);
  assert.deepEqual(engine.getBustEffect(first.verdict), { ...engine.BUST_EFFECT, humanCost: PASSED_DOWN_HARM });
  const second = engine.resolveWindow({ run: first.nextRun, window: bust, card });
  assert.equal(second.verdict.passedDown, undefined, "once a case");
  assert.equal(second.verdict.insuredPot, 0);
  const tooled = engine.resolveWindow({ run: at("case05", { relics: ["insurance"] }), window: bust, card });
  assert.equal(tooled.verdict.passedDown, undefined, "the insurance tool goes first, and costs no one");
  assert.equal(tooled.verdict.insuredPot, Math.floor(900 / INSURANCE_SHARE));
  assert.equal(engine.resolveWindow({ run: at("case07"), window: bust, card }).verdict.passedDown, undefined, "not the act's case");
  assert.equal(engine.resolveWindow({ run: at("case05", { weekRule: "short-clock" }), window: bust, card }).verdict.passedDown, undefined, "a week's season");
  assert.equal(engine.resolveWindow({ run: at("case05"), window: bust, card, rules: new Set([OLD_RULE]) }).verdict.passedDown, undefined, "the old table");
  assert.equal(engine.resolveWindow({ run: at("case05", { runPot: 0 }), window: bust, card }).verdict.passedDown, undefined, "nothing to keep, nothing spent");
  assert.equal(engine.getBustEffect({}), engine.BUST_EFFECT);
  // 11-20 (11-30 dry run): every writer of a log entry's `threshold` keeps `passedDown`, or the settlement
  // recheck prices that BUST without its 사람 피해 (rec-1000, 사건 05 humanCost 3).
  const threshold = thresholdOfVerdict(first.verdict);
  assert.equal(threshold.passedDown, true);
  assert.deepEqual(engine.getBustEffect(threshold), engine.getBustEffect(first.verdict));
  assert.equal(thresholdOfVerdict(second.verdict).passedDown, undefined);
  const bot = readFileSync(new URL("../../scripts/sim/season-bot.mjs", import.meta.url), "utf8");
  assert.match(bot, /\.\.\.\(verdict\.passedDown \? \{ passedDown: true \} : \{\}\)/, "the season bot logs it as the page does");});

test("the table's bust line says what the settlement keeps: 떠넘겨진 손실, INSURANCE and TESTIMONY", async () => {
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { useTableForecast } = await import("../../src/gauntlet/tableReadout.js");
  const card = { id: "c", effect: { trust: 4 } };
  const at = (caseId, extra = {}) => engine.normalizeRunState({ open: { caseId }, runPot: 900, runHand: 300, ...extra });
  const said = (run, window) => {
    let read;
    const Probe = () => {
      read = useTableForecast({ schema: engine.BASE_SCHEMA, run, win: window, selectedCard: null, multiplier: 1, caseId: run.open.caseId, offered: [] });
      return null;
    };
    renderToStaticMarkup(createElement(Probe));
    return read.bustKeeps;
  };
  const push = { status: "bust", cause: "push", gauge: 70, wall: 66, pushes: 3, elapsed: 10, focus: 0, focusHits: 0, focusMode: "strike" };
  const clock = { ...push, cause: "timeout" };
  for (const [name, run, window] of [
    ["passed down", at("case05"), push],
    ["passed down, spent", at("case05", { insuranceSpent: true }), push],
    ["no twist", at("case07"), push],
    ["a week's season", at("case05", { weekRule: "short-clock" }), push],
    ["insurance", at("case07", { relics: ["insurance"] }), push],
    ["testimony on the clock", at("case07", { relics: ["testimony"] }), clock],
    ["testimony on a push", at("case07", { relics: ["testimony"] }), push],
    ["testimony after the keep is spent", at("case05", { relics: ["testimony"], insuranceSpent: true }), clock],
  ]) {
    assert.equal(said(run, window), engine.resolveWindow({ run, window, card }).verdict.insuredPot, name);
  }
});

test("4막 학습된 벽: the band stands around the heat the last cash was made at, and its one look is the narrow one", () => {
  const board = { wallMin: 56, wallMax: 92 };
  const middle = (band) => (band.wallMin + band.wallMax) / 2;
  assert.deepEqual(engine.getTrainedBand(98, board), { wallMin: 92 - TRAINED_MIN_WIDTH, wallMax: 92 }, "a high cash: the band's top end");
  assert.ok(middle(engine.getTrainedBand(80, board)) > middle(board), "a high cash stands the band higher");
  assert.ok(TRAINED_BELOW + TRAINED_ABOVE <= TRAINED_MIN_WIDTH, "the reach is the width's floor or under it");
  for (let heat = 0; heat <= 100; heat += 1) {
    const band = engine.getTrainedBand(heat, board);
    assert.ok(band.wallMin >= 56 && band.wallMax <= 92 && band.wallMax - band.wallMin >= TRAINED_MIN_WIDTH, `heat ${heat}`);
    // 11-20: never centred under the board's own band, so a low cash does not drag the next board down.
    assert.ok(middle(band) >= middle(board) - 0.5, `heat ${heat}: ${band.wallMin}-${band.wallMax}`);
  }
  const cash = { outcome: "cash", gauge: 65, pushes: 2, streak: 0, focusMode: "strike" };
  const trained = engine.buildNextSchema({ ...cash, twist: "trainedWall" });
  assert.equal(trained.trained, true);
  assert.deepEqual({ wallMin: trained.wallMin, wallMax: trained.wallMax }, engine.getTrainedBand(65, engine.BASE_SCHEMA));
  assert.equal(engine.normalizeSchema(trained).trained, true);
  assert.equal(engine.buildNextSchema({ ...cash, outcome: "bust", cause: "push" , twist: "trainedWall" }).trained, undefined, "a BUST's board as usual");
  assert.equal(engine.buildNextSchema({ ...cash, caseClosed: true, twist: "trainedWall" }).trained, undefined, "the next case's first board as usual");
  assert.equal(engine.buildNextSchema(cash).trained, undefined);
  // One look, already the narrow one; the second is refused.
  let win = engine.createWindow({ schema: trained, seed: "trained" });
  win = engine.reduceWindow(win, { type: "SCOUT" });
  const band = engine.getWindowBand(win);
  assert.equal(win.scouted, true);
  assert.ok(band.wallMax - band.wallMin <= SCOUT_NARROW_REACH * 2 && band.wallMin <= win.wall && win.wall <= band.wallMax);
  assert.equal(engine.reduceWindow(win, { type: "SCOUT" }), win);
  assert.equal(caseRuleFor("case22", {}), "trainedWall");
  assert.equal(caseRuleFor("case21", {}), null, "the season's quietest case");
});
test("6막 진술 고정: the case's first cash puts its stance on record, every cash carries it, and no board changes it", () => {
  const cash = { outcome: "cash", gauge: 50, pushes: 2, streak: 0, focusMode: "steady", focusCharge: 0, focusHits: 0, twist: "onRecord" };
  const recorded = engine.buildNextSchema(cash);
  assert.equal(recorded.stanceLocked, "steady");
  assert.ok(recorded.mutations.includes("steadyLine"), "carried without a charge");
  assert.ok(!engine.buildNextSchema({ ...cash, twist: null }).mutations.includes("steadyLine"), "elsewhere the charge is still asked");
  assert.equal(engine.buildNextSchema({ ...cash, twist: null }).stanceLocked, undefined);
  assert.equal(engine.buildNextSchema({ ...cash, outcome: "bust", cause: "push", stanceLocked: "steady" }).stanceLocked, "steady", "a BUST keeps the record");
  assert.equal(engine.buildNextSchema({ ...cash, outcome: "bust", cause: "push" }).stanceLocked, undefined, "a BUST before the first cash records nothing");
  assert.equal(engine.buildNextSchema({ ...cash, caseClosed: true }).stanceLocked, undefined, "the next case starts free");
  assert.equal(engine.buildNextSchema({ ...cash, rules: new Set(["lock"]) }).stanceLocked, undefined, "a table without stances");
  let win = engine.createWindow({ schema: recorded, seed: "record" });
  assert.equal(win.focusMode, "steady", "the board opens in the recorded stance");
  assert.equal(engine.reduceWindow(win, { type: "SET_FOCUS_MODE", mode: "strike" }), win);
  assert.equal(engine.normalizeSchema(recorded).stanceLocked, "steady");
  assert.equal(engine.normalizeSchema({ stanceLocked: "nap" }).stanceLocked, undefined);
  win = engine.createWindow({ schema: engine.buildNextSchema({ ...cash, twist: null }), seed: "free" });
  assert.notEqual(engine.reduceWindow(win, { type: "SET_FOCUS_MODE", mode: "expose" }), win);
  assert.equal(caseRuleFor("case34", {}), "onRecord");
});
test("8막 실명 서명: the case is signed before its first board, by name or with conditions, and not choosing is conditions", () => {
  // G5's own chips: a season begun at 25, before 13-e's climb (rules-mark26.test.mjs).
  const opened = engine.stampCaseOpen(engine.normalizeRunState({ windowIndex: 7, rulesMark: 25 }), { caseId: "case46" });
  const plain = engine.getTableSchema({ schema: opened.schema });
  assert.equal(engine.asksToSign(opened), true);
  const terms = engine.getTableSchema(opened);
  // 12-b (RULES_MARK 24): a season begun at 24 stands it SIGN_TERMS_WALL_TWENTY_FOUR further (rules-mark24.test.mjs), SIGN_TERMS_WALL before.
  assert.equal(terms.wallMin, plain.wallMin + SIGN_TERMS_WALL_TWENTY_FOUR);
  assert.equal(engine.getTableSchema({ ...opened, rulesMark: 23 }).wallMin, plain.wallMin + SIGN_TERMS_WALL);
  assert.equal(terms.chipsScale, plain.chipsScale * SIGN_TERMS_CHIPS);
  const named = engine.signCase(opened, "name");
  assert.equal(named.open.signed, "name");
  const board = engine.getTableSchema(named);
  // G16 (RULES_MARK 7): by name, the wall the case drew (rules-mark7.test.mjs); SIGN_NAME_WALL on the table before.
  assert.equal(board.wallMin, plain.wallMin - engine.getNameWall(named));
  assert.equal(board.chipsScale, plain.chipsScale * SIGN_NAME_CHIPS);
  assert.equal(engine.getTableSchema(named), board, "one board per saved board");
  assert.equal(engine.signCase(named, "terms").open.signed, "terms", "changed before the first board");
  assert.equal(engine.signCase(opened, "blank"), opened);
  assert.equal(engine.normalizeCaseOpen(named.open).signed, "name");
  assert.equal(engine.normalizeCaseOpen(opened.open).signed, undefined);
  assert.equal(engine.normalizeRunState(named).open.signed, "name", "a save keeps it");
  // Once a board of the case is played, the line is signed.
  const played = { ...named, windowIndex: named.windowIndex + 1 };
  assert.equal(engine.asksToSign(played), false);
  assert.equal(engine.signCase(played, "terms"), played);
  const elsewhere = engine.stampCaseOpen(engine.normalizeRunState({}), { caseId: "case45" });
  assert.equal(engine.asksToSign(elsewhere), false, "a rest case");
  assert.equal(engine.signCase(elsewhere, "name"), elsewhere);
  assert.equal(engine.asksToSign({ ...opened, weekRule: "short-clock" }), false, "a week's season");
});
test("each device twist's panel line is in ko, en and ja, its numbers filled", () => {
  for (const id of DEVICE_TWISTS) {
    for (const table of [koWeek, enWeek, jaWeek]) {
      const words = table.actTwists[id];
      assert.ok(words.title && words.text && words.world, id);
    }
    const rule = getActTwist(id);
    assert.equal(rule.act, ACT_DEVICE_TWIST_RULES[id].act);
    assert.doesNotMatch(rule.text, /\{|undefined|NaN/, id);
  }
  const bill = getCaseRule("case10", "lateBill");
  assert.ok(bill.world && /열기 60 이상/.test(bill.text) && /4분의 3/.test(bill.text) && /1\.25배/.test(bill.text), bill.text);
});
