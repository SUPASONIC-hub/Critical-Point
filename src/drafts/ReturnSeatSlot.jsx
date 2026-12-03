import { lazy, Suspense } from "react";

/**
 * 16-d display draft: ReturnSeatDraft.jsx as a chunk of its own, drawn only
 * where a caller's `RETURN_SEAT_DRAFT` branch is live (dev only). The lazy
 * import sits behind the build's own constant, so a release build has no
 * chunk to fetch and nothing of the draft.
 */
const DEBUG = typeof __CP_DEBUG_BUILD__ !== "undefined" && __CP_DEBUG_BUILD__;
const ReturnSeatDraft = DEBUG ? lazy(() => import("./ReturnSeatDraft.jsx").then((module) => ({ default: module.ReturnSeatDraft }))) : null;

export function ReturnSeatSlot() {
  if (!ReturnSeatDraft) return null;
  return (
    <Suspense fallback={null}>
      <ReturnSeatDraft />
    </Suspense>
  );
}
