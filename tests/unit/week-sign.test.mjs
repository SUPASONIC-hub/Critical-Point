// 18-a (Q18-a (1), 2026-12-04, 「무게만」): a season begun under any rule of the week from 2026-W51 on (its stamp, `weekEdition` 3)
// is asked 8막's signature -- its weight on the ending only; the board stays the week's. Seasons before it are asked none.
process.env.RULES_NEXT = "1";
const assert = (await import("node:assert/strict")).default;
const { test } = await import("node:test");
const { readFileSync } = await import("node:fs");
const engine = await import("../../src/gauntlet/gauntletEngine.js");
const rules = await import("../../src/gauntlet/weeklyRules.js");
const caseRules = await import("../../src/gauntlet/caseRules.js");
const standing = await import("../../src/seasonStanding.js");
const { getBriefingCaseRuleCase, getBriefingWeekRuleId } = await import("../../src/gauntlet/tableStaging.js");
const { readSignCount } = await import("../../src/gauntlet/signCount.js");

const { WALL_WEEK_EDITION, WALL_WEEK_FIRST, WALL_WEEK_FROM, WEEK_SIGN_EDITION, WEEK_SIGN_FROM, WEEK_RULE_CATALOGUE, normalizeWeekEdition, playsWallWeek, weekEditionAt, weekStartMs } = rules;
const DAY = 24 * 60 * 60 * 1000;
const FROM = weekStartMs(WEEK_SIGN_FROM);
const SIGN_CASES = ["case44", "case46", "case48", "case49"];
const open = (run, caseId = "case44") => engine.openCaseRun(run, { caseId });

test("18-a: the third edition, its number in both modules, and the Monday it starts on", () => {
  assert.equal(WEEK_SIGN_EDITION, 3);
  assert.equal(caseRules.WEEK_SIGN_EDITION, WEEK_SIGN_EDITION, "caseRules.js reads the stamp without the catalogue");
  assert.ok(WEEK_SIGN_EDITION > WALL_WEEK_EDITION, "the editions stack: the third plays the second's numbers too");
  assert.deepEqual([...standing.WALL_WEEK_RULES].sort(), Object.keys(WALL_WEEK_FIRST).sort());
  // 2026-W51's Monday 00:00 KST: 2026-12-13 15:00 UTC, one week after the second edition's.
  assert.equal(WEEK_SIGN_FROM, "2026-W51");
  assert.equal(new Date(FROM).toISOString(), "2026-12-13T15:00:00.000Z");
  assert.equal(FROM - weekStartMs(WALL_WEEK_FROM), 7 * DAY);
  for (const id of Object.keys(WEEK_RULE_CATALOGUE)) {
    assert.equal(weekEditionAt(FROM, id), 3, `${id}: stamped from the Monday on`);
    assert.equal(weekEditionAt(FROM + 400 * DAY, id), 3, id);
    assert.equal(weekEditionAt(FROM - 1, id), Object.hasOwn(WALL_WEEK_FIRST, id) ? 2 : null, `${id}: 2026-W50's last moment is as it was`);
    assert.equal(weekEditionAt(weekStartMs(WALL_WEEK_FROM) - 1, id), null, `${id}: before 2026-W50, no stamp`);
  }
  assert.equal(weekEditionAt(FROM, null), null);
  assert.equal(weekEditionAt(FROM, "no-such-rule"), null);
  assert.equal(weekEditionAt(FROM, "signedByName"), null, "an act's twist is no rule of the week");
});

test("18-a: a saved stamp is kept as an edition its rule can carry, and nothing else", () => {
  assert.equal(normalizeWeekEdition(3, "short-clock"), 3);
  assert.equal(normalizeWeekEdition(3, "near-wall"), 3);
  assert.equal(normalizeWeekEdition(2, "near-wall"), 2);
  assert.equal(normalizeWeekEdition(2, "short-clock"), null, "the second edition is a wall rule's alone");
  for (const value of [1, 4, "3", null, undefined, true]) assert.equal(normalizeWeekEdition(value, "near-wall"), null, String(value));
  assert.equal(normalizeWeekEdition(3, null), null);
  const kept = (run) => engine.normalizeRunState(run).weekEdition;
  assert.equal(kept({ weekRule: "short-clock", weekEdition: 3 }), 3);
  assert.equal(kept({ weekRule: "crisis-week", weekEdition: 3 }), 3);
  assert.equal(kept({ weekRule: "crisis-week", weekEdition: 2 }), 2);
  assert.equal(Object.hasOwn(engine.normalizeRunState({ weekRule: "short-clock", weekEdition: 2 }), "weekEdition"), false);
  assert.equal(Object.hasOwn(engine.normalizeRunState({ weekEdition: 3 }), "weekEdition"), false, "no rule of the week, no stamp");
  assert.equal(Object.hasOwn(engine.normalizeRunState({ story: true, weekRule: "no-such-rule", weekEdition: 3 }), "weekEdition"), false);
  // It rides on every case row, as the second edition's does.
  assert.equal(engine.createRunSummary(engine.normalizeRunState({ weekRule: "short-clock", weekEdition: 3 })).weekEdition, 3);
});

test("18-a: a week's season of the third edition is dealt 8막's signature alone; one before it is dealt nothing", () => {
  const { caseRuleFor } = caseRules;
  for (const weekRule of Object.keys(WEEK_RULE_CATALOGUE)) {
    const third = { weekRule, weekEdition: 3 };
    for (const caseId of SIGN_CASES) {
      assert.equal(caseRuleFor(caseId, third), "signedByName", `${weekRule} ${caseId}`);
      assert.equal(caseRuleFor(caseId, { weekRule }), null, `${weekRule} ${caseId}: no stamp, no signature`);
      assert.equal(caseRuleFor(caseId, { weekRule, weekEdition: 2 }), null, `${weekRule} ${caseId}: the second edition has none`);
    }
    // No other case rule and no other act twist: 사건 09·11·14·16, 3·7막, and 8막's cases without the signature.
    for (const caseId of ["case04", "case09", "case10", "case11", "case14", "case16", "case20", "case32", "case37", "case43", "case45", "case47", "finale"]) assert.equal(caseRuleFor(caseId, third), null, `${weekRule} ${caseId}`);
  }
  assert.equal(caseRuleFor("case44", { weekRule: "short-clock", weekEdition: 3, story: true }), null, "a story run has none");
  assert.equal(caseRuleFor("case44", { weekRule: "short-clock", weekEdition: 3 }, true, false), null, "nor a table before the act twists");
  // NEW GAME+ never moves it there: the signature stays where the act has it, whatever the seed.
  for (const twistSeed of ["a", "b", "c", "d"]) {
    const veteran = { weekRule: "short-clock", weekEdition: 3, veteran: true, twistSeed };
    assert.deepEqual(["case37", "case44", "case46", "case48", "case49"].map((caseId) => caseRuleFor(caseId, veteran)), [null, "signedByName", "signedByName", "signedByName", "signedByName"]);
    assert.equal(caseRules.isTwistMoved("case44", veteran), false);
  }
  // An ordinary season is as it was.
  assert.equal(caseRuleFor("case44", {}), "signedByName");
  assert.equal(caseRuleFor("case11", {}), "near-wall");
});

test("18-a: the case asks how to sign and writes it on its row, and the board stays the week's whichever way", () => {
  for (const weekRule of ["short-clock", "near-wall", "heavy-fracture"]) {
    const asked = open({ weekRule, weekEdition: 3 });
    assert.equal(engine.asksToSign(asked), true, weekRule);
    assert.equal(engine.createRunSummary(asked).signed, "terms", "not choosing is conditions");
    const byName = engine.signCase(asked, "name");
    const terms = engine.signCase(asked, "terms");
    assert.equal(byName.open.signed, "name");
    assert.equal(engine.createRunSummary(byName).signed, "name");
    assert.equal(engine.createRunSummary(byName).weekRule, weekRule);
    assert.equal(engine.createRunSummary(byName).weekEdition, 3);
    // The numbers of the board: the same signed by name, with conditions, and not at all.
    const board = (run) => { const { wallMin, wallMax, chipsScale, seconds, fractureRate, startGauge, sealBreak } = engine.getTableSchema(run); return { wallMin, wallMax, chipsScale, seconds, fractureRate, startGauge, sealBreak }; };
    assert.deepEqual(board(byName), board(asked), `${weekRule}: by name moves no number`);
    assert.deepEqual(board(terms), board(asked), `${weekRule}: nor do conditions`);
    // And the same as the week's board in a case that asks nothing (사건 45, the same act).
    const beside = board(open({ weekRule, weekEdition: 3 }, "case45"));
    assert.deepEqual([board(byName).wallMax - board(byName).wallMin, board(byName).chipsScale, board(byName).seconds], [beside.wallMax - beside.wallMin, beside.chipsScale, beside.seconds], `${weekRule}: the week's board`);
  }
  // A season before the third edition: nothing asked, nothing written (rules-mark33.test.mjs holds the unstamped one).
  const second = open({ weekRule: "near-wall", weekEdition: 2 });
  assert.equal(engine.asksToSign(second), false);
  assert.equal(engine.signCase(second, "name"), second);
  assert.equal(Object.hasOwn(engine.createRunSummary(second), "signed"), false);
  assert.equal(engine.asksToSign(open({ weekRule: "short-clock", weekEdition: 3 }, "case45")), false, "사건 45 has no signature");
});

test("18-a: a wall rule's third edition keeps the second's numbers: the wall at 2, the harm door at 14", () => {
  const third = { weekRule: "near-wall", weekEdition: 3 };
  assert.equal(playsWallWeek(third), true);
  assert.equal(playsWallWeek({ weekRule: "short-clock", weekEdition: 3 }), false);
  const wall = (run) => engine.getTableSchema(engine.normalizeRunState(run)).wallMin;
  assert.equal(wall(third), wall({ weekRule: "near-wall", weekEdition: 2 }));
  assert.equal(wall(third) - wall({ weekRule: "near-wall" }), 2, "2 closer, not the first edition's 4");
  const tally = (stamp) => standing.readCollapseTally([{ gauntlet: stamp }, { gauntlet: stamp }]);
  assert.equal(tally(third).seasonWallWeek, true);
  assert.equal(tally({ weekRule: "crisis-week", weekEdition: 3 }).seasonWallWeek, true);
  assert.equal(tally({ weekRule: "short-clock", weekEdition: 3 }).seasonWallWeek, false, "another rule's stamp opens no wall-week door");
  assert.equal(tally({ weekRule: "short-clock", weekEdition: 3 }).seasonWeekRule, "short-clock");
});

test("18-a: the season's signatures are counted and lean on the last answer, as in an ordinary season", () => {
  const rows = (way) => SIGN_CASES.map((caseId) => ({ gauntlet: engine.createRunSummary(engine.signCase(open({ weekRule: "short-clock", weekEdition: 3 }, caseId), way)) }));
  // 18-b (RULES_MARK 36): the rows of a season begun now carry 36, so the tally says three count for half too (rules-mark36.test.mjs).
  assert.deepEqual(standing.readSignTally(rows("name")), { seasonSignedByName: 4, seasonSignedTerms: 0, seasonSignHalf: true });
  assert.deepEqual(standing.readSignTally(rows("terms")), { seasonSignedByName: 0, seasonSignedTerms: 4, seasonSignHalf: true });
  assert.deepEqual(standing.readSignLean("witness", standing.readSignTally(rows("name"))), { way: "name", count: 4, key: "trust", delta: 6 });
  assert.deepEqual(standing.readSignLean("burn", standing.readSignTally(rows("terms"))), { way: "terms", count: 4, key: "trust", delta: -6 });
  // The panel's count so far reads the same rows, this case as it is signed now included.
  const stored = Object.fromEntries(rows("name").slice(0, 2).map((row, index) => [SIGN_CASES[index], row]));
  const count = readSignCount(stored, engine.signCase(open({ weekRule: "short-clock", weekEdition: 3 }, "case48"), "name"));
  assert.equal(count.name, 3);
});

test("18-a: the briefing prints the week's panel, and the signature line says the board stays the week's, in three languages", async () => {
  // The week's panel stands on the opening page; the case's own rule panel (and its chips and wall line) does not replace it.
  const { nodes } = await import("../../src/gameData.js");
  const third = { weekRule: "short-clock", weekEdition: 3 };
  const entry = Object.entries(nodes).find(([nodeId, node]) => node?.caseId === "case44" && getBriefingWeekRuleId(node, nodeId, third));
  assert.ok(entry, "사건 44's opening page");
  assert.equal(getBriefingWeekRuleId(entry[1], entry[0], third), "short-clock");
  assert.equal(getBriefingCaseRuleCase(entry[1], entry[0], third), "case44", "the case is named, and WeekRulePanel.jsx reads the week's rule first");
  assert.equal(getBriefingCaseRuleCase(entry[1], entry[0], { weekRule: "short-clock" }), null);
  const panel = readFileSync(new URL("../../src/gauntlet/WeekRulePanel.jsx", import.meta.url), "utf8");
  assert.match(panel, /const week = getWeekRule\(id, \{ first: !playsWallWeek\(run\) \}\);\s[^]*?const rule = week \?\? /, "the week's rule first");
  assert.match(panel, /\{run\.weekRule \? <p id="gx-sign-name-wall" data-testid="sign-week-board">\{edgeCopy\.signWeek\}<\/p> : \(/);
  const copies = [(await import("../../src/copy/edge.js")).default, (await import("../../src/locales/en/screens/edge.js")).default, (await import("../../src/locales/ja/screens/edge.js")).default];
  for (const [index, copy] of copies.entries()) {
    assert.equal(typeof copy.signWeek, "string", String(index));
    assert.ok(copy.signWeek.length >= 10 && copy.signWeek.length <= copy.sign.nameWall.length + 4, `${index}: no longer than the line it stands in for (${copy.signWeek.length})`);
    assert.doesNotMatch(copy.signWeek, /[{}]/);
  }
  assert.equal(new Set(copies.map((copy) => copy.signWeek)).size, 3);
});
