/**
 * F3 X4 (2026-12-02): what check:bundle gzips for a chunk's gzip budget.
 *
 * A chunk imports the others by name, `./case07-BX1a_9zQ.js`, and the 8
 * characters of hash change whenever any of those chunks changes. Their gzip
 * changes with them by a few bytes either way -- the 「hash noise」 every
 * budget's plus 4 was there for, and why a branch that never touched a chunk
 * still moved its gzip. Written as one fixed string, they no longer count;
 * the string is as long as a hash, so the raw size is unchanged.
 */
export const CHUNK_HASH = /-[A-Za-z0-9_-]{8}\.js/g;
export const FIXED_HASH = "-xxxxxxxx.js";

/** The file's bytes with every chunk name's hash written as `FIXED_HASH` (latin1 keeps every byte). */
export function withoutChunkHashes(buffer) {
  return Buffer.from(Buffer.from(buffer).toString("latin1").replace(CHUNK_HASH, FIXED_HASH), "latin1");
}
