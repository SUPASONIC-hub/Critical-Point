import assert from "node:assert/strict";
import { test } from "node:test";

import { CASE_SEQUENCE } from "../../src/gameCases.js";
import { recheckChain } from "../../src/chainRecheck.js";
import { STAGED } from "../../src/gauntlet/tableUnlocks.js";
import { createSeasonBot } from "../../scripts/sim/season-bot.mjs";
import { formatSideLine, loadSideKit, sideSeed } from "../../scripts/sim/side-play.mjs";

// 13-b (side-play.mjs): the season bot plays the stories between cases only
// when it is handed the kit, carries their net into the vault as the page
// does, and leaves the season's own boards and its ranking score as they were.

const kit = await loadSideKit();
const play = (side, archetype, seed) => createSeasonBot({ seed, staged: STAGED, side }).playSeason(0, archetype);
const rowsOf = (season) => CASE_SEQUENCE.map((caseId) => ({ run_id: "bot-side", case_id: caseId, dynamics: season.caseDynamics[caseId], decision_log: season.caseLogs[caseId] }));

test("the eleven stories, each after the case it follows", () => {
  assert.equal(kit.stories.length, 11);
  for (const { entry } of kit.stories) assert.ok(CASE_SEQUENCE.includes(entry.unlockAfter), entry.id);
  assert.notEqual(sideSeed(0, "side01"), sideSeed(0, "side02"));
  assert.notEqual(sideSeed("pair:money:0", "side01"), sideSeed("pair:money:1", "side01"));
});

for (const [archetype, seed] of [["balanced", 20261203], ["money", 20261204]]) {
  test(`${archetype}: the stories move the vault by their carries alone, and the score stays`, () => {
    const off = play(null, archetype, seed);
    const on = play(kit, archetype, seed);
    assert.equal(off.side, null);
    assert.equal(on.side.plays, 11);
    assert.equal(on.side.refused, 0);
    assert.equal(on.side.carries.length, 11);
    // The season's own boards are dealt and played as without the stories (their stream is their own).
    assert.equal(on.windows, off.windows);
    assert.deepEqual(on.score, off.score);
    for (const caseId of CASE_SEQUENCE) assert.equal(on.caseResults[caseId].burstScore, off.caseResults[caseId].burstScore, caseId);
    // The next case opens on the carry (open.side) and the chain recheck reads it as the server would.
    const report = recheckChain(rowsOf(on));
    assert.deepEqual(report.breaks, [], JSON.stringify(report.breaks.slice(0, 3)));
    for (const carry of on.side.carries) {
      const next = CASE_SEQUENCE[CASE_SEQUENCE.indexOf(carry.after) + 1];
      assert.deepEqual(on.caseDynamics[next].open.side, carry, next);
    }
    assert.match(formatSideLine([on.side]), /11 stories in 1 seasons/);
  });
}
