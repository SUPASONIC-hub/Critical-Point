import assert from "node:assert/strict";
import test from "node:test";

import { cutPercent, draftWords, HEARD_RATE, MIRROR_DRAFT, readMirror, readRecklessDoor, recklessDoorLine, RETURN_SEAT_DRAFT } from "../../src/drafts/g16cdDraft.js";

// 16-c·16-d display draft (12-03): off outside a debug build, and the numbers are the standing's own.
const standing = (busts, windows, gate = 0.4) => ({
  nearShare: 0.8,
  overreach: { busts, windows },
  reckless: { bustRate: windows ? busts / windows : 0, gate, level: !gate ? "clear" : busts / windows >= gate ? "over" : busts / windows >= gate * 0.8 - 1e-9 ? "near" : "clear" },
});

test("the drafts are off where there is no debug build", () => {
  assert.equal(MIRROR_DRAFT, 0);
  assert.equal(RETURN_SEAT_DRAFT, 0);
  assert.equal(HEARD_RATE, 5);
  assert.ok(draftWords().mirror.title);
});

test("the mirror reads tables, BUSTs, the cut rate and the third door", () => {
  assert.deepEqual(readMirror(standing(24, 71)), { tables: 71, busts: 24, rate: 33, gate: 40, near: 32, level: "near" });
  assert.equal(readMirror(standing(0, 0)), null);
  assert.equal(readMirror(standing(3, 10, null)), null);
  assert.equal(cutPercent(0.399999), 39);
});

test("the act card's third door reads from 0.8 of it, and says when it is reached", () => {
  assert.equal(readRecklessDoor(standing(31, 100)), null);
  assert.deepEqual(readRecklessDoor(standing(32, 100)), { rate: 32, gate: 40, reached: false });
  assert.deepEqual(readRecklessDoor(standing(40, 100)), { rate: 40, gate: 40, reached: true });
  assert.equal(readRecklessDoor(null), null);
});

test("the act card's line for the third door, alone or after the 10-a-case door", () => {
  assert.equal(recklessDoorLine(standing(10, 100)), null);
  assert.deepEqual(recklessDoorLine(standing(35, 100)), { bust: "BUST 문 35% / 40% · 피해와 상관없이 40%에 닿으면 붕괴", bustSpoken: "BUST 문: 이번 시즌 내 BUST 35%, 피해와 상관없이 무너지는 선 40% · 피해와 상관없이 40%에 닿으면 붕괴" });
  assert.match(recklessDoorLine(standing(45, 100)).bust, /닿음/);
  assert.deepEqual(recklessDoorLine(standing(35, 100), true), { also: " · BUST만 40%여도 붕괴" });
});
