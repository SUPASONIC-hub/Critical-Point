import assert from "node:assert/strict";
import { test } from "node:test";

import sideCaseCopy from "../../src/copy/sideCase.js";
import { initialResources } from "../../src/gameConstants.js";
import { drawRelicOffer } from "../../src/gauntlet/gauntletEngine.js";
import { HANDED_RELICS } from "../../src/gauntlet/relics.js";
import { SIDE_CASES } from "../../src/nodes/sidePacks.js";
import { caseAfterStoryLink, SIDE_GIVERS, storyJustClosedBefore } from "../../src/sideCases.js";
import { SIDE_START_RULE, sideStartResources } from "../../src/sideStart.js";
import { createSideRun, prepareSidePack } from "../../src/state/sideRun.js";
import { withOpeningCosts, withSideEcho } from "../../src/viewModels/sceneViewModels.js";

/**
 * 게임성 10차 10-a (2026-12-01, 3안): a story between cases starts from the
 * run's resources, its ending reaches the next case's first briefing in one
 * line, and its person hands the next draft's handed card over -- by name
 * only. The guard's measurement is scripts/report-side-tables.mjs.
 */

const root = new URL("../..", import.meta.url).href.replace(/\/$/, "");
const STORIES = SIDE_CASES.filter((entry) => !entry.fixture);
const loadPack = async (id) => prepareSidePack((await import(`${root}/src/nodes/${id}.js`))[id]);
const CLOSING = { time: 41, capital: 77, trust: 62, legitimacy: 48, humanCost: 9, fatigue: 27 };

test("the start rule is one the report measured: run or mid", () => {
  assert.ok(["run", "mid"].includes(SIDE_START_RULE));
});

test("a story starts from the closing row; the pack's own without one, and halfway under mid", async () => {
  const pack = await loadPack("side02");
  const own = pack.startState.resources;
  assert.deepEqual(sideStartResources(pack, CLOSING, "run"), CLOSING);
  assert.deepEqual(sideStartResources(pack, CLOSING, "fixed"), own);
  assert.deepEqual(sideStartResources(pack, null), own);
  assert.deepEqual(sideStartResources(pack, { ...CLOSING, trust: "x" }), own, "a row with a field that is not a number is not used");
  const mid = sideStartResources(pack, CLOSING, "mid");
  for (const key of Object.keys(initialResources)) assert.equal(mid[key], Math.round((own[key] + CLOSING[key]) / 2), key);
  assert.deepEqual(sideStartResources({}, null), initialResources, "a pack with no start of its own falls back to the season's first");
});

test("createSideRun takes the start it is handed, and the pack's own when it is handed none", async () => {
  const pack = await loadPack("side01");
  assert.deepEqual(createSideRun(pack, { runId: "t" }).resources, pack.startState.resources);
  assert.deepEqual(createSideRun(pack, { runId: "t", resources: CLOSING }).resources, CLOSING);
  assert.deepEqual(createSideRun(pack, { runId: "t", resources: { trust: 3 } }).resources, { ...pack.startState.resources, trust: 3 });
});

test("every ending of every story has its echo line in each language, and every story a giver the dictionaries name", async () => {
  const languages = ["en", "ja"];
  const dictionaries = Object.fromEntries(await Promise.all(languages.map(async (lang) => [lang, (await import(`${root}/src/locales/${lang}/screens/sideCase.js`)).default])));
  const speakers = Object.fromEntries(await Promise.all(languages.map(async (lang) => [lang, (await import(`${root}/src/locales/${lang}/index.js`)).speakers])));
  for (const entry of STORIES) {
    const pack = await loadPack(entry.id);
    assert.equal(Object.keys(pack.outcomes).length, 3, entry.id);
    for (const outcomeId of Object.keys(pack.outcomes)) {
      assert.ok(sideCaseCopy.echoes[entry.id]?.[outcomeId], `ko ${entry.id} ${outcomeId}`);
      for (const lang of languages) assert.ok(dictionaries[lang].echoes?.[entry.id]?.[outcomeId], `${lang} ${entry.id} ${outcomeId}`);
    }
    assert.deepEqual(Object.keys(sideCaseCopy.echoes[entry.id]).sort(), Object.keys(pack.outcomes).sort(), `${entry.id}: no echo for an ending that is not there`);
    const giver = SIDE_GIVERS[entry.id];
    assert.ok(giver, entry.id);
    for (const lang of languages) assert.ok(speakers[lang][giver], `${lang} names ${giver}`);
  }
  for (const lang of languages) assert.match(dictionaries[lang].echoLine, /\{label\}.*\{echo\}/);
});

test("storyJustClosedBefore: the story closed after the case before it, on the case after it only", () => {
  const story = STORIES.find((entry) => entry.id === "side01");
  const after = caseAfterStoryLink(story);
  assert.equal(after, "case18");
  const caseResults = { case17: { completedAt: "2026-12-01T10:00:00.000Z" } };
  const record = { side01: { closedAt: "2026-12-01T10:20:00.000Z", outcomeChoiceId: "s1_after_order", inProgress: null } };
  assert.deepEqual(storyJustClosedBefore("case18", { caseResults, record }), { id: "side01", label: story.label, outcomeChoiceId: "s1_after_order", giver: "반재욱" });
  assert.equal(storyJustClosedBefore("case17", { caseResults, record }), null, "not the case before it");
  assert.equal(storyJustClosedBefore("case19", { caseResults, record }), null, "not a later case");
  assert.equal(storyJustClosedBefore("case18", { caseResults, record: {} }), null, "not a story never closed");
  assert.equal(storyJustClosedBefore("case18", { caseResults: {}, record }), null, "not without the case before's row");
  assert.equal(
    storyJustClosedBefore("case18", { caseResults: { case17: { completedAt: "2026-12-02T09:00:00.000Z" } }, record }),
    null,
    "not a story closed before the case it follows was closed again (an earlier season)",
  );
  assert.equal(storyJustClosedBefore(null, { caseResults, record }), null);
});

test("withSideEcho hands the spine back as it was when there is no story, adds it when there is, and reads once per case and rows", () => {
  const spine = { question: "q" };
  const rows = {};
  let reads = 0;
  const read = (caseId) => {
    reads += 1;
    return caseId === "case18" ? { id: "side01" } : null;
  };
  assert.equal(withSideEcho(spine, "case17", rows, read), spine);
  assert.deepEqual(withSideEcho(spine, "case18", rows, read), { question: "q", sideEcho: { id: "side01" } });
  withSideEcho(spine, "case18", rows, read);
  assert.equal(reads, 2, "the same case and rows are not read again");
  withSideEcho(spine, "case18", {}, read);
  assert.equal(reads, 3, "new rows are");
  // withOpeningCosts carries it when it is handed the case.
  const echoed = withOpeningCosts(spine, null, "case99", rows);
  assert.equal(echoed, spine, "a case with no story before it keeps the spine");
});

test("the giver is a name only: the draft is dealt from the seed, the pool, the hand and the side, as before", () => {
  // RelicDraft.jsx takes the story's person as `handedName` and prints it; the engine deals the same three cards.
  const first = drawRelicOffer("case17:seed", undefined, [], "people");
  assert.deepEqual(drawRelicOffer("case17:seed", undefined, [], "people"), first);
  assert.ok(HANDED_RELICS.people.includes(first[0]));
});
