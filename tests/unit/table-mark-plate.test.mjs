import assert from "node:assert/strict";
import { test } from "node:test";

import { getTableMark, getTableReaction } from "../../src/gauntlet/tableAfterword.js";
import { BIG_CASH_MULTIPLIER } from "../../src/scenePlate.js";
import { placePlateSound } from "../../src/plateStory.js";
import briefingCopy from "../../src/copy/briefing.js";
import enBriefing from "../../src/locales/en/screens/briefing.js";
import jaBriefing from "../../src/locales/ja/screens/briefing.js";

/**
 * 10-d (A9·A11, 1안): what the last table leaves in the next scene's picture.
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

test("a BUST's sound starts at the papers it dropped, and every language has one", () => {
  const papers = [208, 96, 268, 126];
  const spot = placePlateSound({ kind: "tap", label: briefingCopy.afterBust, from: papers });
  assert.ok(spot, "the word fits beside the papers");
  assert.ok(Math.abs(spot.x - 238) < 80 && spot.y < 132, `${JSON.stringify(spot)} is near the papers`);
  for (const copy of [briefingCopy, enBriefing, jaBriefing]) assert.ok(copy.afterBust?.length > 0);
});
