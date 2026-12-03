import assert from "node:assert/strict";
import { test } from "node:test";
import { gzipSync } from "node:zlib";

/**
 * F3 X4 (2026-12-02): check:bundle's gzip measure (scripts/bundle-gzip.mjs).
 * Two builds that differ only in the hashes of the chunk names a chunk imports
 * measure the same; the raw length is never changed.
 */
const { withoutChunkHashes, FIXED_HASH } = await import("../../scripts/bundle-gzip.mjs");

const chunk = (a, b) => Buffer.from(`import{a as e}from"./case07-${a}.js";import("./locale-ja-side03-${b}.js");const 문="사건";export{e};`);

test("only the chunk names' hashes are fixed, and the raw length stays", () => {
  const source = chunk("BX1a_9zQ", "q-7LmN0p");
  const fixed = withoutChunkHashes(source);
  assert.equal(fixed.length, source.length);
  assert.equal(fixed.toString("utf8"), `import{a as e}from"./case07${FIXED_HASH}";import("./locale-ja-side03${FIXED_HASH}");const 문="사건";export{e};`);
});

test("another build's hashes measure the same gzip", () => {
  const one = withoutChunkHashes(chunk("BX1a_9zQ", "q-7LmN0p"));
  const two = withoutChunkHashes(chunk("Zz00Yy11", "aaaaBBBB"));
  assert.deepEqual(one, two);
  assert.equal(gzipSync(one).length, gzipSync(two).length);
});

test("a name without an 8-character hash is left alone", () => {
  const source = Buffer.from('import"./short-abc.js";import"./long-abcdefghij.js";');
  assert.deepEqual(withoutChunkHashes(source), source);
});
