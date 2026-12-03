import { useEffect, useState } from "react";
import { SIDE_CASES } from "../sideCases.js";
import { loadedChunk, quietImport } from "../state/chunkReload.js";
import { takeVisit } from "../state/sinceLastVisit.js";

/**
 * Where 16-d's season seat goes: one line in the 이어하기 card of a return
 * (IntroScreen.jsx). On a return after three days or more -- the visit
 * SinceLastSlot.jsx reads, taken once a page -- it fetches ReturnSeat.jsx as a
 * chunk of its own; any other visit fetches and draws nothing.
 */
let seat = null;

export function ReturnSeatSlot() {
  const [visit] = useState(() => takeVisit({ sides: SIDE_CASES.map((sideCase) => sideCase.id) }));
  const [loaded, setLoaded] = useState(seat);
  const due = Boolean(visit?.due);

  useEffect(() => {
    if (!due || loaded) return undefined;
    let cancelled = false;
    quietImport(() => import("./ReturnSeat.jsx").then(loadedChunk))
      .then((module) => {
        seat = module;
        if (!cancelled) setLoaded(module);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [due, loaded]);

  if (!due || !loaded) return null;
  return <loaded.ReturnSeat />;
}
