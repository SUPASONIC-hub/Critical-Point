import { GameHeader } from "../components/GameHeader.jsx";
import { CASE_SEQUENCE, seasonCasesBase } from "../gameData.js";
import { GauntletStage } from "../gauntlet/GauntletStage.jsx";
import { ScenePlate } from "../components/ScenePlate.jsx";
import { getOutcomeTone } from "../plateStory.js";
export { GauntletStage }; // E-11: the side screen's table, from this chunk (SideCaseScreen.jsx)

/**
 * 10-a (12-01, A11): a story between cases' ending, drawn as a case's result
 * is -- its last scene's room in the light of the card that closed it
 * (`getOutcomeTone` of that card's effect). From this chunk, as the table is:
 * the drawing's modules are here already.
 */
export function SideEndingPlate({ node, nodeId, effect }) {
  return <ScenePlate node={node} nodeId={nodeId} variant="result" outcome={getOutcomeTone(effect)} />;
}

/**
 * The gauntlet table and nothing in front of it.
 *
 * The header says which case and how far; the stage owns everything else. The
 * scene's prose is one question and a folded briefing -- the choice is the
 * scene now, and it sits above the fold on a phone.
 */
export function PlayScreen({ view, renderers, sceneTitleRef: titleRef, actions }) {
  // The view is what the screen shows; `renderers` and `actions` are what it
  // calls. Every one of those used to arrive twice -- once in the view, where
  // the runtime filled it with a function that did nothing, and once here --
  // and the screen picked between them with `??` on thirteen names.
  const {
    common: { AdaptiveMusic, musicModeKey, screenReaderStatus, currentCase },
    scene: { node, speakerProfile, speakerPortrait, narrativeSpine, resolvedNodeId, sceneChallenge },
    gauntlet: { gauntletRun, gauntletSeed, isAdvancing, fixedChoices, clueCount, casesOpened, reframeChoice, decisionRevealOpen, staleSave, tableRisk },
    status: { resources, resourceMeta, progress, routePath },
    debug: { debugToolsEnabled, fallbackCaseId, silentFailureCount },
  } = view;
  const { renderDecisionReveal, renderRecoveryNotice, renderErrorLogPanel, renderSaveStatus } = renderers;
  const { saveCurrentGame, resolveGauntlet, markWindowTouched, reloadFromStorage, pickRelic, spendAtDraft = null, signCase = null, onSuspendable = null } = actions;
  const { reset, copyReplayLink, copyDiagnosticTrace } = actions;

  return (
    <main className="shell game-shell gauntlet-shell">
      <AdaptiveMusic modeKey={musicModeKey} />
      {renderDecisionReveal()}
      {renderRecoveryNotice()}
      {renderErrorLogPanel()}
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {screenReaderStatus}
      </p>
      <GameHeader
        node={node}
        sceneTitleRef={titleRef}
        onSave={() => saveCurrentGame()}
        // Leaving on purpose keeps a bet on the table exactly as it stands.
        onSaveAndExit={() => saveCurrentGame({ exit: true })}
        onReset={reset}
        /* The stamp is the case's own label, not its place in the list. The
           프롤로그 sits in front of 사건 01, so a position counter would read
           "사건 6" over 사건 01's own title. The position is still what the
           progress line measures. */
        caseLabel={seasonCasesBase.find((caseItem) => caseItem.id === currentCase)?.label ?? ""}
        caseNumber={Math.max(1, CASE_SEQUENCE.indexOf(currentCase) + 1)}
        caseTotal={CASE_SEQUENCE.length}
        progress={progress}
      />
      {renderSaveStatus()}
      <GauntletStage
        key={gauntletSeed}
        seed={gauntletSeed}
        run={gauntletRun}
        auditCount={tableRisk.audit}
        narrowCount={tableRisk.narrows ?? 0} scoutCount={tableRisk.scouts ?? 0}
        links={tableRisk.links}
        cards={fixedChoices}
        reframeChoice={reframeChoice}
        resources={resources}
        resourceMeta={resourceMeta}
        clueCount={clueCount}
        casesOpened={casesOpened}
        isAdvancing={isAdvancing}
        revealOpen={decisionRevealOpen}
        onResolve={resolveGauntlet}
        onTouch={markWindowTouched} onPickRelic={pickRelic} onSpendAtDraft={spendAtDraft} onSign={signCase} onSuspendable={onSuspendable}
        staleSave={staleSave} onReload={reloadFromStorage}
        scene={{
          node, nodeId: resolvedNodeId,
          speakerPortrait,
          speakerRole: speakerProfile.role,
          question: narrativeSpine.question, challenge: sceneChallenge.title,
          bridge: narrativeSpine.bridge, caseCast: narrativeSpine.caseCast, reaction: narrativeSpine.reaction,
          opening: narrativeSpine.opening, echo: narrativeSpine.seasonOpening, upkeep: narrativeSpine.upkeep ?? null, recordAt: narrativeSpine.recordAt ?? null, sideEcho: narrativeSpine.sideEcho ?? null,
        }}
      />
      {__CP_DEBUG_BUILD__ && debugToolsEnabled && (
        <aside className="debug-overlay" data-testid="debug-overlay" aria-label="개발자 진행 추적">
          <div className="debug-overlay-heading">
            <span lang="en">DEBUG</span>
            <b>{fallbackCaseId} / {resolvedNodeId}</b>
          </div>
          <dl>
            <div><dt>path</dt><dd>{routePath}</dd></div>
            <div><dt>run</dt><dd>w{gauntletRun.windowIndex} pot {gauntletRun.runPot} vault {gauntletRun.vault}</dd></div>
            <div><dt>resources</dt><dd>{Object.entries(resources).map(([key, value]) => `${key}:${value}`).join(" ")}</dd></div>
            <div><dt>silent</dt><dd>{silentFailureCount}</dd></div>
          </dl>
          <button type="button" className="ghost" data-testid="copy-replay-link" onClick={copyReplayLink}>Copy replay link</button>
          <button type="button" className="ghost" onClick={copyDiagnosticTrace}>Copy trace</button>
        </aside>
      )}
    </main>
  );
}
