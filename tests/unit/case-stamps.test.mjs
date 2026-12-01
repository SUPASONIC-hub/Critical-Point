import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import { createStorage } from "./helpers/browser.mjs";

globalThis.localStorage = createStorage();

const { CASE_STAMPS_KEY, DEVICE_RECORD_WRITTEN_EVENT } = await import("../../src/appConfig.js");
const stamps = await import("../../src/caseStamps.js");
const { RESET_STORAGE_KEYS } = await import("../../src/state/runStorageReset.js");
const { applyDeviceRecords, DEVICE_RECORD_KEYS } = await import("../../src/state/cloudDeviceRecords.js");

// 10-e 사건 도장: three stamps a case can leave on the device, never scored.
const table = (gauge, { busted = false, multiplier = 4, harm = 0 } = {}) => ({
  threshold: { busted, gauge, potMultiplier: multiplier },
  resourcesBefore: { humanCost: 10 },
  resourcesAfter: { humanCost: 10 + harm },
});

beforeEach(() => globalThis.localStorage.clear());

test("a case's log earns the stamps it shows: no harm, no BUST, a cash at ×32", () => {
  assert.deepEqual(stamps.earnedStamps([table(40), table(80, { multiplier: 32 })]), ["people", "clean", "bold"]);
  assert.deepEqual(stamps.earnedStamps([table(40, { harm: 3 }), table(70, { busted: true, multiplier: 64 })]), []);
  // A harm that went down is not harm added; a scene entry without a table counts for harm only.
  assert.deepEqual(stamps.earnedStamps([{ resourcesBefore: { humanCost: 5 }, resourcesAfter: { humanCost: 2 } }, table(50)]), ["people", "clean"]);
  assert.deepEqual(stamps.earnedStamps([{ resourcesBefore: {}, resourcesAfter: { humanCost: 4 } }, table(50, { multiplier: 32 })]), ["clean", "bold"]);
  // No table, story mode, or no log: none.
  assert.deepEqual(stamps.earnedStamps([{ resourcesBefore: {}, resourcesAfter: {} }]), []);
  assert.deepEqual(stamps.earnedStamps([table(40)], { assistStory: true }), []);
  assert.deepEqual(stamps.earnedStamps(null), []);
});

test("stamps add up on the device and only the new ones are returned", () => {
  const seen = [];
  const listen = (event) => seen.push(event.detail.key);
  globalThis.addEventListener?.(DEVICE_RECORD_WRITTEN_EVENT, listen);
  assert.deepEqual(stamps.awardCaseStamps("case01", [table(40)]), ["people", "clean"]);
  assert.deepEqual(stamps.awardCaseStamps("case01", [table(40, { busted: true, harm: 2 }), table(90, { multiplier: 32 })]), ["bold"]);
  assert.deepEqual(stamps.awardCaseStamps("case01", [table(40)]), [], "a stamp once earned stays, nothing new");
  assert.deepEqual(stamps.readCaseStamps(), { case01: ["people", "clean", "bold"] });
  assert.deepEqual(JSON.parse(globalThis.localStorage.getItem(CASE_STAMPS_KEY)), { v: 1, cases: { case01: "pcx" } });
  assert.deepEqual(stamps.awardCaseStamps("../bad", [table(40)]), []);
  assert.deepEqual(stamps.awardCaseStamps(undefined, [table(40)]), []);
  if (globalThis.addEventListener) assert.ok(seen.includes(CASE_STAMPS_KEY));
  globalThis.removeEventListener?.(DEVICE_RECORD_WRITTEN_EVENT, listen);
});

test("a refused write keeps nothing, and a damaged record reads as none", () => {
  const setItem = globalThis.localStorage.setItem;
  globalThis.localStorage.setItem = () => {
    throw new Error("full");
  };
  try {
    assert.deepEqual(stamps.awardCaseStamps("case02", [table(40)]), []);
  } finally {
    globalThis.localStorage.setItem = setItem;
  }
  globalThis.localStorage.setItem(CASE_STAMPS_KEY, "{not json");
  assert.deepEqual(stamps.readCaseStamps(), {});
  assert.deepEqual(stamps.normalizeCaseStamps({ cases: { case01: "pz", "BAD ID": "p", case03: 7, case04: "" } }), { case01: ["people"] });
  assert.deepEqual(stamps.normalizeCaseStamps([]), {});
  assert.deepEqual(stamps.stampsOf("xcp"), ["people", "clean", "bold"]);
  assert.equal(stamps.serializeCaseStamps({}), null);
});

test("초기화 clears the stamps; the online save carries them and a restore keeps a stamp either device earned", () => {
  assert.ok(RESET_STORAGE_KEYS.includes(CASE_STAMPS_KEY));
  assert.equal(DEVICE_RECORD_KEYS.caseStamps, CASE_STAMPS_KEY);
  assert.deepEqual(stamps.mergeCaseStamps({ v: 1, cases: { case01: "p" } }, { v: 1, cases: { case01: "x", case02: "c" } }), { v: 1, cases: { case01: "px", case02: "c" } });
  assert.equal(stamps.mergeCaseStamps(null, {}), null);
  globalThis.localStorage.setItem(CASE_STAMPS_KEY, JSON.stringify({ v: 1, cases: { case01: "p" } }));
  assert.deepEqual(applyDeviceRecords({ caseStamps: { v: 1, cases: { case01: "c" } } }), ["caseStamps"]);
  assert.deepEqual(stamps.readCaseStamps(), { case01: ["people", "clean"] });
  globalThis.localStorage.clear();
  assert.deepEqual(applyDeviceRecords({ caseStamps: { v: 1, cases: {} } }), [], "nothing on either side writes nothing");
});
