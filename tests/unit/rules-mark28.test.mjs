// 14-b (RULES_MARK 28): the act card of acts 2 to 8 sells one shut record of the act out of the vault, once an act (the user's Q14-2 (1), 화면 2안).
process.env.RULES_NEXT = "1";
const assert = (await import("node:assert/strict")).default;
const { test } = await import("node:test");
const engine = await import("../../src/gauntlet/gauntletEngine.js");
const { RULES_TWENTY_EIGHT_MARK, runPlaysTwentyEight, twentyEightByDefault, wantsMarkTwentyEight } = await import("../../src/gauntlet/nextTableRules.js");
const buy = await import("../../src/gauntlet/recordBuy.js");
const { getDiscoveryClue, getEndingVariant } = await import("../../src/gameLogic.js");
const { recheckCaseGap } = await import("../../src/chainRecheck.js");
const { getRowRules } = await import("../../src/rankingRecheck.js");

const clueOf = (caseId) => getDiscoveryClue({ currentCase: caseId, challengeMatch: true, riskDelta: 2, logLength: 1 });
const closed = (vault) => ({ gauntlet: { vault } });
// 3막 (사건 13~18) closed on 100,000 to 256,000: 26,000 a case.
const caseResults = { case12: closed(100_000), case13: closed(126_000), case14: closed(152_000), case15: closed(178_000), case16: closed(204_000), case17: closed(230_000), case18: closed(256_000) };
const run = (over = {}) => engine.normalizeRunState({ ...engine.RUN_INITIAL_STATE, vault: 256_000, handVault: 40_000, ...over });

test("RULES_MARK 28: on by default, off in a script with RULES_MARK28=0, and a new season stamped 28 or later", () => {
  assert.equal(RULES_TWENTY_EIGHT_MARK, 28);
  assert.ok(engine.RULES_MARK >= 28);
  assert.equal(wantsMarkTwentyEight({}), true);
  assert.equal(wantsMarkTwentyEight({ process: { env: { RULES_MARK28: "0" } } }), false);
  assert.equal(twentyEightByDefault(), true);
  const fresh = engine.normalizeRunState(engine.RUN_INITIAL_STATE);
  assert.ok(fresh.rulesMark >= 28);
  assert.equal(runPlaysTwentyEight(fresh), true);
  assert.equal(runPlaysTwentyEight(run({ rulesMark: 25 })), false);
  // No table rule moves: a row of 28 is rechecked with 27's table rules.
  assert.deepEqual([...getRowRules("case44", {}, 28)].sort(), [...getRowRules("case44", {}, 27)].sort());
});

test("14-b: the offer is the act's shut records, priced at the act's vault a case × 2, once an act", () => {
  assert.deepEqual(buy.closedActCases("case19"), ["case13", "case14", "case15", "case16", "case17", "case18"]);
  assert.deepEqual(buy.closedActCases("case01"), []);
  assert.deepEqual(buy.recordPrice("case19", caseResults), { perCase: 26_000, cost: 52_000 });
  const opened = [clueOf("case13"), clueOf("case16")];
  const offer = buy.readRecordOffer({ opener: "case19", caseResults, discoveredClues: opened, run: run(), clueOf });
  assert.deepEqual(offer.shut.map((item) => item.caseId), ["case14", "case15", "case17", "case18"]);
  assert.equal(offer.cost, 52_000);
  assert.equal(offer.after, 204_000);
  assert.equal(offer.afford, true);
  // The floor, a vault too small, a story, a replay, a season before 28, a card with no act behind it.
  assert.equal(buy.recordPrice("case19", { case18: closed(1_000), case12: closed(0) }).cost, buy.RECORD_BUY_LEAST);
  assert.equal(buy.readRecordOffer({ opener: "case19", caseResults, discoveredClues: [], run: run({ vault: 10_000 }), clueOf }).afford, false);
  for (const over of [{ story: true }, { rulesMark: 25 }]) assert.equal(buy.readRecordOffer({ opener: "case19", caseResults, discoveredClues: [], run: run(over), clueOf }), null);
  assert.equal(buy.readRecordOffer({ opener: "case01", caseResults, discoveredClues: [], run: run(), clueOf }), null);
  assert.equal(buy.readRecordOffer({ opener: "case19", caseResults, discoveredClues: [], run: null, clueOf }), null);
  // Every record open: nothing to sell.
  const all = buy.closedActCases("case19").map(clueOf);
  assert.equal(buy.readRecordOffer({ opener: "case19", caseResults, discoveredClues: all, run: run(), clueOf }), null);
  // Bought: the record is marked with the card, and the card sells no second one.
  const chosen = buy.pickRecord(offer, "case15");
  assert.deepEqual(chosen.buy, { act: "case19", caseId: "case15", cost: 52_000 });
  assert.equal(chosen.clue.id, clueOf("case15").id);
  assert.equal(chosen.clue.bought, "case19");
  assert.equal(buy.pickRecord(offer, "case13"), null, "an open record is not on the slip");
  assert.equal(buy.readRecordOffer({ opener: "case19", caseResults, discoveredClues: [...opened, chosen.clue], run: run(), clueOf }), null);
  assert.equal(buy.boughtAt("case19", [chosen.clue]), true);
});

test("14-b: a buy is paid out of the vault and held for the case's first decision; a bad one changes nothing", () => {
  const paid = engine.buyActRecord(run(), { act: "case19", caseId: "case15", cost: 52_000 });
  assert.equal(paid.vault, 204_000);
  assert.equal(paid.handVault, 40_000);
  assert.equal(paid.seasonSpent, 52_000);
  assert.equal(paid.lastChange, -52_000);
  assert.deepEqual(paid.recordBuy, { act: "case19", caseId: "case15", cost: 52_000 });
  // It survives a save and is not bought twice.
  assert.deepEqual(engine.normalizeRunState(JSON.parse(JSON.stringify(paid))).recordBuy, paid.recordBuy);
  assert.equal(engine.buyActRecord(paid, { act: "case19", caseId: "case14", cost: 52_000 }).vault, 204_000);
  for (const bad of [null, { act: "case19", caseId: "case20", cost: 52_000 }, { act: "case01", caseId: "case01", cost: 52_000 }, { act: "case19", caseId: "case15", cost: 52_050 }, { act: "case19", caseId: "case15", cost: 5_000 }]) {
    assert.equal(engine.buyActRecord(run(), bad).recordBuy, undefined, JSON.stringify(bad));
  }
  assert.equal(engine.buyActRecord(run({ vault: 50_000 }), { act: "case19", caseId: "case15", cost: 52_000 }).vault, 50_000);
  assert.equal(engine.buyActRecord(run({ story: true }), { act: "case19", caseId: "case15", cost: 52_000 }).recordBuy, undefined);
  // The next case's open lets it go.
  assert.equal(engine.openCaseRun(paid, { caseId: "case20" }).recordBuy, undefined);
});

test("14-b: the chain recheck lets the vault be down by a logged buy, from 28 only", () => {
  const before = { case_id: "case18", dynamics: { windowIndex: 10, busts: 0, cashes: 10, vault: 256_000, handVault: 40_000, [engine.RULES_MARK_KEY]: 28 } };
  const entry = { caseId: "case19", recordBuy: { act: "case19", caseId: "case15", cost: 52_000 } };
  const after = (mark, log) => ({ case_id: "case19", decision_log: log, dynamics: { windowIndex: 11, busts: 0, cashes: 11, vault: 204_000, handVault: 40_000, [engine.RULES_MARK_KEY]: mark } });
  const vaultBreak = (result) => result.breaks.find((item) => item.field === "vault");
  assert.equal(vaultBreak(recheckCaseGap(before, after(28, [entry]))), undefined);
  assert.ok(vaultBreak(recheckCaseGap(before, after(28, [{ caseId: "case19" }]))), "no buy logged: the vault may not go down");
  assert.ok(vaultBreak(recheckCaseGap({ ...before, dynamics: { ...before.dynamics, [engine.RULES_MARK_KEY]: 25 } }, after(25, [entry]))), "a row before 28 has no buy");
});

test("14-b: a bought record counts toward the ending like a record read open", () => {
  const season = (clues) => getEndingVariant({ resources: { trust: 70, legitimacy: 70, capital: 50, humanCost: 0 }, discoveredClues: clues, log: [], casesPlayed: 55, seasonWindows: 100, seasonBusts: 0, sustainedPressure: 40, seasonReframeRoutes: 0 });
  const read = Array.from({ length: 30 }, (_, index) => ({ id: `clue-${index}` }));
  const withBought = [...read, ...Array.from({ length: 7 }, (_, index) => ({ id: `bought-${index}`, bought: "case19" }))];
  const asRead = [...read, ...Array.from({ length: 7 }, (_, index) => ({ id: `bought-${index}` }))];
  assert.equal(season(withBought).id, season(asRead).id);
});

test("14-b: the page's buy (useRelicTable's buyRecord) patches the run and the season's records once", async () => {
  const { buyAtActCard } = await import("../../src/gauntlet/useRelicTable.js");
  const offer = buy.readRecordOffer({ opener: "case19", caseResults, discoveredClues: [], run: run(), clueOf });
  const pick = buy.pickRecord(offer, "case14");
  const patch = buyAtActCard(run(), [], pick);
  assert.equal(patch.gauntletRun.vault, 204_000);
  assert.deepEqual(patch.discoveredClues.map((clue) => clue.bought), ["case19"]);
  assert.equal(buyAtActCard(patch.gauntletRun, patch.discoveredClues, pick), null, "a run holding a buy buys no second one");
  assert.equal(buyAtActCard(run({ vault: 1_000 }), [], pick), null);
  assert.equal(buyAtActCard(run(), [], null), null);
});
