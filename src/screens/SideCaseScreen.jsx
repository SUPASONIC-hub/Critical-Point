import { useEffect, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";
import { resourceMeta } from "../appCopy.js";
import { SIDE_CASES, readSideRecord } from "../sideCases.js";
import { sideStartResources } from "../sideStart.js";
import { loadGameRuntime } from "./IntroScreen.jsx";
import sideCaseCopy from "../copy/sideCase.js";
import { fill } from "../locale.js";
import { noteLastPlay } from "../returnVisit.js";
import { formatMoney } from "../gameConstants.js";

/**
 * A story between the season's cases (사건 17-1; E-11 side cases, 「번외
 * 사건」 until 2026-12-01), played on the season's table and kept apart from
 * the season's save (E11-번외사건-설계안).
 *
 * Opened from the report of the case it follows (components/StoryLinkPanel.jsx)
 * through the start screen (IntroScreen), which it takes the place of. Its
 * ending sews it to the next case (`sideCase.links.<id>.after`) and leads on
 * to it (`onContinue`, IntroScreen's startCase); leaving mid-way puts the start
 * screen back, and the season save was never written in between (only a close
 * writes it, and only its vault: see below). The side run is
 * state/sideRun.js, handed over by the runtime's chunk (`sideCaseKit`), and the
 * table is the play screen's own `GauntletStage`: this chunk is the screen
 * around them and nothing else.
 *
 * What the screen does not have, on purpose: no decision reveal, no report, no
 * score, no ranking row, no telemetry (plan Q3 (1)). The ending says so in one
 * small line, so a score on the table is not read as one that ranks.
 *
 * The money is the season's (12-03, gauntlet/sideCarry.js): the table opens on
 * the season's KD은행 계좌 (`bank.run.vault`, the season's run handed down by
 * the runtime), and the close hands what it won or lost back to it once
 * (sideRun.js `carryToSeason`) before the completion mark is written; the
 * ending says how much. A story closed before plays on the same vault and
 * hands nothing back; one left mid-way hands nothing back either.
 */
// The words are src/copy/sideCase.js, read at render (a page in another
// language lays its words over the table in place).

function useSideCase(caseId, closingResources, bank) {
  const [loaded, setLoaded] = useState(null);
  // The closing row is read once, as the story opens: a run under way keeps its own.
  const closingRef = useRef(closingResources);
  // So is the season's vault (12-03): the KD은행 계좌 the story opens on.
  const vaultRef = useRef(bank?.run?.vault ?? 0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const entry = SIDE_CASES.find((item) => item.id === caseId);
    let live = true;
    if (!entry) return undefined;
    const table = loadGameRuntime().then(({ sideCaseKit }) => sideCaseKit.loadStage().then(({ Stage, Plate }) => ({ kit: sideCaseKit, Stage, Plate })));
    Promise.all([table, entry.load()])
      .then(([{ kit, Stage, Plate }, pack]) => {
        if (!live) return;
        const prepared = kit.prepareSidePack(pack);
        // The run: the one the record kept, or a new one at the first scene,
        // on the resources the case before it closed on (10-a, sideStart.js).
        const mark = readSideRecord()[prepared.id];
        const opened = kit.resumeSideRun(prepared, mark?.inProgress) ?? kit.createSideRun(prepared, { resources: sideStartResources(prepared, closingRef.current), vault: vaultRef.current });
        // A story closed before is played again on the season's vault, and its close moves nothing (12-03).
        setLoaded({ kit, Stage, Plate, pack: prepared, entry, opened, replay: Boolean(mark?.closedAt) });
      })
      .catch((error) => {
        console.warn(error);
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [caseId]);
  return { loaded, failed };
}

export function SideCaseScreen({ caseId, Music, onClose, onContinue = null, nextCase = null, closingResources = null, bank = null }) {
  const { loaded, failed } = useSideCase(caseId, closingResources, bank);
  // The run as each step left it; null until the case has loaded.
  const [taken, setTaken] = useState(null);
  // What the close moved into the season's vault (12-03), or null.
  const [banked, setBanked] = useState(null);
  const titleRef = useRef(null);
  const stateRef = useRef(null);
  const kit = loaded?.kit;
  const state = taken ?? loaded?.opened ?? null;

  // The season case's reading tally is put back as it was when this screen closes.
  useEffect(() => kit?.keepReadingTally(), [kit]);

  // The season save is not written while a story plays, so the story keeps the
  // last play itself (returnVisit.js `LAST_PLAY_KEY`, #725 리뷰 1): as it opens,
  // at each step (`step` below) and when the page is hidden or goes away.
  useEffect(() => {
    noteLastPlay();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") noteLastPlay();
    };
    const onPageHide = () => noteLastPlay();
    document.addEventListener("visibilitychange", onVisibility);
    globalThis.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      globalThis.removeEventListener("pagehide", onPageHide);
    };
  }, []);

  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, left: 0 });
  }, [state?.nodeId, state?.outcomeChoiceId]);

  if (failed) {
    return (
      <main className="shell game-shell" data-testid="side-case-screen">
        <section className="resume-panel" role="alert">
          <div>
            <span>{sideCaseCopy.name}</span>
            <strong>{sideCaseCopy.failed.title}</strong>
            <small>{sideCaseCopy.failed.text}</small>
          </div>
          <button type="button" onClick={onClose}>{sideCaseCopy.leave}</button>
        </section>
      </main>
    );
  }
  if (!loaded || !state) {
    return (
      <main className="shell game-shell" data-testid="side-case-screen" aria-busy="true">
        <p className="save-status" role="status">{sideCaseCopy.loading}</p>
      </main>
    );
  }

  const { Stage, Plate, pack, entry } = loaded;
  const node = pack.nodes[state.nodeId];
  const sceneIds = Object.keys(pack.nodes);
  const musicKey = `intro:${pack.id}:side:${node.speaker}:${sceneIds.indexOf(state.nodeId)}`;

  if (state.outcomeChoiceId) {
    const ending = pack.outcomes[state.outcomeChoiceId];
    const link = sideCaseCopy.links?.[pack.id];
    // 10-a (A11): the last scene's room, in the light of the card that closed the story.
    const closingCard = node?.choices?.find((card) => card.id === state.outcomeChoiceId);
    return (
      <main className="shell game-shell" data-testid="side-case-screen" data-side-ending={state.outcomeChoiceId}>
        <Music modeKey={`intro:${pack.id}:side-ending`} />
        <header className="game-header">
          <div>
            <span className="case-chip">{fill(sideCaseCopy.endingChip, { label: entry.label })}</span>
            <h1 ref={titleRef} tabIndex={-1}>{ending.title}</h1>
          </div>
        </header>
        {Plate && node && (
          <div data-testid="side-case-ending-plate">
            <Plate node={node} nodeId={state.nodeId} effect={closingCard?.effect ?? {}} />
          </div>
        )}
        <section className="resume-panel" data-testid="side-case-ending">
          <div>
            <span>{entry.label} · {entry.title}</span>
            <strong>{ending.title}</strong>
            <small>{ending.text}</small>
            {link?.after && <small data-testid="side-case-link-after">{link.after}</small>}
            {banked && <small data-testid="side-case-banked">{fill(sideCaseCopy.banked, { amount: `${banked.amount < 0 ? "−" : "+"}${formatMoney(Math.abs(banked.amount))}` })}</small>}
            <small data-testid="side-case-out-of-ranking">{sideCaseCopy.outOfRanking}</small>
          </div>
          {nextCase && onContinue && (
            <button type="button" data-testid="side-case-continue" onClick={onContinue}>
              <ChevronRight size={18} />
              {fill(sideCaseCopy.next, { label: nextCase.label, title: nextCase.title })}
            </button>
          )}
          <button type="button" className={nextCase && onContinue ? "ghost" : undefined} data-testid="side-case-close" onClick={onClose}>
            {!(nextCase && onContinue) && <ChevronRight size={18} />}
            {sideCaseCopy.leave}
          </button>
        </section>
      </main>
    );
  }

  // Each step is written as it is taken, from the run as it last stood: a
  // touch and the verdict after it arrive before the screen has drawn again.
  function step(next) {
    noteLastPlay();
    stateRef.current = next;
    setTaken(next);
  }

  function resolve({ card, window: closedWindow, forced = false }) {
    const current = stateRef.current ?? state;
    if (!card || !current) return;
    const next = kit.advanceSideRun(pack, current, { choice: card, window: closedWindow, forced });
    if (next === current) return;
    if (next.outcomeChoiceId) {
      // The money first, then the mark: a close cut off between the two is played to its end again, and the season run takes the carry once.
      if (!loaded.replay) setBanked(kit.carryToSeason(bank, next, entry.unlockAfter));
      kit.closeSideCase(next);
    } else kit.saveSideProgress(next);
    step(next);
  }

  function touch(openSeed, cardId = null) {
    const current = stateRef.current ?? state;
    if (!current || current.outcomeChoiceId) return;
    const next = kit.touchSideRun(current, openSeed, cardId);
    kit.saveSideProgress(next);
    step(next);
  }

  const seed = kit.sideWindowSeed(state);
  return (
    <main className="shell game-shell gauntlet-shell" data-testid="side-case-screen" data-side-node={state.nodeId}>
      <Music modeKey={musicKey} />
      <header className="game-header">
        <div>
          <span className="case-chip">{entry.label} · {node.phase}</span>
          <h1 ref={titleRef} tabIndex={-1}>{node.title}</h1>
        </div>
        <div className="top-actions compact-actions">
          {/* The run is kept at every decision; leaving keeps it where it is. */}
          <button type="button" className="ghost side-case-leave" data-testid="side-case-leave" onClick={onClose} title={sideCaseCopy.exitTitle}>
            {sideCaseCopy.exit}
          </button>
        </div>
        <div className="status-bar" role="group" aria-label={sideCaseCopy.statusLabel}>
          <span>
            <b>{entry.label}</b>
            <i aria-hidden="true"> · </i>
            {entry.title}
          </span>
        </div>
      </header>
      <Stage
        key={seed}
        seed={seed}
        run={state.run}
        auditCount={0}
        links={null}
        cards={node.choices}
        reframeChoice={null}
        resources={state.resources}
        resourceMeta={resourceMeta}
        clueCount={0}
        casesOpened={0}
        isAdvancing={false}
        revealOpen={false}
        onResolve={resolve}
        onTouch={touch}
        onPickRelic={null}
        staleSave={false}
        onReload={() => window.location.reload()}
        scene={{
          node,
          nodeId: state.nodeId,
          speakerPortrait: kit.getSpeakerPortrait(node.speaker),
          speakerRole: kit.getSpeakerRole(node),
          question: node.question,
          challenge: null,
          bridge: null,
          caseCast: null,
          reaction: null,
          opening: null,
          echo: null,
        }}
      />
    </main>
  );
}
