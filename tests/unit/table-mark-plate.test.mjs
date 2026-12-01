import assert from "node:assert/strict";
import { test } from "node:test";

import { getTableMark, getTableReaction } from "../../src/gauntlet/tableAfterword.js";
import { BIG_CASH_MULTIPLIER, getCarriedMark, getSlamCut, readPlateOption } from "../../src/scenePlate.js";
import { placePlateSound } from "../../src/plateStory.js";
import briefingCopy from "../../src/copy/briefing.js";
import enBriefing from "../../src/locales/en/screens/briefing.js";
import jaBriefing from "../../src/locales/ja/screens/briefing.js";

/**
 * 10-d (A9·A11): what the last table leaves in the next scene's picture, and
 * the three ways of showing it compared on the design branch (?plate=g10d0..3).
 * Display only: none of these is read by the settlement or the score.
 */

test("the last table's mark: a BUST, a cash at ×32 or more, or nothing", () => {
  assert.equal(getTableMark(null), null);
  assert.equal(getTableMark({ busted: true, potMultiplier: 1 }), "bust");
  assert.equal(getTableMark({ busted: false, potMultiplier: BIG_CASH_MULTIPLIER }), "big");
  assert.equal(getTableMark({ busted: false, potMultiplier: BIG_CASH_MULTIPLIER - 1 }), null);
  assert.equal(getTableMark({ busted: false }), null);
  assert.equal(getTableReaction([{ threshold: { busted: true } }], "scene").mark, "bust", "the reaction carries it to the briefing");
});

test("the option comes from ?plate=g10dN, 1 by default", () => {
  assert.equal(readPlateOption(""), 1);
  assert.equal(readPlateOption("?plate=g10d0"), 0);
  assert.equal(readPlateOption("?plate=g10d2&lang=en"), 2);
  assert.equal(readPlateOption("?plate=g10d3"), 3);
  assert.equal(readPlateOption("?plate=g10d9"), 1, "anything else is the default");
  assert.equal(readPlateOption(), 1, "no location reads as the default");
});

test("1 and 3 carry the mark into the next picture; 0 and 2 do not", () => {
  assert.equal(getCarriedMark(1, "bust"), "bust");
  assert.equal(getCarriedMark(3, "big"), "big");
  assert.equal(getCarriedMark(1), null);
  assert.equal(getCarriedMark(0, "bust"), null);
  assert.equal(getCarriedMark(2, "bust"), null);
});

test("2 cuts on every BUST and ×32 cash; 3 on a ×32 cash and a second BUST in a row; 0 and 1 never", () => {
  assert.equal(getSlamCut(2, { busted: true }), "bust");
  assert.equal(getSlamCut(2, { busted: false, multiplier: 32 }), "big");
  assert.equal(getSlamCut(2, { busted: false, multiplier: 16 }), null);
  assert.equal(getSlamCut(3, { busted: true, lastMark: null }), null);
  assert.equal(getSlamCut(3, { busted: true, lastMark: "bust" }), "bust");
  assert.equal(getSlamCut(3, { busted: false, multiplier: 44 }), "big");
  assert.equal(getSlamCut(3, { busted: false, multiplier: 8 }), null);
  assert.equal(getSlamCut(1, { busted: true, lastMark: "bust" }), null);
  assert.equal(getSlamCut(0), null);
});

test("a BUST's sound starts at the papers it dropped, and every language has one", () => {
  const papers = [208, 96, 268, 126];
  const spot = placePlateSound({ kind: "tap", label: briefingCopy.afterBust, from: papers });
  assert.ok(spot, "the word fits beside the papers");
  assert.ok(Math.abs(spot.x - 238) < 80 && spot.y < 132, `${JSON.stringify(spot)} is near the papers`);
  for (const copy of [briefingCopy, enBriefing, jaBriefing]) assert.ok(copy.afterBust?.length > 0);
});
