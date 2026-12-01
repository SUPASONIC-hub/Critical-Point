import { useEffect, useState } from "react";
import { loadedChunk, quietImport } from "../state/chunkReload.js";

/**
 * Where the return block (재방문 Q2·Q4, ReturnHome.jsx) goes on the start
 * screen: fetched as a chunk of its own only on a return, so a first visit
 * downloads none of it. Until it arrives, and if it cannot, nothing is drawn:
 * the 이어하기 card above it works without it.
 */
let block = null;

export function ReturnHomeSlot({ view }) {
  const [loaded, setLoaded] = useState(block);
  useEffect(() => {
    if (loaded) return undefined;
    let cancelled = false;
    quietImport(() => import("./ReturnHome.jsx").then(loadedChunk))
      .then((module) => {
        block = module;
        if (!cancelled) setLoaded(module);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [loaded]);
  return loaded ? <loaded.ReturnHome view={view} /> : null;
}
