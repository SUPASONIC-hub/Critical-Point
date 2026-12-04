import assert from "node:assert/strict";
import { test } from "node:test";

import { ACT_TALLY_CASES, MINI_TALLY_CASES, buildActTallyModel, buildActTallyShareText, describeNearLine, readLargestStake, tallyCaseLabel, toResultCardModel } from "../../src/actTally.js";
import { ACT_START_CASES } from "../../src/gauntlet/actCardGate.js";
import { CASE_SEQUENCE } from "../../src/gameCases.js";
import { getEndingVariant, getSeasonStrain } from "../../src/gameLogic.js";
import { getJudgementHabit } from "../../src/judgementHabit.js";
import { nearestEnding } from "../../src/nearestEnding.js";
import { drawResultCard } from "../../src/resultCard.js";
import { RESULT_CARD_LABELS } from "../../src/resultCardModel.js";
import actTallyCopy from "../../src/copy/actTally.js";
import { fill } from "../../src/locale.js";
import seasonEndCopy from "../../src/copy/seasonEnd.js";
import enScreens from "../../src/locales/en/screens/index.js";
import jaScreens from "../../src/locales/ja/screens/index.js";

/**
 * N1 막 끝 중간 결산 (owner's answer Q2 (1), 2026-11-12). Display only: what is
 * held here is where it appears, that it says what the finale's own functions
 * say of the same season, and that it changes nothing it is handed.
 */
const ORIGIN = "https://critical-point-wn6p.onrender.com";
const HOST = "critical-point-wn6p.onrender.com";

/** A closed case: its table record, the standing it closed on and its harm. */
function summary({ banked = 0, lost = 0, cashes = 2, busts = 0, pushes = 4, trust = 60, legitimacy = 60, capital = 80, harm = 0, burst = 40, rank = "B" } = {}) {
  return {
    burstScore: burst,
    rank,
    finalHumanCost: harm,
    finalResources: { time: 0, capital, trust, legitimacy, humanCost: harm, fatigue: 0 },
    pushRecord: { busts, cashes, bestMultiplier: 1.5, potBanked: banked, potLost: lost, pushes, bestLogic: 0, grooveBanked: 0 },
    logicRecord: { windows: cashes + busts, keeps: 0, breaks: 0, busts, best: 2 },
  };
}

function season(caseIds, make = () => summary()) {
  return {
    caseResults: Object.fromEntries(caseIds.map((caseId, index) => [caseId, make(caseId, index)])),
    discoveredClues: ["clue-1", "clue-2"],
    log: [],
    resources: { time: 72, capital: 100, trust: 50, legitimacy: 50, humanCost: 0, fatigue: 10 },
  };
}
const upTo = (caseId) => CASE_SEQUENCE.slice(0, CASE_SEQUENCE.indexOf(caseId));

test("the tally rides on the act cards after 프롤로그, 사건 18 and 사건 36, and on no other", () => {
  assert.deepEqual([...ACT_TALLY_CASES], ["case01", "case19", "case37"]);
  for (const caseId of ACT_TALLY_CASES) assert.ok(ACT_START_CASES.includes(caseId), `${caseId} opens an act`);
  assert.deepEqual(ACT_TALLY_CASES.map((caseId) => CASE_SEQUENCE[CASE_SEQUENCE.indexOf(caseId) - 1]), ["prologue05", "case18", "case36"]);
  const played = season(upTo("case08"));
  // N23: 사건 07's report carries a small one, keyed by the act card that follows it (사건 08's).
  assert.deepEqual([...MINI_TALLY_CASES], ["case08"]);
  assert.ok(buildActTallyModel("case08", played));
  for (const caseId of ACT_START_CASES.filter((id) => !ACT_TALLY_CASES.includes(id) && !MINI_TALLY_CASES.includes(id))) assert.equal(buildActTallyModel(caseId, played), null, caseId);
  assert.deepEqual(Object.keys(actTallyCopy.ends), [...ACT_TALLY_CASES, ...MINI_TALLY_CASES]);
  assert.deepEqual(Object.keys(actTallyCopy.corners), [...ACT_TALLY_CASES, ...MINI_TALLY_CASES]);
});

test("a season with no closed case, or a save that does not read, draws no tally", () => {
  assert.equal(buildActTallyModel("case19", {}), null);
  assert.equal(buildActTallyModel("case19", null), null);
  assert.equal(buildActTallyModel("case19", { caseResults: "broken" }), null);
  assert.equal(buildActTallyModel("case19", { caseResults: { case01: null } }), null);
  assert.equal(buildActTallyShareText(null, ORIGIN), "");
});

test("the nearest ending is the one the ruling gives the season so far, and the next is nearestEnding's", () => {
  const seasons = [
    season(upTo("case01")),
    season(upTo("case19"), (caseId, index) => summary({ trust: 80 + (index % 3), legitimacy: 55 })),
    season(upTo("case37"), () => summary({ legitimacy: 90, trust: 70 })),
    season(upTo("case37"), () => summary({ harm: 60, busts: 3, cashes: 0 })),
  ];
  const caseIds = ["case01", "case19", "case37", "case37"];
  seasons.forEach((played, index) => {
    const model = buildActTallyModel(caseIds[index], played);
    const input = { resources: played.resources, discoveredClues: played.discoveredClues, log: played.log, ...getSeasonStrain(played.caseResults) };
    const ruled = getEndingVariant(input);
    assert.equal(model.endingId, ruled.id);
    assert.equal(model.endingLabel, ruled.label);
    assert.equal(model.endingName, seasonEndCopy.names[ruled.id]);
    assert.equal(model.failure, ruled.failure === true);
    assert.equal(model.nearLine, describeNearLine(nearestEnding({ ...input, endingId: ruled.id })));
  });
  // A collapsing season says so in the wall's colour and names no next ending.
  const collapsed = buildActTallyModel("case37", seasons[3]);
  assert.equal(collapsed.endingId, "collapse");
  assert.equal(collapsed.failure, true);
  assert.equal(collapsed.nearLine, "");
});

test("the next ending's line uses the report's words for each gap", () => {
  assert.equal(describeNearLine(null), "");
  assert.equal(describeNearLine({ burn: true }), "");
  assert.equal(
    describeNearLine({ label: "OPEN OVERSIGHT", gaps: [{ key: "clues", value: 2 }, { key: "trust", value: 3 }] }),
    "한 걸음 옆: OPEN OVERSIGHT까지 단서 2개 모자람 · 믿음 3 모자람",
  );
  assert.equal(
    describeNearLine({ label: "FIELD PACT", gaps: [{ key: "pactGap", value: 4 }, { key: "trustOver", value: 1 }, { key: "unknown", value: 1 }] }),
    "한 걸음 옆: FIELD PACT까지 믿음이 공정함보다 4 더 높아야 함 · 믿음 1 넘침",
  );
});

test("the biggest pot is the case that banked or lost the most, kept winning a tie", () => {
  const caseResults = {
    prologue02: summary({ banked: 900 }),
    case04: summary({ banked: 4800, lost: 1200 }),
    case07: summary({ lost: 4800 }),
    case09: summary({ banked: 300, lost: 5200 }),
    final: summary({ banked: 99999 }),
  };
  assert.deepEqual(readLargestStake(caseResults), { caseId: "case09", pot: 5200, kept: false });
  delete caseResults.case09;
  assert.deepEqual(readLargestStake(caseResults), { caseId: "case04", pot: 4800, kept: true });
  assert.equal(readLargestStake({ case01: summary(), case02: "broken" }), null);
  assert.equal(readLargestStake(undefined), null);

  const model = buildActTallyModel("case19", { caseResults: { case04: summary({ banked: 4800 }), case09: summary({ lost: 5200 }) } });
  assert.equal(model.stakeLine, "5,200 · 사건 09에서 벽에 잃음");
  assert.equal(buildActTallyModel("case19", { caseResults: { case04: summary({ banked: 4800 }) } }).stakeLine, "4,800 · 사건 04에서 금고로");
  assert.equal(buildActTallyModel("case01", { caseResults: { prologue01: summary() } }).stakeLine, actTallyCopy.stakeNone);
  assert.equal(tallyCaseLabel("prologue03"), "프롤로그 3");
  assert.equal(tallyCaseLabel("case18"), "사건 18");
});

test("the judging type is the season's 판단 습관, and a season too short for one says it is not named yet", () => {
  const short = buildActTallyModel("case01", { caseResults: { prologue01: summary({ cashes: 1 }) } });
  assert.equal(short.habitTitle, actTallyCopy.habitPending);
  assert.equal(short.habitLine, "");
  const played = season(upTo("case19"));
  const habit = getJudgementHabit(played.caseResults);
  assert.ok(habit, "eighteen cases name a habit");
  const model = buildActTallyModel("case19", played);
  assert.equal(model.habitTitle, habit.title);
  assert.equal(model.habitLine, habit.line);
  assert.match(model.habitCard, new RegExp(habit.title));
});

test("it changes nothing it is handed", () => {
  const played = season(upTo("case37"), (caseId, index) => summary({ banked: index * 10, trust: 70 }));
  const before = structuredClone(played);
  buildActTallyModel("case37", played);
  toResultCardModel(buildActTallyModel("case37", played), HOST);
  assert.deepEqual(played, before);
});

test("the picture is the finale's card with 가까운 결말, the act in its corner and the biggest pot beside the 논리 유지력", () => {
  const played = season(upTo("case19"), (caseId, index) => summary({ banked: 100 * index, burst: 30 + index, rank: index === 5 ? "A" : "B" }));
  const model = buildActTallyModel("case19", { ...played, playerName: "SENTINEL-PLAYER" });
  const card = toResultCardModel(model, HOST);
  assert.equal(card.endingHeading, "가까운 결말");
  assert.equal(card.season, "ACT 3 · MIDSEASON");
  assert.equal(card.vaultLine, "가장 큰 판돈 2,200");
  assert.equal(card.modeTitle, model.habitTitle);
  assert.equal(card.endingName, model.endingName);
  assert.equal(card.endingTitle, model.nearLine);
  assert.equal(card.host, HOST);
  assert.equal(card.bestBurst, 52);
  assert.ok(!JSON.stringify(card).includes("SENTINEL"), "nothing that says who played");
  const texts = [];
  const ctx = {
    font: "", fillStyle: "", strokeStyle: "", textAlign: "left", textBaseline: "", lineWidth: 1,
    measureText: (text) => ({ width: String(text).length * 20 }),
    fillText: (text) => texts.push(text),
    fillRect() {},
    strokeRect() {},
  };
  drawResultCard(ctx, card, { ground: "g", panel: "p", text: "t", dim: "d", accent: "a", heat: "h", fontFamily: "sans-serif" });
  assert.ok(texts.includes("가까운 결말"));
  assert.ok(!texts.includes(RESULT_CARD_LABELS.ending));
  assert.ok(texts.includes("ACT 3 · MIDSEASON"));
  assert.ok(texts.includes("가장 큰 판돈 2,200"));
  // No pot moved: no line beside the 논리 유지력.
  assert.equal(toResultCardModel(buildActTallyModel("case19", season(upTo("case19"))), HOST).vaultLine, "");
});

test("the copied line names the act, the type and the ending, and ends at the site", () => {
  const model = buildActTallyModel("case37", season(upTo("case37")));
  const text = buildActTallyShareText(model, `${ORIGIN}/`);
  const mark = `?from=card${model.habitId ? `&h=${model.habitId}` : ""}`;
  assert.equal(text, `「임계점: CRITICAL POINT」 시즌을 6막 끝 · 사건 36까지 왔습니다. 판단 유형은 '${model.habitTitle}', 가까운 결말은 '${model.endingName}'. ${ORIGIN}/${mark}`);
  // 유입 1: an English or Japanese page shares its own start page.
  assert.ok(buildActTallyShareText(model, ORIGIN, "en").endsWith(`${ORIGIN}/en/${mark}`));
  assert.ok(buildActTallyShareText(model, ORIGIN, "ja").endsWith(`${ORIGIN}/ja/${mark}`));
  assert.ok(!buildActTallyShareText(model).includes("http"));
});

test("English and Japanese say every line the Korean does, with the same blanks", () => {
  const blanks = (text) => [...String(text).matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
  const walk = (ko, other, path) => {
    for (const [key, value] of Object.entries(ko)) {
      // A line with no Korean in it (the picture's corner) is the same in every language, and is not laid over.
      if (!/[가-힣]/.test(JSON.stringify(value))) continue;
      assert.ok(Object.hasOwn(other, key), `${path}.${key}`);
      if (typeof value === "object") walk(value, other[key], `${path}.${key}`);
      else assert.deepEqual(blanks(other[key]), blanks(value), `${path}.${key}`);
    }
  };
  walk(actTallyCopy, enScreens.actTally, "en");
  walk(actTallyCopy, jaScreens.actTally, "ja");
  // The makers speak as 우리 (we).
  assert.match(actTallyCopy.note, /우리/);
  assert.match(enScreens.actTally.note, /\bwe\b/);
  assert.match(jaScreens.actTally.note, /私たち/);
});

// 9-c·9-d (12-01): the line under the three rows on the act cards of 사건 19 and 37.
test("9-c: a season at 0.8 of the collapse line or more reads the line and what the cases left may take", async () => {
  const { buildStandingLine, collapseAllowance, readCollapseLine, STANDING_LINE_CASES } = await import("../../src/actTally.js");
  assert.deepEqual([...STANDING_LINE_CASES], ["case19", "case37"]);
  const at = (caseId, harm) => season(upTo(caseId), () => summary({ harm }));
  // Under 0.8 of 13 (10.4): no collapse line.
  assert.equal(readCollapseLine(at("case19", 10).caseResults), null);
  const near = readCollapseLine(at("case19", 11).caseResults);
  assert.equal(near.left, CASE_SEQUENCE.length - upTo("case19").length);
  assert.equal(near.over, false);
  // (13 × 55 − 11 × 23) ÷ 32, cut to a tenth.
  assert.equal(near.allow, collapseAllowance(11 * 23, 13, 32));
  assert.equal(near.allow, Math.floor(((13 * 55 - 11 * 23) * 10) / 32) / 10);
  const over = buildStandingLine("case19", at("case19", 14));
  assert.equal(over.kind, "collapse");
  assert.equal(over.level, "over");
  assert.match(over.sentence, new RegExp(actTallyCopy.collapse.over.split("{")[0]));
  // Too far for the cases left without harm: the shut sentence, never a negative allowance.
  const shut = buildStandingLine("case37", at("case37", 20));
  assert.ok(shut.sentence.startsWith(actTallyCopy.collapse.shut.replace("{left}", "14").split("{")[0]));
  // Not on the other act cards, and not on 사건 07's small one.
  assert.equal(buildStandingLine("case01", at("case19", 14)), null);
  assert.equal(buildActTallyModel("case08", at("case08", 14)).standingLine, null);
});

test("9-d: under the line, the nearest ending's gaps read as a pace over the main story's cases left", async () => {
  const { readPace } = await import("../../src/actTally.js");
  assert.equal(readPace(null, { casesClosed: 23 }), null);
  assert.equal(readPace({ burn: true }, { casesClosed: 23 }), null);
  const pace = readPace({ id: "evidence-reform", label: "EVIDENCE REFORM", gaps: [{ key: "legitimacy", value: 4 }, { key: "clues", value: 2 }] }, { casesClosed: 23, clues: 8 });
  assert.equal(pace.left, 32);
  // 4 × 55 ÷ 32 = 6.9 → about +7 a case.
  assert.deepEqual(pace.items[0], { key: "legitimacy", value: 4, pace: 7 });
  // 10 of 23 asked now → about 24 of 55 by the end: 16 more.
  assert.equal(pace.items[1].count, Math.ceil((10 / 23) * 55) - 8);
  const played = season(upTo("case19"), () => summary({ harm: 2 }));
  const model = buildActTallyModel("case19", played);
  if (model.standingLine) {
    assert.equal(model.standingLine.kind, "pace");
    assert.ok(model.standingLine.sentence.length > 0);
  }
});

test("9-c·9-d words are there in every language", () => {
  for (const words of [actTallyCopy, enScreens.actTally, jaScreens.actTally]) {
    assert.deepEqual(Object.keys(words.collapse), ["title", "short", "under", "over", "shut", "covers", "nextPay", "bust", "bustSpoken", "bustOpen", "bustShut", "recklessOpen", "recklessShut", "recklessAlso"]);
    assert.deepEqual(Object.keys(words.pace.items), Object.keys(actTallyCopy.pace.items));
  }
});

// 사건 18 회복 1안 (12-02, the user's 「1」): display only -- the BUST door and the next payment on the collapse line.
test("사건 18 회복 1안: the collapse line says how near the BUST door is and what the next payment costs", async () => {
  const { buildStandingLine, readCollapseLine } = await import("../../src/actTally.js");
  const { PAY_LADDER, PAY_MOST } = await import("../../src/gauntlet/settlementPay.js");
  const { ENDING_GATES } = await import("../../src/gameConstants.js");
  const closed = upTo("case19");
  // 23 cases at 11 a case, 1 BUST in 6 tables each: 16.6%, cut to 16 and never rounded up.
  const near = season(closed, () => summary({ harm: 11, busts: 1, cashes: 5 }));
  const line = readCollapseLine(near.caseResults);
  assert.deepEqual(line.bust, { rate: 16, gate: 20, harmGate: ENDING_GATES.collapseOverreachHarm, reached: false });
  assert.equal(line.nextPay, PAY_LADDER[0]);
  assert.equal(line.covers, PAY_MOST);
  const open = buildStandingLine("case19", near);
  assert.equal(open.bust, "BUST 문 16% / 20% · 사건당 10 이상에서 BUST가 20%에 닿으면 붕괴");
  assert.equal(open.bustSpoken, "BUST 문: 이번 시즌 BUST 16%, 한계 20% · 사건당 10 이상에서 BUST가 20%에 닿으면 붕괴", "said with the two percents named");
  assert.ok(open.sentence.endsWith(` · 다음 보상금 ${PAY_LADDER[0].toLocaleString("en-US")} (남은 ${PAY_MOST}번)`), open.sentence);
  // A fifth of the tables or more: the door is reached.
  const reached = buildStandingLine("case19", season(closed, () => summary({ harm: 11, busts: 1, cashes: 4 })));
  assert.match(reached.bust, /^BUST 문 20% \/ 20% · 닿음: 사건당 10 아래로 내리거나 BUST를 20% 아래로$/);
  // Three cases paid off: the fourth step of the ladder, seven left.
  const paid = season(closed, (caseId, index) => ({ ...summary({ harm: 14 }), ...(index < 3 ? { covered: { cost: PAY_LADDER[index], harm: 1 } } : {}) }));
  const after = readCollapseLine(paid.caseResults);
  assert.equal(after.nextPay, PAY_LADDER[3]);
  assert.equal(after.covers, PAY_MOST - 3);
  // The ladder spent: no next price, the count alone.
  const spent = season(closed, (caseId, index) => ({ ...summary({ harm: 14 }), ...(index < PAY_MOST ? { covered: { cost: PAY_LADDER[index], harm: 1 } } : {}) }));
  assert.equal(readCollapseLine(spent.caseResults).nextPay, null);
  assert.ok(buildStandingLine("case19", spent).sentence.endsWith(actTallyCopy.collapse.covers.replace("{n}", "0")));
  // Story mode: no payments, no price.
  assert.equal(readCollapseLine(near.caseResults, { story: true }).nextPay, null);
  // The pace line carries no door.
  const calm = buildStandingLine("case19", season(closed, () => summary({ harm: 2 })), { id: "evidence-reform", label: "EVIDENCE REFORM", gaps: [{ key: "legitimacy", value: 4 }] });
  assert.equal(calm.kind, "pace");
  assert.equal(calm.bust, "");
  assert.equal(calm.bustSpoken, "");
});

test("사건 18 회복 1안: the BUST door reads the ruling's own gate, and is not there under 10 a case", async () => {
  const { readBustDoor } = await import("../../src/actTally.js");
  const { getSeasonStanding } = await import("../../src/seasonStanding.js");
  const at = (harm, busts, cashes) => getSeasonStanding({ caseResults: season(upTo("case19"), () => summary({ harm, busts, cashes })).caseResults });
  assert.equal(readBustDoor(at(9, 1, 1)), null);
  assert.equal(readBustDoor(null), null);
  const door = readBustDoor(at(10, 1, 1));
  assert.equal(door.reached, true);
  assert.equal(door.rate, 50);
  // The words in every language carry the same blanks.
  for (const words of [actTallyCopy, enScreens.actTally, jaScreens.actTally]) {
    for (const key of ["nextPay", "bust", "bustOpen", "bustShut"]) {
      assert.deepEqual(words.collapse[key].match(/\{\w+\}/g).sort(), actTallyCopy.collapse[key].match(/\{\w+\}/g).sort(), key);
    }
  }
});

// 16-c (12-03, the user's (1)): the third door on the act card from 0.8 of it -- 「피해 10 이상 또는 BUST >= 0.8×R」.
test("16-c: the act card reads the third door from 0.8 of it, on a season with little harm too", async () => {
  const { buildStandingLine, readRecklessDoor } = await import("../../src/actTally.js");
  const { getSeasonStanding } = await import("../../src/seasonStanding.js");
  const { ENDING_GATES } = await import("../../src/gameConstants.js");
  const gate = Math.round(ENDING_GATES.collapseRecklessRate * 100);
  const seasonAt = (harm, busts, cashes) => season(upTo("case19"), () => summary({ harm, busts, cashes }));
  const at = (harm, busts, cashes) => getSeasonStanding({ caseResults: seasonAt(harm, busts, cashes).caseResults });
  assert.equal(readRecklessDoor(at(2, 1, 4)), null, "20% is under 0.8 of the door");
  assert.equal(readRecklessDoor(null), null);
  assert.deepEqual(readRecklessDoor(at(2, 7, 13)), { rate: 35, gate, reached: false });
  assert.equal(readRecklessDoor(at(2, 1, 1)).reached, true);
  // Little harm: no collapse line, the pace line carries the door.
  const near = seasonAt(2, 7, 13);
  const line = buildStandingLine("case19", near, nearestEnding({ ...getSeasonStrain(near.caseResults), endingId: "open-question" }), getSeasonStrain(near.caseResults));
  assert.equal(line.bust, fill(actTallyCopy.collapse.bust, { rate: 35, bustGate: gate }) + fill(actTallyCopy.collapse.recklessOpen, { bustGate: gate }));
  assert.ok(line.bustSpoken.startsWith(fill(actTallyCopy.collapse.bustSpoken, { rate: 35, bustGate: gate })));
  const over = seasonAt(2, 1, 1);
  const overLine = buildStandingLine("case19", over, nearestEnding({ ...getSeasonStrain(over.caseResults), endingId: "open-question" }), getSeasonStrain(over.caseResults));
  assert.ok(overLine.bust.endsWith(fill(actTallyCopy.collapse.recklessShut, { bustGate: gate })), overLine.bust);
  // Harm past 10 and a near collapse line: the 10-a-case door's line, the third door as its tail.
  const both = seasonAt(12, 1, 1);
  assert.ok(buildStandingLine("case19", both, null, {}).bust.endsWith(fill(actTallyCopy.collapse.recklessAlso, { bustGate: gate })));
  for (const words of [actTallyCopy, enScreens.actTally, jaScreens.actTally]) {
    for (const key of ["recklessOpen", "recklessShut", "recklessAlso"]) assert.deepEqual(words.collapse[key].match(/\{\w+\}/g), ["{bustGate}"], key);
  }
});
