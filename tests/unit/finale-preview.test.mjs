import assert from "node:assert/strict";
import test from "node:test";

import { nodes } from "../../src/gameData.js";
import { STAGED } from "../../src/gauntlet/tableUnlocks.js";
import { endingIfClosed, FINALE_PREVIEW_NODE, landAnswer, previewFinaleAnswers } from "../../src/finalePreview.js";
import { createSeasonBot, POPULATION } from "../../scripts/sim/season-bot.mjs";

/**
 * 9-b: the finale's preview closes the season the way the commit does. A
 * season bot plays whole seasons (scripts/sim/season-bot.mjs, as check:endings
 * plays them); each is taken back to the answer's scene -- the final case not
 * yet closed, its last entry not yet on the log -- and closed again through
 * the preview's functions.
 */
const SEASONS = 8;
const bot = createSeasonBot({ seed: 1000, staged: STAGED });
const played = Array.from({ length: SEASONS }, (_, index) => bot.playSeason(index, POPULATION[index % POPULATION.length], false));

/** The season on the answer's scene, and the answer's entry as the bot landed it. */
function beforeAnswer(season) {
  const log = season.final.log;
  const entry = log.at(-1);
  const { final, ...caseResults } = season.caseResults;
  const discoveredClues = entry.clue ? season.discoveredClues.filter((clue) => clue.id !== entry.clue.id) : season.discoveredClues;
  return { entry, final, state: { nodeId: FINALE_PREVIEW_NODE, cards: nodes[FINALE_PREVIEW_NODE].choices, caseResults, discoveredClues, log: log.slice(0, -1), resources: entry.resourcesBefore } };
}

test("the bot's seasons end on the answer's scene", () => {
  for (const season of played) assert.equal(season.final.log.at(-1).nodeId, FINALE_PREVIEW_NODE);
});

test("closing the season with the answer as it landed gives the ending the season reached", () => {
  let compared = 0;
  for (const season of played) {
    const { entry, final, state } = beforeAnswer(season);
    if (final.covered) continue; // paid off after the close (G34): the result page, not the answer, moved it
    assert.equal(endingIfClosed(state, entry).id, season.ending.id, `season ${season.policy?.name ?? ""}`);
    compared += 1;
  }
  assert.ok(compared >= SEASONS / 2, `only ${compared} seasons compared`);
});

test("a steady preview is the verdict the season reached, whatever the table did with the answer", () => {
  for (const season of played) {
    const { entry, final, state } = beforeAnswer(season);
    if (final.covered) continue;
    const answers = previewFinaleAnswers(state);
    const taken = answers[entry.choiceId];
    assert.ok(taken, entry.choiceId);
    if (taken.steady) assert.equal(taken.endingId, season.ending.id);
  }
});

test("the preview names each of the three answers' endings, cashed flat", () => {
  const { state } = beforeAnswer(played[0]);
  const answers = previewFinaleAnswers(state);
  assert.deepEqual(Object.keys(answers).sort(), ["f_after_burn", "f_after_control", "f_after_witness"]);
  for (const card of state.cards) assert.equal(answers[card.id].endingId, endingIfClosed(state, landAnswer(state, card, "flat")).id);
  for (const entry of Object.values(answers)) assert.deepEqual(Object.keys(entry).sort(), ["endingId", "failure", "label", "steady"]);
  // Burn closes the record endings (getEndingVariant): never HUMAN RECORD or EVIDENCE REFORM.
  for (const season of played) {
    const preview = previewFinaleAnswers(beforeAnswer(season).state).f_after_burn;
    assert.ok(!["human-record", "evidence-reform"].includes(preview.endingId), preview.endingId);
  }
});

test("off the answer's scene there is nothing to preview", () => {
  const { state } = beforeAnswer(played[0]);
  assert.deepEqual(previewFinaleAnswers({ ...state, nodeId: "f_choice" }), {});
});

test("cards other than the three answers get no line", () => {
  const { state } = beforeAnswer(played[0]);
  const answers = previewFinaleAnswers({ ...state, cards: [...state.cards, { id: "f_other", label: "x", effect: {} }, null] });
  assert.equal(Object.keys(answers).length, 3);
  assert.deepEqual(previewFinaleAnswers(), {});
});
