import { useMemo, useState } from "react";
import { getCaseRule, getWeekRule, playsWallWeek } from "./weeklyRules.js";
import { caseRuleFor, isTwistMoved } from "./caseRules.js";
import { readSignWay } from "./actTwists.js";
import { asksOpening, asksToSign, getNameWall } from "./gauntletEngine.js";
import { runPlaysThirtySix } from "./nextTableRules.js";
import { SignAskThirtySix } from "./SignAskThirtySix.jsx";
import { mustSign } from "./signMust.js";
import { OPEN_BIG_CHIPS, OPEN_BIG_WALL, OPEN_WAYS, runPlaysThirtyThree, runPlaysTwentySix, runPlaysTwentyOne, SIGN_ENDING_WEIGHT, SIGN_NAME_ENDING, SIGN_TERMS_ENDING } from "./nextTableRules.js";
import { fill } from "../locale.js";
import { readSignCount, signCountBlanks } from "./signCount.js";
import { getAccessibility } from "../state/accessibilitySettings.js";
import edgeCopy from "../copy/edge.js";

/**
 * 이번 주의 규칙 on a case's opening page: a panel of its own under the page's
 * grid (결정 28 (1)), and the list the briefing's reading clock counts it in.
 *
 * A file of its own (WEEK_RULE_PANEL in vite.config.js), for the same reason
 * as the table's sound: left in SceneBriefing it is written into the
 * PlayScreen chunk, which had no room for it (scripts/check-bundle-size.mjs).
 * The table's chunk imports it statically, so it is fetched with the table
 * and the page draws it no later. Which page carries it is tableStaging's
 * `getBriefingWeekRuleId`; this reads the rule of the id that answered, and
 * nothing for an id the catalogue does not have.
 *
 * A case's own rule (「이번 사건만」, caseRules.js, N26) is the same panel
 * under its own kicker, on the page tableStaging's `getBriefingCaseRuleCase`
 * names. A season with a week's rule has no case rule, so the two never
 * share a page.
 */

const NO_PANEL = Object.freeze([Object.freeze([]), null]);

/**
 * The rule as a list of one for the reading clock, and the panel that prints
 * it (null without a rule), both kept while the id is the same.
 *
 * `page` is what a NEW GAME+ season's case opens on (useRunReadout,
 * secondSeason.js), or null: `echo`, the line under a `NEW GAME+` kicker --
 * the season's on 프롤로그 01, the last ruling's on four cases -- and
 * `recall`, a grey line on how the last season closed this case. Both are
 * above the week's panel and on the same clock. They are here rather than in
 * SceneBriefing for the same reason the week's rule is: the PlayScreen chunk
 * had 4 bytes left (scripts/check-bundle-size.mjs).
 */
export function useWeekRulePanel(id, page = null, caseId = null, run = null) {
  const echo = page?.echo ?? null;
  const recall = page?.recall ?? null;
  return useMemo(() => {
    // 17-a: a season without the second edition's stamp reads NEAR WALL and CRISIS WEEK with the numbers it plays.
    const week = getWeekRule(id, { first: !playsWallWeek(run) });
    // G36: a NEW GAME+ season's twist may stand in another act (`run`'s twistSeed), and the kicker says so.
    // 11-f (RULES_MARK 21): a season begun at 21 or later reads the hearing's stake clock in its line; 13-e (28) the climbing chips.
    const rule = week ?? (caseId ? getCaseRule(caseId, caseRuleFor(caseId, run), { hearingCut: runPlaysTwentyOne(run), climb: runPlaysTwentySix(run) }) : null);
    const moved = !week && caseId && isTwistMoved(caseId, run);
    if (!rule && !echo && !recall) return NO_PANEL;
    // The clock reads the rule's line in the story too (E-9 (b)), as the panel prints it.
    const read = rule?.world ? { ...rule, text: `${rule.world} ${rule.text}` } : rule;
    return [
      [...[echo, recall].filter(Boolean).map((text) => ({ text })), ...(rule ? [read] : [])],
      <>
        {recall && (
          // The case file's grey lead (play.css), so it needs no CSS of its own.
          <p className="gx-brief-lead" data-testid="season-recall" style={{ margin: 0 }}>
            {recall}
          </p>
        )}
        {echo && <SeasonEchoPanel key="season-echo" echo={echo} />}
        {rule && <WeekRulePanel key="week-rule" rules={[rule]} kicker={week ? edgeCopy.weekRule : moved ? edgeCopy.movedTwist : edgeCopy.caseRule} />}
      </>,
    ];
  }, [id, echo, recall, caseId, run]);
}

/**
 * E-1 (state/seenScenes.js): on a NEW GAME+ season, `page.read` is true for a
 * scene a season before read and false for one none did. A read scene opens
 * with its story and file folded -- the speaker and the question stay --
 * unless the player turned 읽은 장면 접기 off (accessibilitySettings.js); the
 * briefing's clock counts what is shown, and unfolding starts it again on
 * the whole page. Returns the scene as told, the button that unfolds it (or
 * null) and the kicker's NEW mark (or null). Here rather than in
 * SceneBriefing, which is the PlayScreen chunk's, as the lines above are.
 */
export function useSceneFold(node, page = null) {
  const [folded, setFolded] = useState(() => page?.read === true && getAccessibility().foldReadScenes);
  const told = useMemo(() => (folded ? { ...node, lead: null, text: "", memo: [] } : node), [folded, node]);
  return [
    told,
    folded ? (
      <button type="button" className="ghost" data-testid="scene-unfold" onClick={() => setFolded(false)}>
        {edgeCopy.unfold}
      </button>
    ) : null,
    page?.read === false ? <b data-testid="scene-new"> · NEW</b> : null,
  ];
}

/**
 * B-14(1) 「지난 시즌의 당신」 (state/pastPicks.js): `picked` is the id of the
 * card the season before picked in this scene (the page's `picked`), `id` a
 * card's. The tag sits on the card's top edge opposite its type, in the wild
 * card's name's place (play.css), so it costs a card no height; on a phone
 * the `i` is clipped to 「지난 시즌」 and a screen reader reads the whole
 * 「지난 시즌의 당신이 고른 카드」, which starts with what is shown (WCAG 2.5.3).
 * Its last words are an `i` of no size rather than .sr-only, which is a box of
 * its own and was read with a space before it (「당신 이 고른」).
 * The wild card has its name there: in the briefing (`wild` 1) it gets only
 * the words for a screen reader, and in the hand (`wild` 2) this is its burn
 * line, 「지난 시즌에도 다시 짰다」 in place of 「이 판을 다시 연다」. A mark
 * only: nothing the commit, the clock or the ranking reads. Here rather than
 * in the briefing and the hand for the reason the lines above are.
 */
export function pastPick(picked, id, wild = 0) {
  const hit = !!picked && picked === id;
  if (wild === 2) return hit ? edgeCopy.pastPick.wildPicked : edgeCopy.pastPick.wild;
  if (!hit) return null;
  return wild ? (
    <span className="sr-only" data-testid="past-pick-wild">{edgeCopy.pastPick.wildSr}</span>
  ) : (
    <span className="gx-card-type gx-card-name" data-testid="past-pick">
      <span className="sr-only"> </span>{edgeCopy.pastPick.shown}<i>{edgeCopy.pastPick.clipped}</i><i style={{ fontSize: 0 }}>{edgeCopy.pastPick.heard}</i>
    </span>
  );
}

/**
 * G5 8막 실명 서명 (actTwists.js): the two ways to sign the case, under its
 * rule's panel, while the case still asks (gauntletEngine.js `asksToSign`: no
 * board of it played yet). Not choosing is 조건을 단다, pressed from the start.
 * In the reading-clock question's form (ReadingClockAsk.jsx), so it needs no CSS of its own.
 */
// The touch target's floor (44px, WCAG 2.5.5), on every height: the comic card's own was 40 to 41px here (E1g).
const SIGN_BUTTON = { minHeight: 44 };

function SignAskPanel({ run, onSign, season = null, nudge = 0 }) {
  if (onSign && asksOpening(run)) return <OpeningAsk run={run} onSign={onSign} />;
  if (!onSign || !asksToSign(run)) return null;
  // Q-가 + 18-b (RULES_MARK 36): a season of 36 signs by choice, on a panel of its own (SignAskThirtySix.jsx).
  if (runPlaysThirtySix(run)) return <SignAskThirtySix run={run} onSign={onSign} season={season} nudge={nudge} />;
  const signed = readSignWay(run.open.signed);
  return (
    <div className="gx-panel gx-panel-breach gx-carry" data-testid="sign-ask" role="group" aria-labelledby="gx-sign-ask" aria-describedby="gx-sign-name-wall" style={{ gridArea: "auto" }}>
      <p className="gx-breach-kicker">{edgeCopy.sign.kicker}</p>
      <p id="gx-sign-ask">{edgeCopy.sign.question}</p>
      {/* G16 (RULES_MARK 7): the wall 「이름만」 moves in this case, drawn for it, before the choice; the group and
          「이름만」 are described by it, so a player who only tabs to the buttons hears it too.
          18-a: a week's season is asked for the signature's weight alone -- its board stays the week's, and the line says so. */}
      {run.weekRule ? <p id="gx-sign-name-wall" data-testid="sign-week-board">{edgeCopy.signWeek}</p> : (
      <p id="gx-sign-name-wall" data-testid="sign-name-wall">{fill(edgeCopy.sign.nameWall, { wall: getNameWall(run) })}</p>
      )}
      {/* 15-b (RULES_MARK 33): what the season's signatures, counted, lay on the last answer. */}
      {runPlaysThirtyThree(run) && <p data-testid="sign-ending">{fill(edgeCopy.sign.ending, { name: SIGN_NAME_ENDING, terms: SIGN_TERMS_ENDING, k: SIGN_ENDING_WEIGHT })}</p>}
      <div className="gx-comic-cards">
        {["name", "terms"].map((way) => (
          <button key={way} type="button" className="gx-comic-card" data-testid={`sign-${way}`} aria-pressed={signed === way}
            aria-describedby={way === "name" ? "gx-sign-name-wall" : undefined} onClick={() => onSign(way)} style={SIGN_BUTTON}>
            {signed === way && <span aria-hidden="true">✓ </span>}
            {edgeCopy.sign[way]}
          </button>
        ))}
      </div>
      {/* 17-b (12-04): a season of 33 reads its count so far, this case as it is signed now included, under the buttons it reflects
          (above them it pushed them off a phone on its side: 740x360 ja, 362 > 360); said again (aria-live) when the choice moves it. */}
      {runPlaysThirtyThree(run) && <p data-testid="sign-tally" aria-live="polite">{fill(edgeCopy.sign.tally, signCountBlanks(readSignCount(season?.caseResults, run)))}</p>}
    </div>
  );
}

// Q-가, with the panel for the stage (its import budget): whether the case must be signed before its first table (signMust.js),
// and what the briefing's open button says in place of its seconds while it must, or null. Both call `mustSign` when asked, never
// hold it: in the production bundle signMust.js is another chunk's, not yet evaluated when this line runs, and `must: mustSign` held
// undefined there (the runtime smoke: 「must is not a function」; the dev server evaluates in import order and showed nothing).
export const SignAsk = Object.assign(SignAskPanel, { must: (run) => mustSign(run), note: (run) => (mustSign(run) ? edgeCopy.sign.must : null) });

/** G23 여는 판돈 (RULES_MARK 8): the signature's frame, asking how to open a case. Not choosing is 보통. */
function OpeningAsk({ run, onSign }) {
  const chosen = run.open.opening === "big" ? "big" : "normal";
  return (
    <div className="gx-panel gx-panel-breach gx-carry" data-testid="opening-ask" role="group" aria-labelledby="gx-opening-ask" aria-describedby="gx-opening-big" style={{ gridArea: "auto" }}>
      <p className="gx-breach-kicker">{edgeCopy.opening.kicker}</p>
      <p id="gx-opening-ask">{edgeCopy.opening.question}</p>
      <p id="gx-opening-big">{fill(edgeCopy.opening.bigNote, { chips: OPEN_BIG_CHIPS, wall: OPEN_BIG_WALL })}</p>
      <div className="gx-comic-cards">
        {OPEN_WAYS.map((way) => (
          <button key={way} type="button" className="gx-comic-card" data-testid={`opening-${way}`} aria-pressed={chosen === way}
            aria-describedby={way === "big" ? "gx-opening-big" : undefined} onClick={() => onSign(way)} style={SIGN_BUTTON}>
            {chosen === way && <span aria-hidden="true">✓ </span>}
            {edgeCopy.opening[way]}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * The NEW GAME+ line, in the introduction's form (SceneBriefing's unlock panel), so it needs no CSS of its own.
 * Drawn after the page's grid, it is raised to just under the title strip (`order: -1`, as .gx-comic-top is in
 * briefing.css): under the case file, a phone had to scroll to it (운영화면 문제 5-2).
 */
function SeasonEchoPanel({ echo }) {
  return (
    <div className="gx-panel gx-panel-breach gx-carry" data-testid="season-echo" style={{ gridArea: "auto", order: -1 }}>
      <p className="gx-breach-kicker" lang="en">NEW GAME+</p>
      <ul>
        <li className="gx-mutation">
          <strong style={{ gridColumn: "1 / -1" }}>{echo}</strong>
        </li>
      </ul>
    </div>
  );
}

/**
 * The rows are SceneBriefing's RuleRows for a rule with no axis and no tool
 * that softens it, which a week's rule never has. `gridArea` undoes the
 * breach panel's named area, which the page has not.
 */
function WeekRulePanel({ rules, kicker }) {
  return (
    <div className="gx-panel gx-panel-breach gx-carry" data-testid="week-rule-panel" style={{ gridArea: "auto" }}>
      <p className="gx-breach-kicker">{kicker}</p>
      <ul>
        {rules.map((rule) => (
          <li key={rule.id} className={`gx-mutation mut-${rule.id}`}>
            <b lang="en">{rule.label}</b>
            <strong>{rule.title}</strong>
            {rule.world && <small>{rule.world}</small>}
            <small>{rule.text}</small>
          </li>
        ))}
      </ul>
    </div>
  );
}
