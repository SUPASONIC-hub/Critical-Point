import { readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./helpers/network.js";
import { acceptConfirms, dismissConfirms } from "./helpers/dialogs.js";
import { CASE_SEQUENCE, CASE_START_NODES, nodes, seasonCasesBase } from "../src/gameData.js";
import { caseDisplayCode } from "../src/gameCases.js";
import { ENDING_GATES } from "../src/gameConstants.js";
import { SEASON_STANDING_NEAR } from "../src/seasonStanding.js";
import { nextCaseSignals } from "../src/caseCopy.js";
import { ACCESSIBILITY_SETTINGS_KEY, SIDE_CASES_KEY, COLD_OPENING_SEEN_KEY, NEW_GAME_PLUS_KEY, NEW_GAME_PLUS_MEMORY_KEY, PAST_PICKS_KEY, SEASON_RECORD_KEY, SEEN_SCENES_KEY } from "../src/appConfig.js";
import { encodeSeen } from "../src/state/seenScenes.js";
import { SIDE_CASES } from "../src/nodes/sidePacks.js";
import { encodePicks } from "../src/state/pastPicks.js";
import { createCaseSummary, getDiscoveryClue } from "../src/gameLogic.js";
import { RULES_MARK } from "../src/gauntlet/gauntletEngine.js";
import actCardCopy from "../src/copy/actCard.js";
import seasonEndCopy from "../src/copy/seasonEnd.js";
import enScreens from "../src/locales/en/screens/index.js";
import jaScreens from "../src/locales/ja/screens/index.js";
import { getLogicDirection, getLogicType } from "../src/gauntlet/logicStreak.js";
import { getDirectionName } from "../src/gauntlet/tableReadout.js";
import { easyCognitionLabels, easyResourceLabels } from "../src/playerLanguage.js";
import {
  chooseFirstAvailableChoice,
  clickThroughMotion,
  completeCurrentCase,
  openIntroDrawer,
  resumeSavedRun,
  startDebugNode as startDebugNodeFromHelper,
  startFirstRun,
  cashStakedCard,
  dismissProtocolBreach,
  TRANSITION_TIMEOUT_MS,
  waitForEntrance,
} from "./helpers/gameFlow.js";
import { measureTable } from "./helpers/layout.js";
import { savedRunAt, seedSave } from "./helpers/seededSave.js";
import { readJsonStorage, TEST_STORAGE_KEYS } from "./helpers/storage.js";
import { startDebugNode } from "./helpers/seasonFlow.js";

test("the last case before the finale can unlock and open it", async ({ page }) => {
  test.setTimeout(180_000);
  const dialogMessages = await acceptConfirms(page);
  await page.goto("/?debug=1");
  await startDebugNode(page, "case49", "c49_aftershock");
  await completeCurrentCase(page);
  await expect(page.locator(".result-page")).toBeVisible();
  const decisionNext = page.getByTestId("decision-next");
  if (await decisionNext.isVisible()) await decisionNext.click();
  await expect(page.locator(".decision-reveal-backdrop")).toBeHidden();
  const playDownloadPromise = page.waitForEvent("download");
  await page.getByTestId("export-play-log").click();
  const playDownload = await playDownloadPromise;
  const playPayload = JSON.parse(await readFile(await playDownload.path(), "utf8"));
  expect(playPayload.exportMode).toBe("summary");
  expect(playPayload.playerName).toBeUndefined();
  expect(playPayload.playtestFeedback).toBeUndefined();
  expect(playPayload.log).toBeUndefined();
  expect(playPayload.sessionId).toBeUndefined();
  expect(playPayload.pendingTelemetry).toBeUndefined();
  expect(playPayload.errorLog).toBeUndefined();
  expect(playPayload.saveSlots).toBeUndefined();
  const diagnosticDownloadPromise = page.waitForEvent("download");
  await page.getByTestId("export-diagnostic-log").click();
  expect(dialogMessages.at(-1)).toContain("피드백 원문");
  const diagnosticDownload = await diagnosticDownloadPromise;
  const diagnosticPayload = JSON.parse(await readFile(await diagnosticDownload.path(), "utf8"));
  expect(diagnosticPayload.exportMode).toBe("diagnostic");
  expect(diagnosticPayload.log).toBeDefined();
  expect(diagnosticPayload.sessionId).toBeDefined();
  expect(Array.isArray(diagnosticPayload.pendingTelemetry)).toBe(true);
  expect(Array.isArray(diagnosticPayload.errorLog)).toBe(true);
  expect(Array.isArray(diagnosticPayload.saveSlots)).toBe(true);
  await page.getByRole("button", { name: /마지막 사건 시작/ }).click();
  await expect(page.getByRole("heading", { name: /끝까지 남은 사람의 마지막 밤|모든 기록을 묶은 사람의 마지막 밤|곧장 올라간 사람의 마지막 밤|인사평가 보조지표/ })).toBeVisible();
});

// Closing the finale sends the season's row to the online ranking. The page
// that opens the finale is the last one before that, and it used to say
// nothing: the first the player heard was the status line after the send.
test("the page that opens the finale says the season record will be sent", async ({ page }) => {
  test.setTimeout(180_000);
  await page.addInitScript(() => {
    localStorage.setItem("critical-point-telemetry-url", "https://e2e.supabase.co");
    localStorage.setItem("critical-point-telemetry-key", "anon");
  });
  await page.goto("/?debug=1");
  await startDebugNode(page, "case49", "c49_aftershock");
  await completeCurrentCase(page);
  await expect(page.locator(".result-page")).toBeVisible();
  const decisionNext = page.getByTestId("decision-next");
  if (await decisionNext.isVisible()) await decisionNext.click();
  await expect(page.locator(".decision-reveal-backdrop")).toBeHidden();
  // The next-case panel is drawn with the report; the notice is inside it.
  await expect(page.locator(".next-case-panel")).toBeVisible();
  const notice = page.locator(".next-case-panel").getByTestId("season-record-notice");
  await expect(notice).toBeVisible();
  await expect(notice).toContainText("피날레를 마치면 이 회차의 시즌 기록이 이름 없이 온라인 랭킹으로 전송됩니다");
  await expect(page.getByRole("button", { name: /마지막 사건 시작/ })).toBeVisible();
});

// A season begun before the table paid the logic streak is refused by the
// ranking (20261011010000), and its row is not sent. The page used to tell it,
// like any other, that the record would go to the online ranking.
test("the page that opens the finale tells a season with a case from before the logic table that it will not rank", async ({ page }) => {
  test.setTimeout(180_000);
  // A returning player's save, one scene from the end of 사건 49, the research box ticked. 사건 48 was closed
  // at the beat table: its summary has no run summary with a streak in it (`hasBeatTableCase`, src/logicReport.js).
  const resources = { time: 72, capital: 100, trust: 50, legitimacy: 50, humanCost: 0, fatigue: 10 };
  const beatCase = createCaseSummary({}, {}, [{ caseId: "case48" }], { resources, schemaVersion: 2 });
  await seedSave(page, savedRunAt("case49", "c49_aftershock", { caseResults: { case48: beatCase }, dataConsent: true }));
  // After the seed, which clears storage.
  await page.addInitScript(() => {
    localStorage.setItem("critical-point-telemetry-url", "https://e2e.supabase.co");
    localStorage.setItem("critical-point-telemetry-key", "anon");
  });
  await page.goto("/");
  await resumeSavedRun(page);
  await completeCurrentCase(page);
  await expect(page.locator(".result-page")).toBeVisible();
  const decisionNext = page.getByTestId("decision-next");
  if (await decisionNext.isVisible()) await decisionNext.click();
  await expect(page.locator(".decision-reveal-backdrop")).toBeHidden();
  const notice = page.locator(".next-case-panel").getByTestId("season-record-notice");
  await expect(notice).toBeVisible();
  await expect(notice).toHaveText("지금 판 규칙이 생기기 전에 마친 사건이 있어, 피날레를 마쳐도 이 회차의 시즌 기록은 온라인 랭킹에 오르지 않습니다. 이 기기의 순위 기록에는 남습니다.");
  await expect(notice).not.toContainText("전송됩니다");
  await expect(page.getByRole("button", { name: /마지막 사건 시작/ })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, "the notice does not widen the page").toBeLessThanOrEqual(1);
});

test("a page that opens an ordinary case says nothing about the season record", async ({ page }) => {
  test.setTimeout(180_000);
  await page.addInitScript(() => {
    localStorage.setItem("critical-point-telemetry-url", "https://e2e.supabase.co");
    localStorage.setItem("critical-point-telemetry-key", "anon");
  });
  await page.goto("/?debug=1");
  await startDebugNode(page, "case01", "c1_aftershock");
  await completeCurrentCase(page);
  await expect(page.locator(".result-page")).toBeVisible();
  const decisionNext = page.getByTestId("decision-next");
  if (await decisionNext.isVisible()) await decisionNext.click();
  await expect(page.locator(".next-case-panel")).toBeVisible();
  await expect(page.getByTestId("season-record-notice")).toHaveCount(0);
});

test("case flow has no unhandled browser runtime errors", async ({ page }) => {
  const runtimeErrors = [];
  page.on("pageerror", (error) => runtimeErrors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") runtimeErrors.push(`console: ${message.text()}`);
  });
  await page.goto("/?debug=1");
  await startDebugNode(page, "case05", "c5_voice");
  await chooseFirstAvailableChoice(page);
  await expect(page.getByRole("heading", { name: /말할 수 있는 조건|선의의 실패|책임의 모양/ })).toBeVisible();
  expect(runtimeErrors).toEqual([]);
});

test("the table shows the bet on every card and never a forecast of the next push", async ({ page }) => {
  await page.goto("/?debug=1");
  await startDebugNode(page, "case05", "c5_voice");

  await expect(page.locator(".game-shell")).toBeVisible();
  await expect(page.locator(".decision-forecast, .commit-console, .record-room, .tactical-toggle")).toHaveCount(0);

  // A card says what it pays and what it burns, and nothing else. The chips and
  // the burn are the bet; a temptation, an observer preview or a risk grade on
  // top of them is the board this table replaced.
  const cards = page.locator(".choices .choice:not(.gx-card-wild)");
  const count = await cards.count();
  expect(count).toBeGreaterThan(1);
  for (let index = 0; index < count; index += 1) {
    await expect(cards.nth(index).locator(".gx-card-chips")).toHaveText(/^\+\d+$/);
    await expect(cards.nth(index).locator(".gx-card-burn")).not.toBeEmpty();
  }

  // The odds of the next push are the one number the table must not print: the
  // band is drawn, the wall is not, and the heartbeat is the only instrument.
  const tableText = await page.getByTestId("gauntlet-stage").innerText();
  expect(tableText).not.toMatch(/%/);
  expect(tableText).toMatch(/벽 \d+–\d+/);

  const transparentText = await page.evaluate(() =>
    Array.from(document.querySelectorAll(".game-shell, .gauntlet-stage, .gx-hud, .choices, .choice, .gx-actions button"))
      .filter((element) => {
        const text = element.textContent?.trim();
        if (!text) return false;
        const style = getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden" &&
          (style.color === "transparent" || style.color === "rgba(0, 0, 0, 0)");
      })
      .map((element) => element.className || element.tagName)
      .slice(0, 5),
  );
  expect(transparentText).toEqual([]);
});

/**
 * Walk CASE_SEQUENCE[from..to) case by case from a fresh save, and prove the
 * last case hands over to the next one -- or, at the end of the season, to the
 * ending. Seconds per case: ~25 on CI.
 */
async function walkSeason(page, from, to) {
  await page.goto("/?debug=1");
  // 12-01: the stories between cases are played by tests/side-case.spec.js; here each is marked closed,
  // so every report's next button leads to the next season case (sideCases.storyLinkAfter).
  await page.evaluate(({ key, ids }) => localStorage.setItem(key, JSON.stringify(Object.fromEntries(ids.map((id) => [id, { closedAt: "2026-01-01T00:00:00.000Z", outcomeChoiceId: null, inProgress: null }])))), { key: SIDE_CASES_KEY, ids: SIDE_CASES.map((entry) => entry.id) });
  await page.getByTestId("unlock-all-cases").click();
  await startDebugNode(page, CASE_SEQUENCE[from], CASE_START_NODES[CASE_SEQUENCE[from]]);

  for (let caseIndex = from; caseIndex < to; caseIndex += 1) {
    await completeCurrentCase(page);
    if (caseIndex < CASE_SEQUENCE.length - 1) {
      const nextCaseButton = page.locator(".next-case-panel button");
      await expect(nextCaseButton).toBeVisible();
      await nextCaseButton.click();
      await expect(page.locator(".game-shell")).toBeVisible();
      await expect
        .poll(async () => (await page.evaluate(() => JSON.parse(localStorage.getItem("trigger-prototype-v2"))))?.currentCase)
        .toBe(CASE_SEQUENCE[caseIndex + 1]);
    }
  }

  if (to === CASE_SEQUENCE.length) {
    await expect(page.locator(".ending-sequence")).toBeVisible();
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("trigger-prototype-v2")));
    expect(saved.currentCase).toBe("final");
    expect(saved.completedCases).toContain("final");
  }
}

/**
 * The season in segments, each started from a fresh save at its first case.
 * One test for the whole season took ~22 minutes for fifty cases, on one
 * worker, and gated every deploy; a segment is a few minutes, and the
 * parallel mode below lets Playwright hand segments to different workers and
 * different CI shards. Together they play every case and every hand-over.
 * What they cannot show -- resources and flags carried across the whole run --
 * is the uninterrupted walk below, which runs weekly.
 */
const WALK_SEGMENT_CASES = 7;
/**
 * The budget a case gets, the same for every segment. A case is ~25 seconds on
 * CI, but on a loaded desktop (three workers beside other runs) it took 70 to
 * 90: at 90 a case, case10-case16 ran out on 3 of 3 runs of 2026-10-22 on
 * main, as it entered case17. 120 leaves a third over the slowest case seen.
 * It is a ceiling, not a cost: a segment that walks at CI's pace still takes
 * its three minutes, and verify-season's two segments a shard stay well
 * inside the job's 20.
 */
const WALK_CASE_BUDGET_MS = 120_000;

test.describe("season walk in segments", () => {
  test.describe.configure({ mode: "parallel" });
  // The walk proves the season's flow, which does not depend on the viewport;
  // the phone layouts are held by their own tests. Walking it twice doubled
  // the longest part of the suite.
  test.skip(({ isMobile }) => isMobile, "the season flow is walked once, on desktop");
  for (let from = 0; from < CASE_SEQUENCE.length; from += WALK_SEGMENT_CASES) {
    const to = Math.min(from + WALK_SEGMENT_CASES, CASE_SEQUENCE.length);
    const last = to === CASE_SEQUENCE.length ? "the ending" : CASE_SEQUENCE[to];
    test(`${CASE_SEQUENCE[from]} through ${CASE_SEQUENCE[to - 1]} hands over to ${last}`, { tag: "@season-segment" }, async ({ page }) => {
      test.setTimeout((to - from) * WALK_CASE_BUDGET_MS);
      await walkSeason(page, from, to);
    });
  }
});

test("the complete season can progress from case 01 to the final ending", { tag: "@season-full" }, async ({ page }) => {
  // The whole season in one run: `npm run test:e2e:season`, weekly in Full
  // Coverage. Each case adds roughly 25 seconds; fifty-five take ~24 minutes.
  // The walk opens on the season's own door, CASE_SEQUENCE[0] -- it once
  // entered at 사건 01 after the 프롤로그 moved in front of it, and ran off the
  // end of the sequence.
  test.setTimeout(3_000_000);
  await walkSeason(page, 0, CASE_SEQUENCE.length);
});

// Was "hero entry guides to setup without starting a fresh run" until 2026-09-09.
// The old contract said the first-viewport button must NOT start the game; it
// scrolled to a form instead. This pair replaces it with the opposite contract
// and keeps the guarantee the old assertion stood in for: the second test seeds
// an actual resumable run and proves the hero leaves it byte-identical, which
// the old test could not do because it ran with empty storage.
test("hero entry opens the first scene in one click", { tag: "@prod" }, async ({ page }) => {
  // A fresh device that has already seen B-3(1) 냉정한 오프닝: the fixture's
  // mark (tests/helpers/network.js) runs before this clear, so it is put back,
  // and the one click lands on the scene, not on the opening's first page.
  await page.addInitScript((seenKey) => {
    localStorage.clear();
    localStorage.setItem(seenKey, "1");
  }, COLD_OPENING_SEEN_KEY);
  await page.goto("/");
  await expect(page.locator(".intro")).toBeVisible();
  await expect(page.locator(".choices .choice")).toHaveCount(0);

  // The burst is on screen for 860ms, and on a CI runner the click itself can
  // take most of that: hovering the button starts parsing the runtime chunk.
  // Polling for it after the click raced it (and lost on every run of
  // 2026-09-29), so the page records whether it was ever drawn.
  await page.evaluate(() => {
    window.__openingBurstSeen = false;
    const observer = new MutationObserver(() => {
      if (document.querySelector("[data-testid='opening-burst']")) {
        window.__openingBurstSeen = true;
        observer.disconnect();
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  });
  await page.getByTestId("start-first-case").click();
  await expect.poll(() => page.evaluate(() => window.__openingBurstSeen), { message: "the opening burst was never drawn" }).toBe(true);
  // The wait every other entry into a run is given (gameFlow.js). This one had
  // eight seconds of its own, and the first request for the season on a cold
  // dev server builds the whole of it before anything is served.
  await expect(page.locator(".game-shell")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  await expect(page.locator(".choices .choice").first()).toBeVisible();

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("trigger-prototype-v2")));
  expect(saved.started).toBe(true);
  // The season opens on the 프롤로그, and nothing here names it: the door is
  // whatever CASE_SEQUENCE puts first.
  expect(saved.currentCase).toBe(CASE_SEQUENCE[0]);
  expect(saved.nodeId).toBe(CASE_START_NODES[CASE_SEQUENCE[0]]);
  // No form was filled: the run carries the default call sign, which is what
  // makes the one-click open possible.
  expect(saved.playerName).toBe("분석관");
});

test("hero entry resumes a saved run without clobbering it", { tag: "@prod" }, async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "trigger-prototype-v2",
      JSON.stringify({
        saveSchemaVersion: 2,
        runId: "e2e-resume-guard",
        playerName: "E2E",
        started: false,
        paused: true,
        currentCase: "case05",
        nodeId: "c5_voice",
        completedCases: ["case01", "case02", "case03", "case04"],
        discoveredClues: [],
        log: [{ nodeId: "c5_start", choiceId: "seed" }],
        pendingTelemetry: [],
        caseResults: {},
        playtestFeedback: {},
        resources: { time: 72, capital: 100, trust: 50, legitimacy: 50, humanCost: 0, fatigue: 10 },
        triggers: {},
        cognition: {},
      }),
    );
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  // With a save present the first-viewport action is resume, and the
  // fresh-start control is not in the first viewport at all.
  const resume = page.getByTestId("resume-save");
  await expect(resume).toBeVisible();
  const resumeBox = await resume.boundingBox();
  expect(resumeBox.y + resumeBox.height).toBeLessThanOrEqual(844);
  const freshBox = await page.getByTestId("start-first-case").boundingBox();
  expect(freshBox.y).toBeGreaterThan(844);

  // One click, from a plain "/" load: the shell has to write the resume itself
  // or the runtime mounts on a paused save and renders the intro again.
  await resumeSavedRun(page);

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("trigger-prototype-v2")));
  expect(saved.runId).toBe("e2e-resume-guard");
  expect(saved.currentCase).toBe("case05");
  expect(saved.nodeId).toBe("c5_voice");
  expect(saved.log).toHaveLength(1);
  expect(saved.completedCases).toHaveLength(4);
});

/**
 * B-11(1), the act title card (막 표지, src/gauntlet/ActCard.jsx). A run that
 * played its way to an act's first case -- a save at 사건 08's first page with
 * forty tables behind it -- opens on the act's card before the briefing; a key
 * or 계속 goes on, and the card is not shown again in that run. A debug jump
 * opens a fresh table and no card (actCardGate.js).
 */
async function resumeAtAct(page, caseId, { shown = null, caseResults = {}, dynamics = {}, discoveredClues = [] } = {}) {
  await seedSave(page, savedRunAt(caseId, CASE_START_NODES[caseId], { dynamics: { windowIndex: 40, ...dynamics }, caseResults, discoveredClues }));
  if (shown) {
    await page.addInitScript(
      ({ key, value }) => {
        if (sessionStorage.getItem("e2e-act-seeded")) return;
        sessionStorage.setItem("e2e-act-seeded", "1");
        localStorage.setItem(key, JSON.stringify(value));
      },
      { key: TEST_STORAGE_KEYS.actCards, value: shown },
    );
  }
  await page.goto("/");
  await page.getByTestId("resume-save").click();
  await expect(page.locator(".game-shell")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
}

test("B-11(1): an act's first case opens on its title card, a key goes on to the briefing, and a run sees it once", async ({ page }) => {
  // Two cold loads of the dev server (the resume, then the reload): 58-60s on main on three local workers, at the
  // 60s default's edge, and over it on a busy machine. The reload is waited for, not raced.
  test.setTimeout(120_000);
  await resumeAtAct(page, "case08");
  const card = page.getByTestId("act-card");
  await expect(card).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  await expect(card).toContainText("2막 · 사건 08~12");
  await expect(card.getByRole("heading")).toHaveText("「집념의 값」");
  await expect(card).toContainText("이 사건부터 마지막 사건까지 43개.");
  const dialog = page.getByRole("dialog", { name: "「집념의 값」" });
  await expect(dialog).toHaveAccessibleDescription(/같은 집념이 .* 43개\./);
  await expect(page.getByTestId("act-card-continue")).toBeFocused();
  // It holds the briefing and the draft, and the table behind them is not live.
  await expect(page.getByTestId("scene-briefing")).toHaveCount(0);
  await expect(page.getByTestId("relic-draft")).toHaveCount(0);
  await expect(page.locator(".choices .choice:not([aria-disabled='true'])")).toHaveCount(0);

  await page.keyboard.press("x");
  await expect(card).toHaveCount(0);
  await expect(page.getByTestId("scene-briefing")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  expect(await readJsonStorage(page, TEST_STORAGE_KEYS.actCards)).toEqual({ run: "e2e-seeded-run", acts: ["case08"] });
  const saved = await readJsonStorage(page, TEST_STORAGE_KEYS.save);
  expect(saved.currentCase).toBe("case08");
  expect(saved.log).toEqual([]);

  // A reload and a resume on the same page: the run has seen this act.
  // A started run reloads into the game; a paused one asks for 이어하기 first.
  await page.reload();
  const resume = page.getByTestId("resume-save");
  await expect(resume.or(page.locator(".game-shell")).first()).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  if (await resume.isVisible()) await resume.click();
  await expect(page.getByTestId("scene-briefing")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  await expect(card).toHaveCount(0);
});

test("B-11(1): the title card goes on by itself, stands still under reduced motion, and a new run is shown it again", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  // An earlier run (a season before) saw 3막's card; this run has not.
  await resumeAtAct(page, "case13", { shown: { run: "an-earlier-run", acts: ["case13"] } });
  const card = page.getByTestId("act-card");
  await expect(card).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  await expect(card.getByRole("heading")).toHaveText("「사슬은 반복된다」");
  await expect(card).toContainText("이 사건부터 마지막 사건까지 38개.");
  expect(await page.locator(".gx-act-page").evaluate((element) => getComputedStyle(element).animationName)).toBe("none");
  expect(await page.getByTestId("act-card-continue").evaluate((element) => getComputedStyle(element, "::after").animationName)).toBe("none");
  // Nothing pressed: the card leaves in its seven seconds, and the briefing opens.
  await expect(card).toHaveCount(0, { timeout: 12_000 });
  await expect(page.getByTestId("scene-briefing")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  expect(await readJsonStorage(page, TEST_STORAGE_KEYS.actCards)).toEqual({ run: "e2e-seeded-run", acts: ["case13"] });
});

/** A closed case as its summary stores it: what the 중간 결산 reads (src/actTally.js). */
const tallySummary = (banked, lost = 0) => ({
  burstScore: 40,
  rank: "B",
  finalHumanCost: 0,
  finalResources: { time: 0, capital: 80, trust: 60, legitimacy: 60, humanCost: 0, fatigue: 0 },
  pushRecord: { busts: lost ? 1 : 0, cashes: 2, bestMultiplier: 1.5, potBanked: banked, potLost: lost, pushes: 4, bestLogic: 0, grooveBanked: 0 },
});

test("N1: the card after 사건 18 carries the 중간 결산, waits for 계속, and a press inside it is its own", async ({ page }) => {
  // About 57s on three local workers (resume, the drawn card, the 7.5s wait): room above the 60s default.
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    delete Navigator.prototype.share;
    delete Navigator.prototype.canShare;
  });
  const closed = CASE_SEQUENCE.slice(0, CASE_SEQUENCE.indexOf("case19"));
  const caseResults = Object.fromEntries(closed.map((caseId, index) => [caseId, tallySummary(100 * index)]));
  caseResults.case12 = tallySummary(300, 6400);
  await resumeAtAct(page, "case19", { caseResults });
  const card = page.getByTestId("act-card");
  await expect(card).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  const tally = page.getByTestId("act-tally");
  await expect(tally).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  await expect(tally.getByRole("heading")).toHaveText("중간 결산 · 3막 끝 · 사건 18");
  await expect(page.getByTestId("act-tally-stake")).toHaveText("6,400 · 사건 12에서 벽에 잃음");
  await expect(page.getByTestId("act-tally-habit")).not.toBeEmpty();
  await expect(page.getByTestId("act-tally-ending")).toContainText(/[A-Z]{4,}/);
  await expect(tally).toContainText("우리가");
  await expect(page.getByTestId("act-card-continue")).toBeFocused();

  // The save button hands over the finale's picture, and the card stays up.
  const save = tally.getByRole("button", { name: "중간 결산 카드 저장" });
  await expect(save, "the card is held, so the button is ready").not.toHaveAttribute("aria-disabled", "true", { timeout: TRANSITION_TIMEOUT_MS });
  const download = page.waitForEvent("download");
  await save.click();
  expect((await download).suggestedFilename()).toBe("critical-point-result.png");
  await save.press("Enter");
  await expect(card).toBeVisible();
  // Past the plain card's seven seconds, nothing has moved it.
  await page.waitForTimeout(7_500);
  await expect(card).toBeVisible();
  await expect(page.getByTestId("scene-briefing")).toHaveCount(0);

  await page.getByTestId("act-card-continue").click();
  await expect(card).toHaveCount(0);
  await expect(page.getByTestId("scene-briefing")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  // Display only: the save still closes the same cases on the same records.
  const saved = await readJsonStorage(page, TEST_STORAGE_KEYS.save);
  expect(saved.caseResults).toEqual(caseResults);
});

test("14-b (RULES_MARK 28): the act card's KD은행 slip opens one shut record of the act out of the vault, once", async ({ page }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  // 3막 (사건 13~18) banked 26,000 a case: the record is 52,000. 13 and 16 were read open at the table.
  const closed = CASE_SEQUENCE.slice(0, CASE_SEQUENCE.indexOf("case19"));
  const caseResults = Object.fromEntries(closed.map((caseId, index) => [caseId, { ...tallySummary(100 * index), gauntlet: { vault: 26_000 * Math.max(0, index - 12 + 7) } }]));
  const opened = ["case13", "case16"].map((caseId) => ({ ...getDiscoveryClue({ currentCase: caseId, challengeMatch: true, riskDelta: 2, logLength: 1 }) }));
  const vault = caseResults.case18.gauntlet.vault;
  const before = vault - caseResults.case12.gauntlet.vault;
  expect(before / 6).toBe(26_000);
  // A save that names no mark is read as one from before RULES_MARK 17 (withSeasonMark): this season is stamped with the page's.
  await resumeAtAct(page, "case19", { caseResults, dynamics: { vault, handVault: 0, rulesMark: RULES_MARK }, discoveredClues: opened });
  const slip = page.getByTestId("act-record-slip");
  await expect(slip).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  await expect(slip.getByRole("radio")).toHaveCount(4);
  await expect(slip.getByRole("radio", { checked: true })).toHaveAccessibleName("사건 18의 기록");
  await expect(slip).toContainText("− $52,000");
  const results = await new AxeBuilder({ page }).include("[data-testid='act-record-slip']").analyze();
  expect(results.violations).toEqual([]);
  await slip.getByRole("radio", { name: "사건 15의 기록" }).check();
  await page.getByTestId("act-record-buy").click();
  const done = page.getByTestId("act-record-bought");
  await expect(done).toHaveText("사건 15의 기록을 $52,000에 열었습니다. 결말의 기록 수에 셉니다.");
  await expect(done).toBeFocused();
  await expect(page.getByTestId("act-card")).toBeVisible();
  const saved = await readJsonStorage(page, TEST_STORAGE_KEYS.save);
  expect(saved.dynamics.vault).toBe(vault - 52_000);
  expect(saved.dynamics.recordBuy).toEqual({ act: "case19", caseId: "case15", cost: 52_000 });
  expect(saved.discoveredClues.map((clue) => clue.bought ?? null)).toEqual([null, null, "case19"]);
  await page.getByTestId("act-card-continue").click();
  await expect(page.getByTestId("scene-briefing")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
});

// E1 (12-03, Linux CI): with the collapse line at its longest (다음 보상금 and
// the BUST door's 도달 line) 계속 sat 46 to 75px under a 390x844 and a 412x839
// phone in en and ja. On the tall phones the button holds the screen's foot, as
// it does on the short ones, while the card scrolls.
for (const size of [{ width: 390, height: 844 }, { width: 412, height: 839 }]) {
  test(`N1: the tallied card keeps 계속 at the screen's foot on a ${size.width}x${size.height} phone`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize(size);
    await page.emulateMedia({ reducedMotion: "reduce" });
    const closed = CASE_SEQUENCE.slice(0, CASE_SEQUENCE.indexOf("case19"));
    await resumeAtAct(page, "case19", { caseResults: Object.fromEntries(closed.map((caseId, index) => [caseId, tallySummary(100 * index)])) });
    await expect(page.getByTestId("act-tally")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
    const go = page.getByTestId("act-card-continue");
    expect(await go.evaluate((element) => getComputedStyle(element).position)).toBe("sticky");
    // Two lines more than the longest collapse line can take, and 계속 is still on the screen.
    await page.getByTestId("act-tally").evaluate((tally) => tally.append(Object.assign(document.createElement("p"), { style: "height: 160px; margin: 0" })));
    await expect(go).toBeInViewport({ ratio: 1 });
  });
}

/**
 * 게임성 17차 17-e (12-04, the user's 「전부 1」), display only: in a NEW GAME+
 * season of RULES_MARK 34 the card of an act whose twist the last ending moved
 * says so, in the dialog's description. 4막 after 공개와 개입 deals 6막's
 * twist (actTwists.js `ENDING_TWIST_ORDERS`); its card is held for 계속, so
 * the line is read at rest. In ko, en and ja, a phone upright and on its side.
 */
const MOVED_WORDS = { ko: { actCard: actCardCopy, seasonEnd: seasonEndCopy }, en: enScreens, ja: jaScreens };
const veteranSeason = (lastEnding) => ({ veteran: true, twistSeed: "e2e-seeded-run", lastEnding, rulesMark: RULES_MARK });
async function resumeAtActIn(page, caseId, lang, dynamics) {
  await seedSave(page, savedRunAt(caseId, CASE_START_NODES[caseId], { dynamics: { windowIndex: 40, ...dynamics } }));
  await page.goto(lang === "ko" ? "/" : `/?lang=${lang}`);
  await page.getByTestId("resume-save").click();
  await expect(page.locator(".game-shell")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
}

for (const { lang, viewport } of [
  { lang: "ko", viewport: { width: 360, height: 740 } },
  { lang: "en", viewport: { width: 360, height: 740 } },
  { lang: "ja", viewport: { width: 740, height: 360 } },
  { lang: "en", viewport: { width: 390, height: 844 } },
]) {
  test(`17-e: the card of an act the last ending moved says which act its table came from (${lang}, ${viewport.width}x${viewport.height})`, { tag: "@once" }, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await resumeAtActIn(page, "case19", lang, veteranSeason("open-oversight"));
    const card = page.getByTestId("act-card");
    await expect(card).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
    const moved = page.getByTestId("act-card-moved");
    const words = MOVED_WORDS[lang];
    const line = words.actCard.moved.replace("{ending}", words.seasonEnd.names["open-oversight"]).replace("{from}", "6");
    await expect(moved).toHaveText(line);
    // The dialog's description ends on it: the act's sentence, the cases left, then this line.
    await expect(page.getByRole("dialog")).toHaveAttribute("aria-describedby", "gx-act-text");
    expect((await page.locator("#gx-act-text").textContent()).endsWith(` ${line}`)).toBe(true);
    const spill = await moved.evaluate((element) => {
      const box = element.getBoundingClientRect();
      const page = element.closest(".gx-act-page").getBoundingClientRect();
      return { page: document.documentElement.scrollWidth - document.documentElement.clientWidth, right: box.right - page.right, left: box.left - page.left };
    });
    expect(spill.page, "the page is no wider than the screen").toBeLessThanOrEqual(1);
    expect(spill.right, "the line ends inside the card").toBeLessThanOrEqual(1);
    expect(spill.left).toBeGreaterThanOrEqual(0);
    await expect(page.getByTestId("act-card-continue")).toBeInViewport({ ratio: 1 });
    await waitForEntrance(card);
    const results = await new AxeBuilder({ page }).include("[data-testid='act-card']").analyze();
    expect(results.violations).toEqual([]);
    await page.getByTestId("act-card-continue").click();
    await expect(card).toHaveCount(0);
  });
}

// Linux CI probe (12-04): a plain card (no 중간 결산, so it does not scroll) with the line ended at 378 on a 740x360
// phone in en and ja. 3막 after 절차와 책임 deals 7막's twist under the longest ending name; the card is whole on the screen.
for (const lang of ["ko", "en", "ja"]) {
  test(`17-e: a plain act card with the moved line is whole on a phone on its side (${lang}, 740x360)`, { tag: "@once" }, async ({ page }) => {
    await page.setViewportSize({ width: 740, height: 360 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await resumeAtActIn(page, "case13", lang, veteranSeason("cold-justice"));
    const card = page.getByTestId("act-card");
    await expect(card).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
    const words = MOVED_WORDS[lang];
    await expect(page.getByTestId("act-card-moved")).toHaveText(words.actCard.moved.replace("{ending}", words.seasonEnd.names["cold-justice"]).replace("{from}", "7"));
    const box = await card.locator(".gx-act-page").boundingBox();
    expect(box.y, "the card starts on the screen").toBeGreaterThanOrEqual(0);
    expect(box.y + box.height, "the card ends on the screen").toBeLessThanOrEqual(360);
    await expect(page.getByTestId("act-card-continue")).toBeInViewport({ ratio: 1 });
  });
}

for (const [name, dynamics] of [
  ["a first season", { rulesMark: RULES_MARK }],
  ["a season begun before 34", { ...veteranSeason("open-oversight"), rulesMark: 33 }],
  // 성과와 침묵 moves 5·7막 only.
  ["an act the ending left in place", veteranSeason("profitable-silence")],
]) {
  test(`17-e: ${name} has no line on 4막's card`, { tag: "@once" }, async ({ page }) => {
    await resumeAtActIn(page, "case19", "ko", dynamics);
    await expect(page.getByTestId("act-card")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
    await expect(page.getByTestId("act-card-continue")).toBeFocused();
    await expect(page.getByTestId("act-card-moved")).toHaveCount(0);
  });
}

test("B-11(1): a debug jump to an act's first case opens on its briefing, with no title card", { tag: "@once" }, async ({ page }) => {
  await startDebugNodeFromHelper(page, "case08", CASE_START_NODES.case08, { openTable: false });
  await expect(page.getByTestId("scene-briefing")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  await expect(page.getByTestId("act-card")).toHaveCount(0);
});

/**
 * NEW GAME+. A finished season leaves two things on the device: the button,
 * and the season's record, which the intro shows. Pressed on the pre-start
 * shell, the press is handed to the runtime (queueRuntimeStartAction), which
 * starts the season again from its first scene. Nothing pressed that button in
 * a browser: the shell once answered it with a plain new game, and only a unit
 * test of the reducer would have noticed.
 */
const FINISHED_SEASON = { case01: { outcomeChoiceId: "c1_public" }, final: { outcomeChoiceId: "f_archive_seal" } };

async function seedFinishedSeason(page, save = null) {
  await page.addInitScript(
    ({ unlockedKey, memoryKey, memory, saveText }) => {
      // Once a tab: the reloads below have to find what the page itself wrote.
      if (sessionStorage.getItem("e2e-seeded")) return;
      sessionStorage.setItem("e2e-seeded", "1");
      localStorage.clear();
      localStorage.setItem(unlockedKey, "true");
      localStorage.setItem(memoryKey, memory);
      if (saveText) localStorage.setItem("trigger-prototype-v2", saveText);
    },
    { unlockedKey: NEW_GAME_PLUS_KEY, memoryKey: NEW_GAME_PLUS_MEMORY_KEY, memory: JSON.stringify(FINISHED_SEASON), saveText: save ? JSON.stringify(save) : null },
  );
}

test("NEW GAME+ starts the season again and keeps the finished one on the intro", { tag: "@prod" }, async ({ page }) => {
  const asked = await acceptConfirms(page);
  await seedFinishedSeason(page);
  await page.goto("/");
  const memory = page.locator(".past-run-memory");
  await expect(memory).toContainText("PAST RUN MEMORY");
  await expect(memory).toContainText("이전 기록에서");
  const button = page.getByRole("button", { name: "NEW GAME+ 시작" });
  await expect(button).toBeVisible();

  await button.click();
  await expect(page.locator(".game-shell")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  // No run was there to lose, so nothing was asked.
  expect(asked).toEqual([]);
  // The table is on the screen a moment before its save is: waited for, not read once.
  const readSave = () => page.evaluate(() => JSON.parse(localStorage.getItem("trigger-prototype-v2") || "null"));
  await expect.poll(async () => (await readSave())?.started, { timeout: TRANSITION_TIMEOUT_MS }).toBe(true);
  const saved = await readSave();
  expect(saved.started).toBe(true);
  expect(saved.currentCase).toBe(CASE_SEQUENCE[0]);
  expect(saved.nodeId).toBe(CASE_START_NODES[CASE_SEQUENCE[0]]);
  expect(saved.completedCases).toEqual([]);
  expect(saved.log).toEqual([]);
  // The season it came from is still on the device, whole.
  expect(await page.evaluate((key) => localStorage.getItem(key), NEW_GAME_PLUS_KEY)).toBe("true");
  expect(JSON.parse(await page.evaluate((key) => localStorage.getItem(key), NEW_GAME_PLUS_MEMORY_KEY))).toEqual(FINISHED_SEASON);
});

/**
 * What NEW GAME+ carries (NEWGAMEPLUS 설계안 3절): the season record a finale
 * writes (src/state/newGamePlusCarry.js). Seeded as a finished first season
 * that closed on 봉인 · QUIET COVER, under an older table's rules mark.
 */
const SEALED_SEASON_RECORD = {
  seasons: 1,
  countedRuns: ["e2e-first-season"],
  previous: null,
  last: {
    runId: "e2e-first-season",
    endingId: "quiet-cover",
    endingLabel: "QUIET COVER",
    verdict: "ending_seal",
    verdictName: "봉인",
    tableRules: 1,
    line: "지난 시즌: 봉인 · QUIET COVER. NEW GAME+로 시작하면 첫 장면에 이 기록이 돌아옵니다.",
  },
};

async function seedSeasonRecord(page, record = SEALED_SEASON_RECORD) {
  await page.addInitScript(
    ({ key, value }) => {
      if (sessionStorage.getItem("e2e-record-seeded")) return;
      sessionStorage.setItem("e2e-record-seeded", "1");
      localStorage.setItem(key, value);
    },
    { key: SEASON_RECORD_KEY, value: JSON.stringify(record) },
  );
}

test("NEW GAME+ names the last season on the intro and opens the next one on its line", async ({ page }) => {
  await acceptConfirms(page);
  await seedFinishedSeason(page);
  await seedSeasonRecord(page);
  await page.goto("/");
  const memory = page.locator(".past-run-memory");
  await expect(memory).toContainText("PAST RUN MEMORY · 2회차");
  await expect(memory).toContainText("지난 시즌: 봉인 · QUIET COVER.");
  // What a NEW GAME+ table is, as a fact (문구 질문 17): no claim that it is harder.
  await expect(memory).toContainText("프롤로그 01부터 모든 규칙이 켜지고, 도구도 더 일찍 받습니다.");
  await expect(memory.locator('[lang="en"]')).toHaveText("PAST RUN MEMORY");

  await page.getByRole("button", { name: "NEW GAME+ 시작" }).click();
  const echo = page.getByTestId("season-echo");
  await expect(echo).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  // Under the title strip, not under the case file: on screen without scrolling.
  await expect(echo).toBeInViewport();
  await expect(echo).toContainText("NEW GAME+");
  await expect(echo).toContainText("지난 시즌의 기록은 봉인되었지만 실험은 다른 이름으로 돌아왔습니다.");
  // The line is the run's, saved with it.
  await expect
    .poll(async () => (await page.evaluate(() => JSON.parse(localStorage.getItem("trigger-prototype-v2") || "null")))?.echo, { timeout: TRANSITION_TIMEOUT_MS })
    .toMatch(/^지난 시즌의 기록은 봉인되었지만/);
  // 15-d (RULES_MARK 34): the last ending placed one group of the act twists, and the line says which acts.
  await expect(echo).toContainText("지난 시즌 결말 「보호와 은폐」에 따라 이번 시즌은 1·2·3·5막의 판이 자리를 바꿉니다.");
  await expect
    .poll(async () => (await page.evaluate(() => JSON.parse(localStorage.getItem("trigger-prototype-v2") || "null")))?.dynamics?.lastEnding, { timeout: TRANSITION_TIMEOUT_MS })
    .toBe("quiet-cover");
});

/**
 * E-1 = B-14(3), 읽은 장면 접기 (state/seenScenes.js): a finale leaves on the
 * device the scenes its season read, and a NEW GAME+ season folds the body of
 * one read before and marks one never read `NEW`. Seeded as the record a
 * finished season would have written, beside that season.
 */
const FIRST_SCENE = CASE_START_NODES[CASE_SEQUENCE[0]];

async function seedSeenScenes(page, sceneIds, settings = null) {
  const record = { v: 1, runId: "e2e-first-season", scenes: encodeSeen(new Set(sceneIds)), before: {} };
  await page.addInitScript(
    ({ seenKey, seen, settingsKey, settingsText }) => {
      if (sessionStorage.getItem("e2e-seen-seeded")) return;
      sessionStorage.setItem("e2e-seen-seeded", "1");
      localStorage.setItem(seenKey, seen);
      if (settingsText) localStorage.setItem(settingsKey, settingsText);
    },
    { seenKey: SEEN_SCENES_KEY, seen: JSON.stringify(record), settingsKey: ACCESSIBILITY_SETTINGS_KEY, settingsText: settings ? JSON.stringify(settings) : null },
  );
}

async function startNewGamePlus(page) {
  await acceptConfirms(page);
  await page.goto("/");
  await page.getByRole("button", { name: "NEW GAME+ 시작" }).click();
  const briefing = page.getByTestId("scene-briefing");
  await expect(briefing).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  return briefing;
}

test("E-1: a NEW GAME+ season folds a scene the season before read, and 펼치기 opens it", async ({ page }) => {
  await seedFinishedSeason(page);
  await seedSeenScenes(page, [FIRST_SCENE]);
  const briefing = await startNewGamePlus(page);
  const story = briefing.locator(".gx-panel-story");
  const unfold = briefing.getByTestId("scene-unfold");
  await expect(unfold).toBeVisible();
  await expect(unfold).toHaveText("지난 시즌에 읽은 장면 · 펼치기");
  // The body is folded; the question and the cards stay.
  await expect(story.locator(".gx-caption")).toHaveCount(0);
  await expect(briefing.getByTestId("open-table")).toBeVisible();
  // A scene read before is not new.
  await expect(briefing.getByTestId("scene-new")).toHaveCount(0);

  await unfold.click();
  await expect(unfold).toHaveCount(0);
  await expect(story.locator(".gx-caption").first()).toBeVisible();
});

test("E-1: a NEW GAME+ season marks a scene no season before read NEW, and does not fold it", async ({ page }) => {
  // The season before read a scene, just not this one.
  const other = Object.keys(nodes).find((id) => id !== FIRST_SCENE && nodes[id]?.caseId === CASE_SEQUENCE[0]);
  expect(other).toBeTruthy();
  await seedFinishedSeason(page);
  await seedSeenScenes(page, [other]);
  const briefing = await startNewGamePlus(page);
  const mark = briefing.getByTestId("scene-new");
  await expect(mark).toBeVisible();
  await expect(mark).toHaveText("· NEW");
  await expect(briefing.locator(".gx-comic-kicker")).toContainText("· NEW");
  await expect(briefing.getByTestId("scene-unfold")).toHaveCount(0);
  await expect(briefing.locator(".gx-panel-story .gx-caption").first()).toBeVisible();
});

test("E-1: with 읽은 장면 접기 turned off, a scene the season before read opens whole", async ({ page }) => {
  await seedFinishedSeason(page);
  await seedSeenScenes(page, [FIRST_SCENE], { foldReadScenes: false });
  const briefing = await startNewGamePlus(page);
  await expect(briefing.locator(".gx-panel-story .gx-caption").first()).toBeVisible();
  await expect(briefing.getByTestId("scene-unfold")).toHaveCount(0);
  await expect(briefing.getByTestId("scene-new")).toHaveCount(0);
});

/**
 * B-14(1) 「지난 시즌의 당신」 (state/pastPicks.js): a finale leaves on the
 * device the card its season picked last in each scene, and a NEW GAME+
 * season marks that card in the briefing's list and in the hand. Seeded as
 * the record a finished season would have written: `place` is the card's
 * place among the scene's authored cards, 1 first.
 */
const FIRST_CARDS = nodes[FIRST_SCENE].choices;
const FIRST_WILD = FIRST_CARDS.findIndex((choice) => choice.type === "reframe") + 1;
const FIRST_PICK = 2;

async function seedPastPicks(page, place, { print = null } = {}) {
  const picks = encodePicks(new Map([[FIRST_SCENE, FIRST_CARDS[place - 1].id]]));
  // A fingerprint the graph does not have: the record was written for other cards.
  if (print) for (const caseId of Object.keys(picks)) picks[caseId] = picks[caseId].replace(/^[^:]*/, print);
  const record = { v: 1, runId: "e2e-first-season", picks, before: {} };
  await page.addInitScript(
    ({ key, value }) => {
      if (sessionStorage.getItem("e2e-picks-seeded")) return;
      sessionStorage.setItem("e2e-picks-seeded", "1");
      localStorage.setItem(key, value);
    },
    { key: PAST_PICKS_KEY, value: JSON.stringify(record) },
  );
}

const handCard = (page, label) => page.locator(".gx-hand .gx-card").filter({ has: page.getByTestId("card-label").getByText(label, { exact: true }) });

test("B-14(1): a NEW GAME+ season marks the card the season before picked, in the briefing and in the hand", async ({ page }) => {
  const { label } = FIRST_CARDS[FIRST_PICK - 1];
  await seedFinishedSeason(page);
  await seedPastPicks(page, FIRST_PICK);
  const briefing = await startNewGamePlus(page);
  const mark = briefing.getByTestId("past-pick");
  await expect(mark).toHaveCount(1);
  await expect(mark).toBeVisible();
  const listed = briefing.getByTestId("briefing-card").filter({ has: page.getByTestId("past-pick") });
  await expect(listed).toContainText(label);
  // The name says it, and starts with what is shown (WCAG 2.5.3).
  await expect(listed).toHaveAccessibleName(/지난 시즌의 당신이 고른 카드/);
  await expect(briefing.getByTestId("past-pick-wild")).toHaveCount(0);
  // The tag is in the card's name and on the type's colours: axe finds nothing on the cards, contrast included.
  expect((await new AxeBuilder({ page }).include(".gx-comic-cards").analyze()).violations).toEqual([]);

  await dismissProtocolBreach(page);
  const card = handCard(page, label);
  await expect(card).toHaveCount(1);
  await expect(card.getByTestId("past-pick")).toBeVisible();
  await expect(page.locator(".gx-hand").getByTestId("past-pick")).toHaveCount(1);
  await expect(card).toHaveAccessibleName(/지난 시즌의 당신이 고른 카드/);
  expect((await new AxeBuilder({ page }).include(".gx-hand").analyze()).violations).toEqual([]);
  // The wild card was not the pick: its burn line is its own.
  await expect(page.locator(".gx-card-wild .gx-card-burn")).toHaveText("이 판을 다시 연다");
});

test("B-14(1): the wild card the season before picked says so in words, and has no tag over its name", async ({ page }) => {
  expect(FIRST_WILD).toBeGreaterThan(0);
  await seedFinishedSeason(page);
  await seedPastPicks(page, FIRST_WILD);
  const briefing = await startNewGamePlus(page);
  await expect(briefing.getByTestId("past-pick")).toHaveCount(0);
  const listed = briefing.getByTestId("briefing-card").filter({ has: page.getByTestId("wild-name") });
  await expect(listed.getByTestId("past-pick-wild")).toHaveCount(1);
  await expect(listed).toHaveAccessibleName(/판을 다시 짠다 ?지난 시즌의 당신이 고른 카드/);

  await dismissProtocolBreach(page);
  await expect(page.locator(".gx-hand").getByTestId("past-pick")).toHaveCount(0);
  await expect(page.locator(".gx-card-wild .gx-card-burn")).toHaveText("지난 시즌에도 다시 짰다");
  await expect(page.locator(".gx-card-wild").getByTestId("wild-name")).toHaveText("판을 다시 짠다");
});

test("B-14(1): a record written for other cards marks nothing", { tag: "@once" }, async ({ page }) => {
  await seedFinishedSeason(page);
  await seedPastPicks(page, FIRST_PICK, { print: "zzzzzz" });
  const briefing = await startNewGamePlus(page);
  await expect(briefing.getByTestId("briefing-card").first()).toBeVisible();
  await expect(page.getByTestId("past-pick")).toHaveCount(0);
  await expect(page.getByTestId("past-pick-wild")).toHaveCount(0);
});

test("B-14(1): a season that is not NEW GAME+ marks nothing, whatever the device kept", { tag: "@once" }, async ({ page }) => {
  await seedPastPicks(page, FIRST_PICK);
  await page.goto("/");
  await startFirstRun(page);
  await expect(page.locator(".gx-hand .gx-card").first()).toBeVisible();
  await expect(page.getByTestId("past-pick")).toHaveCount(0);
  await expect(page.locator(".gx-card-wild .gx-card-burn")).toHaveText("이 판을 다시 연다");
});

// 설계 ③(d): a mark only. The same table read again with the record gone shows the card's chips and burn as they were.
test("B-14(1): the marked card's chips and burn are the ones it has with no record", { tag: "@once" }, async ({ page }) => {
  const { label } = FIRST_CARDS[FIRST_PICK - 1];
  await seedFinishedSeason(page);
  await seedPastPicks(page, FIRST_PICK);
  await startNewGamePlus(page);
  await dismissProtocolBreach(page);
  const read = async () => {
    const card = handCard(page, label);
    await expect(card).toHaveCount(1);
    return [await card.locator(".gx-card-chips").textContent(), await card.locator(".gx-card-burn").textContent()];
  };
  await expect(handCard(page, label).getByTestId("past-pick")).toBeVisible();
  const marked = await read();

  await page.evaluate((key) => localStorage.removeItem(key), PAST_PICKS_KEY);
  // The run is saved: a reload opens it again on the same briefing and the same deal.
  await page.reload();
  await expect(page.getByTestId("scene-briefing")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  await dismissProtocolBreach(page);
  await expect(page.locator(".gx-hand .gx-card").first()).toBeVisible();
  await expect(page.getByTestId("past-pick")).toHaveCount(0);
  expect(await read()).toEqual(marked);
});

test.describe("B-14(1) on a phone held upright", () => {
  test.use({ hasTouch: true, isMobile: true });

  for (const size of [{ width: 360, height: 740 }, { width: 390, height: 844 }]) {
    test(`the tag fits beside the card's type and costs the hand no height at ${size.width}x${size.height}`, async ({ page }) => {
      await page.setViewportSize(size);
      const { label } = FIRST_CARDS[FIRST_PICK - 1];
      await seedFinishedSeason(page);
      await seedPastPicks(page, FIRST_PICK);
      const briefing = await startNewGamePlus(page);
      const apart = async (card) => {
        const tag = card.getByTestId("past-pick");
        const [type, mark, box] = await Promise.all([card.getByTestId("card-type").boundingBox(), tag.boundingBox(), card.boundingBox()]);
        expect(type && mark && box).toBeTruthy();
        expect(type.x + type.width, "the type's tag ends before the mark begins").toBeLessThanOrEqual(mark.x);
        expect(mark.x + mark.width, "and the mark stays on the card").toBeLessThanOrEqual(box.x + box.width + 1);
        // On a phone only 「지난 시즌」 is drawn; the rest is read out.
        await expect(tag).toHaveText("지난 시즌의 당신이 고른 카드");
        expect(await tag.evaluate((element) => element.querySelector("i").getBoundingClientRect().width)).toBe(0);
      };
      await apart(briefing.getByTestId("briefing-card").filter({ has: page.getByTestId("past-pick") }));

      await dismissProtocolBreach(page);
      await apart(handCard(page, label));
      const table = await measureTable(page);
      expect(table.lastCard, `last card ${table.lastCard - table.actionsTop}px under the action bar`).toBeLessThanOrEqual(table.actionsTop);
      expect(table.widest, "nothing is wider than the screen").toBeLessThanOrEqual(size.width + 1);
    });
  }
});

test("a second season's finale sets its ending beside the season before, and says the table's rules changed", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await seedSave(page, savedRunAt("final", "f_aftershock"));
  // After the save's seed, which clears the device first.
  await seedSeasonRecord(page);
  await page.goto("/");
  await resumeSavedRun(page);
  await completeCurrentCase(page);
  const comparison = page.getByTestId("season-comparison");
  await expect(comparison).toBeAttached({ timeout: TRANSITION_TIMEOUT_MS });
  await expect(comparison).toHaveText(/^지난 시즌(?: QUIET COVER · 이번 시즌 [A-Z ]+|과 같은 결말 QUIET COVER에 다시 닿았습니다) · 판 규칙이 바뀐 뒤의 첫 시즌$/);
  // The record counted this season once, and kept the one before for the line.
  const record = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), SEASON_RECORD_KEY);
  expect(record.seasons).toBe(2);
  expect(record.previous.endingLabel).toBe("QUIET COVER");
  expect(record.last.runId).toBe("e2e-seeded-run");
});

test("NEW GAME+ over a run that can be resumed asks first, and a no leaves the run alone", { tag: "@prod" }, async ({ page }) => {
  const run = {
    saveSchemaVersion: 2,
    runId: "e2e-ngplus-guard",
    playerName: "E2E",
    started: false,
    paused: true,
    currentCase: "case05",
    nodeId: "c5_voice",
    completedCases: ["case01", "case02", "case03", "case04"],
    discoveredClues: [],
    log: [{ nodeId: "c5_start", choiceId: "seed" }],
    pendingTelemetry: [],
    caseResults: {},
    playtestFeedback: {},
    resources: { time: 72, capital: 100, trust: 50, legitimacy: 50, humanCost: 0, fatigue: 10 },
    triggers: {},
    cognition: {},
  };
  await seedFinishedSeason(page, run);
  const asked = await dismissConfirms(page);
  await page.goto("/");
  await expect(page.getByTestId("resume-save")).toBeVisible();
  const button = page.getByRole("button", { name: "NEW GAME+ 시작" });

  await button.click();
  await expect.poll(() => asked.length).toBe(1);
  expect(asked[0]).toContain("NEW GAME+로 새로 시작할까요");
  // Answered no: the intro is still up and the run is as it was.
  await expect(page.getByTestId("resume-save")).toBeVisible();
  await expect(page.getByTestId("opening-burst")).toHaveCount(0);
  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem("trigger-prototype-v2")));
  expect(saved.runId).toBe("e2e-ngplus-guard");
  expect(saved.currentCase).toBe("case05");
  expect(saved.completedCases).toHaveLength(4);

  await acceptConfirms(page);
  await button.click();
  await expect(page.locator(".game-shell")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  expect(asked).toHaveLength(2);
  // The new run's save lands a moment after its table does.
  await expect
    .poll(async () => (await page.evaluate(() => JSON.parse(localStorage.getItem("trigger-prototype-v2") || "null")))?.currentCase, { timeout: TRANSITION_TIMEOUT_MS })
    .toBe(CASE_SEQUENCE[0]);
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("trigger-prototype-v2")));
  expect(saved.runId).not.toBe("e2e-ngplus-guard");
  expect(saved.currentCase).toBe(CASE_SEQUENCE[0]);
  expect(saved.completedCases).toEqual([]);
});

// A preference write goes through persist(), which materialises a full save
// when none exists. That save must not turn the hero into a resume button for
// a run that never happened.
test("a consent tick does not turn the hero into a resume button", { tag: "@prod" }, async ({ page }) => {
  await page.addInitScript(() => localStorage.clear());
  await page.goto("/");
  await openIntroDrawer(page, ".data-info-panel");
  const consentCheckbox = page.locator(".consent-box input");
  // The box starts ticked, so check() first was a press that pressed nothing
  // (and `force` hid that): the two writes are an untick and a tick.
  await expect(consentCheckbox).toBeChecked();
  await consentCheckbox.uncheck();
  await expect(consentCheckbox).not.toBeChecked();
  await consentCheckbox.check();
  await expect(consentCheckbox).toBeChecked();
  // The preference was written: there is a save, and it is not a run.
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("trigger-prototype-v2") || "null")?.dataConsent)).toBe(true);

  await page.reload();
  await expect(page.getByTestId("start-first-case")).toBeVisible();
  await expect(page.getByTestId("resume-save")).toHaveCount(0);
});

// The box is ticked on a first visit and lives in a closed drawer. The line by
// the start button is the only thing a person who never opens the drawer is
// told, so it has to be there exactly while records would be sent.
test("the start button says play records are sent, for as long as they are", { tag: "@prod" }, async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("critical-point-telemetry-url", "https://e2e.supabase.co");
    localStorage.setItem("critical-point-telemetry-key", "anon");
  });
  await page.goto("/");
  const line = page.locator(".intro-launch").getByTestId("consent-line");
  await expect(line).toBeVisible();
  await expect(line).toContainText("익명으로 보냅니다");
  await expect(line).toContainText("데이터 저장 안내");
  // Said without opening anything.
  await expect(page.locator(".data-info-panel")).toBeHidden();

  // The drawer's name in the line opens the drawer and brings the box to the screen.
  const consentCheckbox = page.locator(".consent-box input");
  await line.getByRole("link", { name: "데이터 저장 안내" }).click();
  await expect(page.locator(".data-info-panel")).toBeVisible();
  await expect(consentCheckbox).toBeInViewport();
  await expect(consentCheckbox).toBeChecked();
  await consentCheckbox.uncheck();
  await expect(page.getByTestId("consent-line")).toHaveCount(0);
  await consentCheckbox.check();
  await expect(line).toBeVisible();
});

test("a build with no backend does not say records are sent", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("start-first-case")).toBeVisible();
  await expect(page.getByTestId("consent-line")).toHaveCount(0);
});

test("representative branch choices advance without browser runtime errors", async ({ page }) => {
  // 23 to 40 seconds alone on the desktop this is written on and about 30 in
  // CI, against the 60-second default: it timed out whenever another run
  // shared the machine (three times on 2026-10-11, once on 2026-10-12).
  test.setTimeout(120_000);
  const runtimeErrors = [];
  page.on("pageerror", (error) => runtimeErrors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") runtimeErrors.push(`console: ${message.text()}`);
  });
  await page.addInitScript(() => localStorage.clear());

  const samples = [
    { caseId: "case01", nodeId: "accounting", choiceIndex: 3 },
    { caseId: "case02", nodeId: "c2_trace", choiceIndex: 1 },
    { caseId: "case03", nodeId: "c3_signal", choiceIndex: 2 },
    { caseId: "case04", nodeId: "c4_aftershock", choiceIndex: 0 },
    { caseId: "case05", nodeId: "c5_voice", choiceIndex: 0 },
    { caseId: "final", nodeId: "f_aftershock", choiceIndex: 2 },
  ];

  for (const { caseId, nodeId, choiceIndex } of samples) {
    const scene = nodes[nodeId];
    const choice = scene.choices[choiceIndex];
    await page.goto("/?debug=1");
    await startDebugNode(page, caseId, nodeId);
    await expect(page.locator(".game-shell")).toBeVisible();

    await dismissProtocolBreach(page);
    if (choice.type === "reframe") {
      await page.locator(".gx-card-wild").click();
      await cashStakedCard(page);
    } else {
      const fixedChoiceIndex = scene.choices
        .slice(0, choiceIndex + 1)
        .filter((candidate) => candidate.type !== "reframe").length - 1;
      await page.locator(".choices .choice").nth(fixedChoiceIndex).click();
      await expect(page.locator(".gx-card.selected")).toBeVisible();
      await cashStakedCard(page);
    }

    await expect(page.getByTestId("decision-next")).toBeVisible();
    await page.getByTestId("decision-next").click();
    await expect(page.locator(".game-shell, .result-page, .ending-reveal").first()).toBeVisible();
  }

  expect(runtimeErrors).toEqual([]);
});

test("debug jump opens case 05 scenes directly", async ({ page }) => {
  await page.goto("/?debug=1");
  await startDebugNode(page, "case05", "c5_voice");

  await expect(page.getByRole("heading", { name: "이름 없는 증언" })).toBeVisible();
  await chooseFirstAvailableChoice(page);
  await expect(page.getByRole("heading", { name: /말할 수 있는 조건|선의의 실패|책임의 모양/ })).toBeVisible();
});

/**
 * Whether a pointer at the middle of the control lands on the control. The
 * action bar is `position: fixed`, so its buttons are "inside the viewport"
 * whatever the page under them does; what can go wrong is something drawn over
 * them.
 */
const pointerLandsOn = (locator) =>
  locator.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return Boolean(hit && (hit === element || element.contains(hit)));
  });

test("mobile decision actions stay reachable without manual page scrolling", async ({ page }) => {
  await page.goto("/?debug=1");
  await startDebugNode(page, "case05", "c5_voice");
  await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
  await page.locator(".choices .choice").first().click();
  await expect(page.locator(".gx-card.selected")).toBeVisible();

  // The bar's own position proves nothing: it is fixed. The hand is what has
  // to be on the screen with it -- every card above the bar, nothing scrolled.
  const table = await measureTable(page);
  expect(table.lastCard, `last card ${table.lastCard - table.actionsTop}px under the action bar`).toBeLessThanOrEqual(table.actionsTop);
  expect(await page.evaluate(() => window.scrollY), "nothing was scrolled to get there").toBe(0);
  expect(await pointerLandsOn(page.getByTestId("commit-push")), "밀어붙인다 is not covered").toBe(true);
  expect(await pointerLandsOn(page.getByTestId("commit-confirm")), "확정 is not covered").toBe(true);

  const pushButton = page.getByTestId("commit-push");
  const pushBox = await pushButton.boundingBox();
  expect(pushBox).not.toBeNull();
  expect(pushBox.y + pushBox.height).toBeLessThanOrEqual(page.viewportSize().height + 2);

  const commitButton = page.getByTestId("commit-confirm");
  await expect(commitButton).toBeVisible();
  const commitBox = await commitButton.boundingBox();
  const viewport = page.viewportSize();
  expect(commitBox).not.toBeNull();
  expect(commitBox.y + commitBox.height).toBeLessThanOrEqual(viewport.height + 2);

  await commitButton.click();
  const nextButton = page.getByTestId("decision-next");
  await expect(nextButton).toBeVisible();
  const nextBox = await nextButton.boundingBox();
  expect(nextBox).not.toBeNull();
  expect(nextBox.y + nextBox.height).toBeLessThanOrEqual(viewport.height + 2);
  expect(await pointerLandsOn(nextButton), "the reveal's next button is not covered").toBe(true);
  const overflow = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);
});

// 판을 다시 짠다 buys a scene nobody else sees: the case's hidden route. It used
// to land on the shared branch detour, which the fixed choices could also reach,
// so the reward was invisible -- and it used to be gated on a typed sentence
// scoring three of four keyword buckets, which the player could not see either.
test("판을 다시 짠다 enters the case's hidden route", async ({ page }) => {
  await page.goto("/?debug=1");
  await startDebugNodeFromHelper(page, "case01", "payday", { navigate: false, resetStorage: false, expectGameShell: false, openTable: false });
  // The guide sends the player to "'판을 다시 짠다' 카드", and this scene's card
  // is labelled 세 안건을 한 표에 올리자고 한다: the name is on it, in the briefing's list
  // and on the table, and the English "WILD" that stood for it is gone.
  const listed = page.getByTestId("scene-briefing").getByTestId("briefing-card").last();
  await expect(listed.getByTestId("wild-name")).toHaveText("판을 다시 짠다");
  await expect(listed.locator("span").first(), "the card's own label is still the first thing on it").toHaveText(nodes.payday.choices.find((choice) => choice.type === "reframe").label);
  await dismissProtocolBreach(page);
  const wild = page.locator(".gx-card-wild");
  await expect(wild.getByTestId("wild-name")).toBeVisible();
  await expect(wild.getByTestId("wild-name")).toHaveText("판을 다시 짠다");
  await expect(wild.getByTestId("card-type")).toHaveCount(1);
  await expect(wild.locator(".gx-card-burn")).toHaveText("이 판을 다시 연다");
  await expect(wild.locator(".gx-card-chips")).toHaveText(/^\+\d+$/);
  await expect(wild).not.toContainText("WILD");
  await wild.click();
  await page.getByTestId("commit-confirm").click();
  await expect(page.getByTestId("decision-next")).toBeVisible();
  await page.getByTestId("decision-next").click();
  await expect
    .poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem("trigger-prototype-v2") || "null")?.nodeId))
    .toBe("c1_route_system");
});

// 사건 16's interlude is a dated record of five lines, and the fourth is the
// player's: the label of the card picked at the committee, as the run's log
// holds it. A run that never sat in that scene (here, one opened on the
// aftermath) is shown a line that is true of every route instead.
test("사건 16's interlude prints the card picked at the committee, or its fallback line", async ({ page }) => {
  test.setTimeout(180_000);
  const { text, fallback } = nextCaseSignals.case16.interlude;
  const cardAt = text.findIndex((line) => line.includes("{card}"));
  const picked = nodes.c16_final.choices[1].label;
  const lines = page.locator(".result-page .interlude-panel p");

  await page.goto("/?debug=1");
  await startDebugNode(page, "case16", "c16_final");
  // By its label: the hand is dealt shuffled, so a position is not a card.
  await page.locator(".choices .choice", { hasText: picked }).click();
  await cashStakedCard(page);
  await page.getByTestId("decision-next").click({ timeout: TRANSITION_TIMEOUT_MS });
  await expect(page.locator(".decision-reveal-backdrop")).toHaveCount(0, { timeout: TRANSITION_TIMEOUT_MS });
  await completeCurrentCase(page);
  await expect(page.locator(".result-page")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  await expect(lines).toHaveText(text.map((line) => line.replace("{card}", picked)));
  await expect(lines).toHaveCount(5);
  // The label of the entry the report's decision log prints for that scene.
  const logged = await page.evaluate(() => JSON.parse(localStorage.getItem("trigger-prototype-v2") || "null")?.log?.find((entry) => entry.nodeId === "c16_final")?.choice);
  expect(logged).toBe(picked);
  await expect(lines.nth(cardAt)).toHaveText(`12월 3일 — 당신이 고른 것: ${logged}.`);

  await startDebugNodeFromHelper(page, "case16", "c16_aftershock");
  await completeCurrentCase(page);
  await expect(page.locator(".result-page")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  await expect(lines).toHaveText(text.map((line) => (line.includes("{card}") ? fallback : line)));
  await expect(page.locator(".result-page .interlude-panel")).not.toContainText("당신이 고른 것");
});

// The action bar is `position: fixed`, so "the confirm button is inside the
// viewport" was true of any layout at all: this passed while the hand sat a
// screen and a half below the bar. What a phone on its side has to show is the
// last card above the bar with nothing scrolled, the rule priority 27 holds an
// upright phone to. 667x375 is an iPhone SE or 8; 844x390 an iPhone 14.
//
// The layout is for phones: it is behind `(pointer: coarse)`, because a laptop
// zoomed to 200% is this short too and is not a phone. So the phone tests run
// in a touch context on both projects, and say so before they measure.
const isPhoneOnItsSide = (page) =>
  page.evaluate(() => matchMedia("(max-height: 480px) and (orientation: landscape) and (pointer: coarse)").matches);

test.describe("a phone on its side", () => {
  test.use({ hasTouch: true, isMobile: true });

  for (const size of [{ width: 667, height: 375 }, { width: 844, height: 390 }]) {
    test(`a phone on its side keeps the whole decision on one screen at ${size.width}x${size.height}`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto("/?debug=1");
      await startDebugNode(page, "final", "f_start_owner");
      expect(await isPhoneOnItsSide(page), "the context is a touch screen on its side").toBe(true);
      await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
      await page.locator(".choices .choice:not(.gx-card-wild)").last().dispatchEvent("click");
      const layout = await page.evaluate(() => {
        const cards = [...document.querySelectorAll(".choices .choice")].map((card) => card.getBoundingClientRect().bottom);
        return {
          cards: cards.length,
          lastCard: Math.round(Math.max(...cards)),
          actionsTop: Math.round(document.querySelector(".gx-actions").getBoundingClientRect().top),
          pageHeight: document.documentElement.scrollHeight,
          pageWidth: document.documentElement.scrollWidth,
        };
      });
      expect(layout.cards).toBeGreaterThan(3);
      expect(layout.lastCard, `last card ${layout.lastCard - layout.actionsTop}px under the action bar`).toBeLessThanOrEqual(layout.actionsTop);
      expect(layout.pageHeight, "the table scrolls").toBeLessThanOrEqual(size.height + 2);
      expect(layout.pageWidth).toBeLessThanOrEqual(size.width + 1);
    });
  }

  // The table cuts the question and each card to two lines here, and the fold
  // that prints them whole was hidden with the lines the briefing already
  // said. It is on the speaker's line, and beside the question on a screen too
  // short to have one, so it costs no height: the table still does not scroll.
  for (const size of [{ width: 667, height: 375 }, { width: 640, height: 360 }]) {
    test(`a phone on its side can read the question and the cards whole at ${size.width}x${size.height}`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto("/?debug=1");
      await startDebugNode(page, "case02", "c2_trace");
      expect(await isPhoneOnItsSide(page), "the context is a touch screen on its side").toBe(true);
      await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
      const question = nodes.c2_trace.question ?? (await page.locator(".gx-question").textContent());
      const cut = await page.locator(".gx-question").evaluate((element) => element.scrollHeight > element.clientHeight + 1);
      expect(cut, "the longest question in the season does not fit two lines here").toBe(true);
      const fold = page.locator(".gx-brief > summary");
      await expect(fold).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollHeight), "the fold costs the table no height").toBeLessThanOrEqual(size.height + 2);
      expect(await pointerLandsOn(fold), "the fold is not covered").toBe(true);
      await fold.click();
      // The fold draws the question and the cards only once it is open, and it
      // learns that from the toggle event: read at the click, the list still
      // holds the case facts alone (main's Verify of 2026-10-08, both sizes).
      await expect.poll(() => page.locator(".gx-brief li").allTextContents()).toContain(question);
      const lines = await page.locator(".gx-brief li").allTextContents();
      // Each card is printed whole with its direction and its type's full name
      // after it: the card's own tag is the direction's word alone on a screen
      // this narrow (C-3), and the type is what 관점 전환 reads.
      const dealt = nodes.c2_trace.choices.filter((choice) => choice.type !== "reframe");
      for (const choice of dealt) {
        const printed = `: ${choice.label} (${getDirectionName(getLogicDirection(choice))} · ${easyCognitionLabels[getLogicType(choice)]})`;
        expect(lines.some((line) => line.endsWith(printed)), `the fold prints "${printed}"`).toBe(true);
      }
      const widest = await page.locator(".gx-brief li").evaluateAll((items) => items.filter((item) => item.scrollWidth > item.clientWidth + 1).length);
      expect(widest, "nothing in the fold is cut").toBe(0);
    });
  }
  test("landscape mobile keeps decision actions within the viewport", async ({ page }) => {
    await page.setViewportSize({ width: 667, height: 375 });
    await page.goto("/?debug=1");
    await startDebugNode(page, "case05", "c5_voice");
    expect(await isPhoneOnItsSide(page), "the context is a touch screen on its side").toBe(true);
    await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
    await page.locator(".choices .choice").first().click();
    // "Within the viewport" is true of a fixed bar on any layout. The hand has
    // to be above it, and the buttons have to be what a finger lands on.
    const table = await measureTable(page);
    expect(table.lastCard, `last card ${table.lastCard - table.actionsTop}px under the action bar`).toBeLessThanOrEqual(table.actionsTop);
    const commitButton = page.getByTestId("commit-confirm");
    await expect(commitButton).toBeVisible();
    const commitBox = await commitButton.boundingBox();
    expect(commitBox).not.toBeNull();
    expect(commitBox.y + commitBox.height).toBeLessThanOrEqual(375 + 2);
    expect(await pointerLandsOn(commitButton), "확정 is not covered").toBe(true);
    expect(await pointerLandsOn(page.getByTestId("commit-push")), "밀어붙인다 is not covered").toBe(true);
    await commitButton.click();
    const nextButton = page.getByTestId("decision-next");
    await expect(nextButton).toBeVisible();
    const nextBox = await nextButton.boundingBox();
    expect(nextBox).not.toBeNull();
    expect(nextBox.y + nextBox.height).toBeLessThanOrEqual(375 + 2);
    expect(await pointerLandsOn(nextButton), "the reveal's next button is not covered").toBe(true);
  });

  // The briefing's footer -- the hint, every card and 판 열기 -- was docked to
  // the bottom of the page at every size: 231px of a 375px screen here, which
  // left the story a strip to scroll through. On a short screen only 판 열기
  // stays docked, and the cards are where the page ends.
  test("a phone on its side reads the briefing above one docked button", async ({ page }) => {
    await page.setViewportSize({ width: 667, height: 375 });
    await startDebugNodeFromHelper(page, "final", "f_start_owner", { openTable: false });
    await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
    // Held first, so the reading clock does not open the table under the measurement.
    await page.getByTestId("reading-timer").click();
    await expect(page.getByTestId("reading-timer")).toHaveAttribute("aria-checked", "true");
    expect(await isPhoneOnItsSide(page), "the context is a touch screen on its side").toBe(true);
    const openButton = page.getByTestId("open-table");
    await expect(openButton).toBeVisible();
    const measure = () =>
      page.evaluate(() => {
        const sheet = document.querySelector(".gx-comic-page");
        const open = document.querySelector("[data-testid='open-table']").getBoundingClientRect();
        const cards = [...document.querySelectorAll("[data-testid='briefing-card']")].map((card) => card.getBoundingClientRect());
        return {
          pageHeight: sheet.clientHeight,
          openTop: Math.round(open.top),
          openBottom: Math.round(open.bottom),
          lastCardBottom: Math.round(Math.max(...cards.map((card) => card.bottom))),
          firstCardTop: Math.round(Math.min(...cards.map((card) => card.top))),
          atEnd: sheet.scrollTop + sheet.clientHeight >= sheet.scrollHeight - 1,
        };
      });
    const atTop = await measure();
    expect(atTop.openBottom, "판 열기 is on screen before any scrolling").toBeLessThanOrEqual(375);
    expect(atTop.openTop, "and what is docked leaves three quarters of the page to read").toBeGreaterThanOrEqual(atTop.pageHeight * 0.75);
    expect(atTop.firstCardTop, "the cards are not docked with it").toBeGreaterThan(375);
    expect(await pointerLandsOn(openButton), "판 열기 is not covered").toBe(true);
    await page.locator(".gx-comic-page").evaluate((sheet) => sheet.scrollTo(0, sheet.scrollHeight));
    const atEnd = await measure();
    expect(atEnd.atEnd).toBe(true);
    expect(atEnd.lastCardBottom, "the last card is above the docked button").toBeLessThanOrEqual(atEnd.openTop);
    expect(await pointerLandsOn(page.getByTestId("briefing-card").last()), "the last card can be pressed").toBe(true);
  });
});

// The briefing on a phone held upright. Its page is longer than the screen on
// every scene, and the room's drawing used to keep its whole height at the top
// of it: on a 360x740 phone the story began under the docked footer, so the
// first screen was a picture and no words. The picture gave way to a band, and
// since 2026-10-22 (D-13) it is drawn behind the page's title instead: what is
// left of its panel is the room's name and clock.
const measureBriefing = (page) =>
  page.evaluate(() => {
    const box = (selector) => document.querySelector(selector).getBoundingClientRect();
    const sheet = document.querySelector(".gx-comic-page");
    // Phones (briefing.css, every one since 2026-10-22) dock 판 열기 alone: the footer is
    // display: contents and has no box of its own, so there the dock is the button.
    const actions = document.querySelector(".gx-comic-actions");
    const dock = getComputedStyle(actions).display === "contents" ? document.querySelector("[data-testid='open-table']") : actions;
    const panels = [...document.querySelectorAll(".gx-comic-page .gx-panel")].map((panel) => panel.getBoundingClientRect().bottom);
    return {
      pictureHeight: Math.round(box(".gx-panel-splash").height),
      drawingHeight: Math.round(box(".gx-panel-splash .gx-plate").height),
      backdrop: (() => {
        const drawn = box(".gx-comic-top > .gx-plate-backdrop");
        const title = box(".gx-comic-top");
        return { height: Math.round(drawn.height), inside: drawn.top >= title.top - 1 && drawn.bottom <= title.bottom + 1 };
      })(),
      storyTop: Math.round(box(".gx-panel-story .gx-caption").top),
      lastPanelBottom: Math.round(Math.max(...panels)),
      dockTop: Math.round(dock.getBoundingClientRect().top),
      openBottom: Math.round(box("[data-testid='open-table']").bottom),
      scrollTop: Math.round(sheet.scrollTop),
      scrolls: sheet.scrollHeight > sheet.clientHeight + 1,
      pageWidth: document.documentElement.scrollWidth,
      focusInside: Boolean(document.activeElement?.closest(".gx-comic-page")),
    };
  });

async function openHeldBriefing(page, caseId, nodeId) {
  await startDebugNodeFromHelper(page, caseId, nodeId, { openTable: false });
  await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
  // Held first, so the reading clock does not open the table under the measurement.
  await page.getByTestId("reading-timer").click();
  await expect(page.getByTestId("reading-timer")).toHaveAttribute("aria-checked", "true");
  // The panels pop in one after another; measured before they land, a box is
  // read mid-scale.
  await waitForEntrance(page.getByTestId("scene-briefing"));
}

test.describe("a phone held upright", () => {
  test.use({ hasTouch: true, isMobile: true });

  for (const size of [{ width: 390, height: 844 }, { width: 360, height: 740 }]) {
    test(`a long briefing gives up the picture's height and keeps 판 열기 on screen at ${size.width}x${size.height}`, async ({ page }) => {
      await page.setViewportSize(size);
      // The longest story in the season.
      await openHeldBriefing(page, "case45", "c45_stories");
      const openButton = page.getByTestId("open-table");
      const atTop = await measureBriefing(page);
      expect(atTop.scrolls, "the page is longer than the screen, and scrolls").toBe(true);
      expect(atTop.drawingHeight, "the room is not drawn in a band of its own").toBe(0);
      expect(atTop.backdrop.height, "it is drawn behind the title").toBeGreaterThan(40);
      expect(atTop.backdrop.inside, "and no further down than the title goes").toBe(true);
      expect(atTop.pictureHeight, "its panel is the room's name and clock").toBeLessThanOrEqual(100);
      expect(atTop.storyTop, "the story begins above the docked footer").toBeLessThan(atTop.dockTop);
      expect(atTop.openBottom, "판 열기 is on screen before any scrolling").toBeLessThanOrEqual(size.height);
      expect(await pointerLandsOn(openButton), "판 열기 is not covered").toBe(true);
      expect(atTop.pageWidth, "nothing is wider than the screen").toBeLessThanOrEqual(size.width + 1);

      // The page is what scrolls, and it is the dialog that holds focus: a
      // keyboard moves it without a pointer.
      expect(atTop.focusInside, "focus is inside the page").toBe(true);
      await page.keyboard.press("PageDown");
      await expect.poll(async () => (await measureBriefing(page)).scrollTop, "PageDown scrolls the story").toBeGreaterThan(100);
      expect((await measureBriefing(page)).openBottom, "판 열기 stays docked while the story scrolls").toBeLessThanOrEqual(size.height);

      await page.locator(".gx-comic-page").evaluate((sheet) => sheet.scrollTo(0, sheet.scrollHeight));
      await expect.poll(async () => (await measureBriefing(page)).lastPanelBottom, "the last panel ends above the docked footer").toBeLessThanOrEqual((await measureBriefing(page)).dockTop);
      await clickThroughMotion(openButton, "판 열기 at the end of the page");
      await expect(page.getByTestId("scene-briefing")).toHaveCount(0);
    });
  }

  test("a briefing that fits its screen keeps the whole picture", async ({ page }) => {
    // The shortest story in the season, on a window one pixel wider than a
    // phone: the room is drawn whole in its panel there (a phone draws it
    // behind the title, D-13). 1500 tall since RULES_MARK 8: G23's opening
    // stake panel (사건 08~42) made 사건 08's page 65px longer than 1400.
    await page.setViewportSize({ width: 701, height: 1500 });
    await openHeldBriefing(page, "case08", "c8_clerks_reaction");
    const fits = await measureBriefing(page);
    expect(fits.scrolls, "the page fits the screen").toBe(false);
    expect(fits.drawingHeight, "the drawing is in its panel").toBeGreaterThan(80);
    expect(fits.pictureHeight, "the drawing is shown whole").toBeGreaterThanOrEqual(fits.drawingHeight);
    expect(fits.backdrop.height, "and not behind the title as well").toBe(0);
    expect(fits.openBottom, "판 열기 is on screen").toBeLessThanOrEqual(1500);
  });

  // The band holds two things pinned in it: the room's name and clock in a
  // caption at the top left, and the scene's sound at the bottom right. Neither
  // knows where the other ends. The sound was drawn last and 38px tall, so over
  // a caption that runs long it sat on the clock's line: 12 of the season's
  // 1,129 scenes at 390px and 87 at 360px, the worst by 32px (the three below
  // are among them). The caption is drawn over the sound now, and the sound is
  // smaller on a phone. Since 2026-11-02 (plate-story, D) the sound is
  // lettered beside its source inside ScenePlate, and a phone (<= 700px), which
  // draws the room behind the title, does not letter it at all: it is either
  // not in the page or not displayed, so it can sit on no line of the caption.
  const measureBand = (page) =>
    page.evaluate(() => {
      const caption = document.querySelector(".gx-caption-place");
      const sound = document.querySelector(".gx-sfx");
      const shown = Boolean(sound) && getComputedStyle(sound).display !== "none";
      const word = shown ? sound.getBoundingClientRect() : null;
      const band = document.querySelector(".gx-panel-splash").getBoundingClientRect();
      // The lines as they are printed, not the caption's box: a text node's
      // own rectangles, one to a line.
      const lines = [...caption.querySelectorAll("b, span")].flatMap((part) => {
        const range = document.createRange();
        range.selectNodeContents(part.firstChild);
        return [...range.getClientRects()];
      });
      const under = word ? lines.map((line) => Math.min(Math.min(line.right, word.right) - Math.max(line.left, word.left), Math.min(line.bottom, word.bottom) - Math.max(line.top, word.top))) : [0];
      return {
        shown,
        word: sound?.textContent ?? "",
        lines: lines.length,
        // Positive when a line of the caption and the sound share pixels.
        shared: Math.round(Math.max(...under) * 10) / 10,
        captionOnTop: !shown || Number(getComputedStyle(caption).zIndex) > Number(getComputedStyle(sound).zIndex),
        lastLineBelowBand: Math.round((Math.max(...lines.map((line) => line.bottom)) - band.bottom) * 10) / 10,
        bandHeight: Math.round(band.height),
      };
    });

  for (const size of [{ width: 360, height: 740 }, { width: 390, height: 844 }]) {
    test(`the sound in the picture band stays off the caption's lines at ${size.width}x${size.height}`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.setViewportSize(size);
      const expectClear = async (where) => {
        const band = await measureBand(page);
        expect(band.lines, `${where}: the caption prints the room and the clock`).toBeGreaterThanOrEqual(2);
        expect(band.bandHeight, `${where}: the picture is the cropped band`).toBeLessThanOrEqual(100);
        expect(band.shown, `${where}: a phone letters no sound in the band`).toBe(false);
        expect(band.shared, `${where}: "${band.word}" shares ${band.shared}px with a line of the caption`).toBeLessThanOrEqual(0.5);
        expect(band.captionOnTop, `${where}: where their boxes meet, the caption is the one drawn on top`).toBe(true);
        expect(band.lastLineBelowBand, `${where}: the caption's last line is inside the band`).toBeLessThanOrEqual(0);
        return band;
      };
      // The longest calm sound over the longest captions.
      for (const [caseId, nodeId] of [["case46", "c46_cage"], ["case24", "c24_final"], ["case18", "c18_evidence_turn"]]) {
        await openHeldBriefing(page, caseId, nodeId);
        await expectClear(`${nodeId} @ ${size.width}x${size.height}`);
      }
      await openHeldBriefing(page, "prologue05", "p5_basement");
      const dealBoard = async (mutations) => {
        const save = await page.evaluate(() => JSON.parse(localStorage.getItem("trigger-prototype-v2")));
        // Written from a static page: leaving the table saves its live state on the way out.
        await page.goto("/profile.jpg");
        save.dynamics = { ...(save.dynamics ?? {}), schema: { ...(save.dynamics?.schema ?? {}), mutations }, openSeed: null };
        await page.evaluate((value) => localStorage.setItem("trigger-prototype-v2", JSON.stringify(value)), save);
        await page.goto("/?debug=1");
      };
      // A board that carries a reward is not a broken one. OVERCLOCK used to
      // draw the red panel and the slam; it is told as a rule in force.
      await dealBoard(["overclock"]);
      await expect(page.getByTestId("carried-rules")).toContainText("OVERCLOCK", { timeout: TRANSITION_TIMEOUT_MS });
      await expect(page.getByTestId("protocol-breach")).toHaveCount(0);
      await expect(page.locator(".gx-comic-page")).not.toHaveClass(/is-broken/);
      await expect(page.locator(".gx-sfx:visible")).toHaveCount(0);
      // A board the last decision broke slams instead, with a mark after it.
      await dealBoard(["aftershock"]);
      await expect(page.getByTestId("protocol-breach")).toContainText("AFTERSHOCK", { timeout: TRANSITION_TIMEOUT_MS });
      await expect(page.getByTestId("carried-rules")).toHaveCount(0);
      await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
      await page.getByTestId("reading-timer").click();
      await expect(page.getByTestId("reading-timer")).toHaveAttribute("aria-checked", "true");
      await waitForEntrance(page.getByTestId("scene-briefing"));
      await expectClear(`p5_basement on a broken board @ ${size.width}x${size.height}`);
      await expect(page.locator(".gx-comic-page"), "a broken board is drawn broken").toHaveClass(/is-broken/);
    });
  }

  // The two music buttons are fixed to the top right of every screen, and each
  // screen keeps that corner clear for them. With their labels they were up to
  // 195px wide on a phone -- more than half of a 360px screen -- and the
  // ending's header ran under them. On a phone they are icons now, 80px.
  //
  // Read as the screen lands and again with the page at its top: the ending
  // arrives a little way down its page. A line of text counts where it is
  // printed, so a line cut short by its box counts only up to the cut.
  const textUnderMusic = (page) =>
    page.evaluate(() => {
      const buttons = [...document.querySelectorAll(".music-controls button")]
        .map((button) => ({ button, box: button.getBoundingClientRect() }))
        .filter(({ button, box }) => {
          if (box.width === 0) return false;
          // A layer over the controls (the briefing page) hides them; nothing is under a button nobody sees.
          const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
          return Boolean(hit && button.contains(hit));
        });
      const found = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent.trim() || node.parentElement.closest(".music-controls, .debug-overlay, .sr-only")) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const line of range.getClientRects()) {
          for (const { box } of buttons) {
            if (Math.min(line.right, box.right) - Math.max(line.left, box.left) <= 0.5 || Math.min(line.bottom, box.bottom) - Math.max(line.top, box.top) <= 0.5) continue;
            // What is left of the line once every box that clips it has, and whether anything shows it.
            const shown = { left: line.left, right: line.right, top: line.top, bottom: line.bottom };
            let seen = true;
            for (let element = node.parentElement; element && element !== document.documentElement; element = element.parentElement) {
              const style = getComputedStyle(element);
              if (style.visibility === "hidden" || Number(style.opacity) === 0) seen = false;
              if (style.overflowX === "visible" && style.overflowY === "visible") continue;
              const clip = element.getBoundingClientRect();
              shown.left = Math.max(shown.left, clip.left);
              shown.right = Math.min(shown.right, clip.right);
              shown.top = Math.max(shown.top, clip.top);
              shown.bottom = Math.min(shown.bottom, clip.bottom);
            }
            const across = Math.min(shown.right, box.right) - Math.max(shown.left, box.left);
            const down = Math.min(shown.bottom, box.bottom) - Math.max(shown.top, box.top);
            if (seen && across > 0.5 && down > 0.5) found.push(`"${node.textContent.trim().slice(0, 24)}" by ${Math.round(across)}x${Math.round(down)}px`);
          }
        }
      }
      return { buttons: buttons.length, found: [...new Set(found)] };
    });

  test("the music buttons stand on no line of text on a phone, on any screen", async ({ page }) => {
    test.setTimeout(240_000);
    const SIZES = [{ width: 360, height: 740 }, { width: 390, height: 844 }];
    const covered = [];
    const read = async (screen, { asLanded = false } = {}) => {
      for (const size of SIZES) {
        await page.setViewportSize(size);
        for (const top of asLanded ? [false, true] : [true]) {
          if (top) await page.evaluate(() => window.scrollTo(0, 0));
          const under = await textUnderMusic(page);
          // Off the table the pills scroll with the page (문제 3 (1)): a screen
          // that lands scrolled down may have left them above it.
          if (top || screen === "table") expect(under.buttons, `${screen} @ ${size.width}x${size.height}: a music button is on the screen`).toBeGreaterThan(0);
          covered.push(...under.found.map((line) => `${screen} @ ${size.width}x${size.height}${top ? "" : ", as it lands"}: ${line}`));
        }
      }
    };

    await page.setViewportSize(SIZES[0]);
    await page.goto("/");
    await expect(page.getByTestId("start-first-case")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
    await read("intro");
    await page.getByRole("button", { name: "랭킹" }).first().click();
    await expect(page.locator(".ranking-page")).toBeVisible();
    await read("ranking");
    await page.goto("/");
    await page.getByRole("button", { name: "게시판" }).first().click();
    await expect(page.locator(".board-page")).toBeVisible();
    await read("board");

    await startDebugNodeFromHelper(page, "case01", "c1_aftershock");
    await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
    await expect(page.getByTestId("commit-push")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
    await read("table");
    await completeCurrentCase(page);
    await expect(page.locator(".result-page")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
    await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
    await read("사건 01 result");

    await startDebugNodeFromHelper(page, "final", "f_aftershock");
    await completeCurrentCase(page);
    const ending = page.locator(".ending-sequence");
    await expect(ending).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
    await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
    // Every twist of the first step, then the quiet line, the message and the opened record.
    for (let press = 0; press < 8 && (await ending.evaluate((section) => section.classList.contains("ending-step-0"))); press += 1) {
      const said = await ending.innerText();
      await read("ending step 0", { asLanded: true });
      await ending.locator("button").first().click();
      // The next twist, or the next step, is a new screen of words.
      await expect.poll(() => ending.innerText(), { timeout: TRANSITION_TIMEOUT_MS }).not.toBe(said);
    }
    await expect(page.locator(".ending-step-1")).toBeVisible();
    await read("ending step 1", { asLanded: true });
    // The way on is there once the quiet line has been held.
    await page.getByTestId("ending-next").click({ timeout: TRANSITION_TIMEOUT_MS });
    await expect(page.locator(".ending-step-2")).toBeVisible();
    await read("ending step 2", { asLanded: true });
    await page.locator(".ending-step-2 button").click();
    await expect(page.locator(".ending-step-3")).toBeVisible();
    await expect(page.locator(".ending-step-3 .ending-coda")).toBeVisible();
    await read("ending step 3", { asLanded: true });

    expect(covered, covered.join("\n")).toEqual([]);
  });
});

// A summary cut at three lines is carried whole by the card's tooltip, and a
// touch screen never shows one. 390px fits about sixty of a summary's 55 to
// 185 characters in three lines.
test.describe("a touch screen", () => {
  test.use({ hasTouch: true, isMobile: true });

  test("every roadmap card prints its whole summary where nothing hovers", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(page.locator(".case-roadmap .case-card").first()).toBeAttached();
    expect(await page.evaluate(() => matchMedia("(hover: none)").matches), "the context cannot hover").toBe(true);
    const summaries = await page.locator(".case-roadmap .case-card").evaluateAll((cards) =>
      cards.map((card) => {
        const summary = card.querySelector("p");
        return { state: card.className, cut: summary.scrollHeight > summary.clientHeight + 1 };
      }),
    );
    expect(summaries.length).toBeGreaterThan(50);
    expect(summaries.some((summary) => summary.state.includes("locked-case")), "the roadmap has locked cards").toBe(true);
    expect(summaries.filter((summary) => summary.cut)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), "the rail does not widen the page").toBeLessThanOrEqual(391);
  });
});

// The same short, wide window with a mouse: a laptop at 1366x660 zoomed to
// 200% reports 683x330. It used to be given the phone's table, laid out for a
// thumb.
test.describe("a laptop zoomed to 200%", () => {
  test.use({ hasTouch: false, isMobile: false });

  test("a short wide window with a mouse keeps the desktop table", async ({ page }) => {
    await page.setViewportSize({ width: 683, height: 330 });
    await page.goto("/?debug=1");
    await startDebugNode(page, "final", "f_start_owner");
    await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
    const seen = await page.evaluate(() => {
      return {
        short: matchMedia("(max-height: 480px) and (orientation: landscape)").matches,
        coarse: matchMedia("(pointer: coarse)").matches,
        shellMaxWidth: getComputedStyle(document.querySelector(".game-shell")).getPropertyValue("--gx-maxw").trim(),
      };
    });
    expect(seen.short, "the window is as short as a phone on its side").toBe(true);
    expect(seen.coarse, "and is not a touch screen").toBe(false);
    // What the phone's layout does to the shell has not been done.
    expect(seen.shellMaxWidth, "the shell is not stretched to the phone's full width").not.toBe("100vw");
  });
});

test("final ending sequence reveals twists, accepts a handoff note, and unlocks the report", async ({ page }) => {
  test.setTimeout(60_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?debug=1");
  await startDebugNode(page, "final", "f_aftershock");
  await completeCurrentCase(page);

  await expect(page.locator(".ending-sequence")).toBeVisible();
  await expect(page.locator(".result-page.final-report-locked")).toBeVisible();
  // Each step takes the pressed button away with the block it was in. Focus
  // goes to where the next one starts, never to <body>.
  await expect(page.locator(".ending-sequence h1")).toBeFocused();
  for (let index = 0; index < 3; index += 1) {
    await page.locator(".ending-sequence button").click();
  }

  await expect(page.locator(".ending-step-1")).toBeVisible();
  await expect(page.locator(".ending-quiet-line")).toBeVisible();
  await expect(page.locator(".ending-quiet-beat button")).toBeFocused();
  // Reduced motion drops the eight-second hold, so there is no skip control
  // here: the button under the quiet line is already the way on. The hold and
  // its skip are played in the ranking test below, which runs with motion.
  await expect(page.locator(".ending-quiet-skip")).toHaveCount(0);
  await expect(page.getByTestId("ending-next")).toBeVisible();
  await page.getByTestId("ending-next").click();
  await expect(page.locator(".ending-step-2 textarea")).toBeVisible();
  await expect(page.locator(".ending-step-2 textarea")).toBeFocused();
  await page.locator(".ending-step-2 textarea").fill("다음 사람은 기록보다 먼저 조건을 확인하세요.");
  await page.locator(".ending-step-2 button").click();

  await expect(page.locator(".ending-step-3")).toBeVisible();
  await expect(page.locator(".result-page.final-report-locked")).toHaveCount(0);
  // The ending's title, first on the report since 2026-10-22 (D-10); the profile and rank follow the story.
  await expect(page.locator(".result-page > .outcome-panel h2")).toBeFocused();
  // The sequence's own region: the result card's buttons bring a second one.
  await expect(page.locator(".ending-sequence > [role='status']")).toContainText("기록이 열렸습니다");
  await expect
    .poll(async () => page.evaluate(() => localStorage.getItem("critical-point-next-participant-message")))
    .toBe("다음 사람은 기록보다 먼저 조건을 확인하세요.");
});

/**
 * Where the season stands against SYSTEM COLLAPSE, on every case's report
 * (`createSeasonStandingReadout`, src/viewModels/reportViewModels.js), and the
 * cases a collapse offers to play again. The unit tests hold the sentences;
 * these are a returning player's save, with cases already closed on a known
 * harm, played to its report.
 */
const HARM_GATE = ENDING_GATES.collapseHarmPerCase;

const STANDING_MARKS = { clear: "○", near: "▲", over: "■" };

const SEED_RESOURCES = { time: 72, capital: 100, trust: 50, legitimacy: 50, humanCost: 0, fatigue: 10 };

// Windows a seeded case cashed, so one bust on the scene played here is a few percent of the season and not all of it.
const SEED_CASHES = 8;

/** A closed case's summary as the game writes one, closed on `harm` with no window busted. */
function closedOnHarm(caseId, harm) {
  const summary = createCaseSummary({}, {}, [{ caseId }], { resources: { ...SEED_RESOURCES, humanCost: harm }, schemaVersion: 2 });
  return { ...summary, pushRecord: { ...summary.pushRecord, busts: 0, cashes: SEED_CASHES } };
}

/** One decimal, cut and not rounded: 19.96 a case is 19.9. */
const cutToTenth = (total, cases) => Math.floor((total * 10) / cases) / 10;

const roundToTenth = (total, cases) => Math.round((total * 10) / cases) / 10;

/** A season's harm over `cases` whose mean is inside the band and reads differently cut than rounded. */
function harmTotalFor({ low, high }, cases) {
  for (let total = Math.ceil(low * cases) + 1; total < high * cases - 1; total += 1) {
    if (cutToTenth(total, cases) !== roundToTenth(total, cases)) return total;
  }
  throw new Error(`no season total between ${low} and ${high} a case over ${cases} cases tells a cut from a rounding`);
}

/** What the save a report was drawn from says the line prints: the gate's own sums, read off the summaries. */
function standingOf(save) {
  const summaries = Object.values(save?.caseResults ?? {}).filter(Boolean);
  const sumOf = (read) => summaries.reduce((sum, summary) => sum + (Number(read(summary)) || 0), 0);
  const cases = Math.max(1, summaries.length);
  const total = Math.max(sumOf((summary) => summary.finalHumanCost), Number(save?.resources?.humanCost) || 0);
  const busts = sumOf((summary) => summary.pushRecord?.busts);
  const windows = busts + sumOf((summary) => summary.pushRecord?.cashes);
  const mean = total / cases;
  return {
    cases,
    mean,
    perCase: cutToTenth(total, cases),
    rounded: roundToTenth(total, cases),
    bustRate: windows > 0 ? busts / windows : 0,
    bustPercent: windows > 0 ? Math.floor((busts * 100) / windows) : 0,
    // The harm route's level. The seeds keep busts far under their own gate, so it is the season's.
    level: mean >= HARM_GATE ? "over" : mean >= HARM_GATE * SEASON_STANDING_NEAR - 1e-9 ? "near" : "clear",
  };
}

/** The save once the case that just closed is in it. */
async function readClosedSave(page, caseId) {
  await expect
    .poll(async () => Boolean((await readJsonStorage(page, TEST_STORAGE_KEYS.save))?.caseResults?.[caseId]), { message: `${caseId} is in the save` })
    .toBe(true);
  return readJsonStorage(page, TEST_STORAGE_KEYS.save);
}

for (const band of [
  // 12 under the old gate of 20; it follows the gate (13 from RULES_MARK 13, G47) so the band is never empty.
  { level: "clear", low: HARM_GATE * SEASON_STANDING_NEAR - 4, high: HARM_GATE * SEASON_STANDING_NEAR },
  { level: "near", low: HARM_GATE * SEASON_STANDING_NEAR + 1, high: HARM_GATE },
  { level: "over", low: HARM_GATE + 1, high: HARM_GATE + 10 },
]) {
  test(`the report of a case says where the season stands against collapse: ${band.level}`, async ({ page }) => {
    test.setTimeout(120_000);
    // 사건 01's last scene: none of its cards moves the harm, so the case closes on what the seed gave it, none.
    const closing = "case01";
    const closedBefore = CASE_SEQUENCE.slice(0, CASE_SEQUENCE.indexOf(closing));
    const cases = closedBefore.length + 1;
    const total = harmTotalFor(band, cases);
    const share = Math.floor(total / closedBefore.length);
    const caseResults = Object.fromEntries(
      closedBefore.map((caseId, index) => [caseId, closedOnHarm(caseId, share + (index < total % closedBefore.length ? 1 : 0))]),
    );
    await seedSave(page, savedRunAt(closing, "c1_aftershock", { caseResults }));
    await page.goto("/");
    await resumeSavedRun(page);
    await completeCurrentCase(page);
    const decisionNext = page.getByTestId("decision-next");
    if (await decisionNext.isVisible()) await decisionNext.click();
    await expect(page.locator(".decision-reveal-backdrop")).toHaveCount(0, { timeout: TRANSITION_TIMEOUT_MS });
    await expect(page.locator(".result-page")).toBeVisible();

    // The numbers are read off the save the report was drawn from, the case played here included.
    const standing = standingOf(await readClosedSave(page, closing));
    expect(standing.cases, "the seeded cases and the one that closed").toBe(cases);
    expect(standing.level, `the seed still stands ${band.level}: ${standing.mean} a case against ${HARM_GATE}`).toBe(band.level);
    expect(standing.bustRate, "busts are far from their own gate, so the level is the harm's").toBeLessThan(ENDING_GATES.collapseBustRate * SEASON_STANDING_NEAR);

    const line = page.locator(".outcome-panel").getByTestId("season-standing");
    await expect(line).toHaveCount(1);
    await expect(line).toBeVisible();
    // The level without its colour: a class, a shape and a word.
    await expect(line).toHaveClass(new RegExp(`(^|\\s)${band.level}(\\s|$)`));
    await expect(line.locator("b")).toContainText(STANDING_MARKS[band.level]);
    await expect(line.locator("b")).toContainText("붕괴선");

    const text = (await line.textContent()) ?? "";
    const numbers = text.match(/\d+(?:\.\d+)?/g) ?? [];
    expect(numbers, `the mean, cut to one decimal, in "${text}"`).toContain(String(standing.perCase));
    expect(numbers, `the gate in "${text}"`).toContain(String(HARM_GATE));
    expect(text, "the share of windows that bust, cut to a whole percent").toMatch(new RegExp(`(?<![\\d.])${standing.bustPercent}%`));
    if (standing.rounded !== standing.perCase) {
      expect(numbers, `the mean is cut, not rounded up to ${standing.rounded}`).not.toContain(String(standing.rounded));
    }
  });
}

/** From a seeded save on the finale's last scene to its open record, with 전체 기록 unfolded. */
async function openSeededFinaleArchive(page, overrides) {
  // Reduced motion drops the ending's eight-second hold.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await seedSave(page, savedRunAt("final", "f_aftershock", overrides));
  await page.goto("/");
  await resumeSavedRun(page);
  await completeCurrentCase(page);
  const ending = page.locator(".ending-sequence");
  await expect(ending).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  for (let twist = 0; twist < 3; twist += 1) {
    await expect(ending).toHaveClass(/ending-step-0/);
    await ending.locator("button").click();
  }
  await expect(page.locator(".ending-step-1")).toBeVisible();
  await page.getByTestId("ending-next").click();
  await expect(page.locator(".ending-step-2")).toBeVisible();
  await page.locator(".ending-step-2 button").click();
  await expect(page.locator(".ending-step-3")).toBeVisible();
  await page.locator("details.report-archive > summary").click();
  await expect(page.locator(".report-archive-body")).toBeVisible();
}

/** The closed cases a collapse lists, read off the save: most harm first, ties in season order, three at most, none that closed on no harm. */
function worstHarmCases(save) {
  const seasonOrder = (caseId) => (CASE_SEQUENCE.includes(caseId) ? CASE_SEQUENCE.indexOf(caseId) : CASE_SEQUENCE.length);
  return Object.entries(save?.caseResults ?? {})
    .filter(([, summary]) => Boolean(summary))
    .map(([caseId, summary]) => ({ caseId, harm: Number(summary.finalHumanCost) || 0 }))
    .filter((entry) => entry.harm > 0)
    .sort((a, b) => b.harm - a.harm || seasonOrder(a.caseId) - seasonOrder(b.caseId))
    .slice(0, 3)
    .map((entry) => ({ ...entry, label: seasonCasesBase.find((caseItem) => caseItem.id === entry.caseId)?.label }))
    .filter((entry) => entry.label);
}

// Five closed cases, written out of order: two tie on the most harm, and 사건 04 and 사건 02 are left off the list.
const HARM_SEED = { case07: 60, case05: 90, case02: 40, case03: 90, case04: 10 };

const harmSeededCases = () => Object.fromEntries(Object.entries(HARM_SEED).map(([caseId, harm]) => [caseId, closedOnHarm(caseId, harm)]));

// 12-01 phone test: a season's record ran off the right edge of a phone (the
// archive's one column grew to its widest panel), and CONSEQUENCE CHAIN was the
// same sentence thirty times over.
test("a full season's record fits a 360px phone, and its consequence chain names the last three cases", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 360, height: 740 });
  const closed = CASE_SEQUENCE.slice(0, 30).map((caseId) => [caseId, { ...closedOnHarm(caseId, 10), outcomeChoiceId: `${caseId}_kept` }]);
  await openSeededFinaleArchive(page, { caseResults: Object.fromEntries(closed) });
  const chain = page.locator(".delayed-consequence-strip");
  await expect(chain.locator("li")).toHaveCount(3);
  // The thirty seeded, and the finale if it kept a choice too: the last three by name, the rest counted.
  const named = await chain.locator("li").allTextContents();
  expect(named.some((line) => line.includes(`CASE ${caseDisplayCode(closed.at(-1)[0])}`)), named.join(" / ")).toBe(true);
  await expect(chain.locator("p")).toHaveText(/\b2[78]\b/);
  // A route map ten stops long: its track scrolls on its own, the archive stays the phone's width.
  await page.evaluate(() => {
    const track = document.querySelector(".route-atlas-track");
    for (let copy = 0; copy < 9; copy += 1) track.append(track.firstElementChild.cloneNode(true));
  });
  const fit = await page.evaluate(() => {
    const archive = document.querySelector(".report-archive").getBoundingClientRect();
    const past = [...document.querySelectorAll(".report-archive-body > *")].map((child) => child.getBoundingClientRect().right - archive.right);
    return { page: document.documentElement.scrollWidth - innerWidth, panel: Math.max(...past) };
  });
  expect(fit.page, "the page does not scroll sideways").toBeLessThanOrEqual(0);
  expect(fit.panel, "no panel runs past the archive").toBeLessThanOrEqual(0);
});

for (const season of [
  // The finale closes on next to no harm: the three are other cases, and opening one of them throws nothing away.
  { title: "three earlier cases, opened without a question", overrides: {}, listed: ["case03", "case05", "case07"], replay: "case03", asks: false },
  // The finale closes on the most harm of all: it is on the list, and opening the case that just closed asks first.
  { title: "the finale among them, opened after a question", overrides: { resources: { ...SEED_RESOURCES, humanCost: 96 } }, replay: "final", asks: true },
]) {
  test(`a collapse offers its most harmful cases to play again: ${season.title}`, async ({ page }) => {
    test.setTimeout(120_000);
    const asked = await acceptConfirms(page);
    await openSeededFinaleArchive(page, { caseResults: harmSeededCases(), ...season.overrides });
    await expect(page.locator(".ending-variant-panel.failure"), "the season collapsed").toHaveCount(1);
    await expect(page.locator(".outcome-panel").getByTestId("season-standing")).toHaveClass(/(^|\s)over(\s|$)/);

    const save = await readClosedSave(page, "final");
    const worst = worstHarmCases(save);
    expect(worst.length, "three cases are listed").toBe(3);
    if (season.listed) expect(worst.map((entry) => entry.caseId), "the seeded worst three, the tie in season order").toEqual(season.listed);
    expect(worst.map((entry) => entry.caseId), `${season.replay} is on the list`).toContain(season.replay);

    const panel = page.locator(".failure-objectives");
    await expect(panel).toBeVisible();
    // 복구 루트 시작 reopened the finale whatever had gone wrong; it is gone from the page.
    await expect(page.getByRole("button", { name: "복구 루트 시작" })).toHaveCount(0);
    await expect(panel).not.toContainText("복구 루트");
    // Every button of the panel is one of the listed cases, in the list's order, by its name and the harm it closed on.
    const buttons = panel.locator("button");
    await expect(buttons).toHaveCount(worst.length);
    for (const [index, entry] of worst.entries()) {
      await expect(buttons.nth(index)).toContainText(entry.label);
      await expect(buttons.nth(index)).toHaveText(new RegExp(`(?<!\\d)${entry.harm}(?!\\d)`));
    }

    expect(asked, "nothing has been asked before the press").toEqual([]);
    await buttons.nth(worst.findIndex((entry) => entry.caseId === season.replay)).click();
    // Only the case that just closed has a record to throw away (`openCase`, src/GameRuntime.jsx).
    // The in-game question reports what it asked through an exposed function, a turn after the click.
    await expect.poll(() => asked.length, season.asks ? "reopening the case that just closed asks first" : "another case opens without a question").toBe(season.asks ? 1 : 0);
    if (season.asks) expect(asked[0]).toContain("다시 시작");

    // The case's first scene: its summary is still the season's until the new play closes.
    await expect
      .poll(
        async () => {
          const now = await readJsonStorage(page, TEST_STORAGE_KEYS.save);
          return `${now?.currentCase}/${now?.nodeId}`;
        },
        { message: `${season.replay} opened on its first scene`, timeout: TRANSITION_TIMEOUT_MS },
      )
      .toBe(`${season.replay}/${CASE_START_NODES[season.replay]}`);
    await expect(page.locator(".game-shell")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
    // A relic draft, when the closed case left one, stands in front of the briefing page.
    const briefing = page.getByTestId("scene-briefing");
    const draftSkip = page.getByTestId("relic-skip");
    await expect(briefing.or(draftSkip).first()).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
    if (await draftSkip.isVisible()) await clickThroughMotion(draftSkip, "skip the relic draft");
    // Read at once: the page's reading clock opens the table by itself after 12 to 94 seconds.
    await expect(briefing).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
    await expect(page.getByTestId("open-table")).toBeVisible();
    const reopened = await readJsonStorage(page, TEST_STORAGE_KEYS.save);
    expect(reopened.caseResults[season.replay]?.finalHumanCost, "the case keeps its summary until it is closed again").toBe(worst.find((entry) => entry.caseId === season.replay).harm);
  });
}

test("leaving the table for the intro puts focus on the intro's heading", async ({ page }) => {
  await page.goto("/?debug=1");
  await startDebugNode(page, "case05", "c5_voice");
  await page.getByRole("button", { name: "저장 후 나가기" }).click();
  await expect(page.locator(".intro")).toBeVisible();
  // The pressed button went with the table. Nothing took focus, so a keyboard
  // or screen-reader player was back at the top of the document, unannounced.
  await expect(page.locator(".intro h1")).toBeFocused();
});

test("시즌 로드맵 from a report lands on the roadmap, at the case the season has reached", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?debug=1");
  await startDebugNode(page, "case05", "c5_aftershock");
  await completeCurrentCase(page);
  const decisionNext = page.getByTestId("decision-next");
  if (await decisionNext.isVisible()) await decisionNext.click();
  await expect(page.locator(".result-page")).toBeVisible();
  await page.getByRole("button", { name: "시즌 로드맵" }).click();

  const heading = page.locator("#season-roadmap");
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  // On a phone the roadmap is a rail of every case, and it opened on the first.
  const rail = await page.evaluate(() => {
    const track = document.querySelector(".case-roadmap");
    const card = track.querySelector(".active-case");
    const trackBox = track.getBoundingClientRect();
    const cardBox = card.getBoundingClientRect();
    return { scrolled: track.scrollLeft, cardLeft: cardBox.left - trackBox.left, cardRight: cardBox.right - trackBox.left, width: trackBox.width };
  });
  expect(rail.scrolled).toBeGreaterThan(0);
  expect(rail.cardLeft).toBeGreaterThanOrEqual(-1);
  expect(rail.cardRight).toBeLessThanOrEqual(rail.width + 1);
});

// The archive's resource panel listed each decision's change and never the
// case's: its first row is now the six numbers from where the case's first
// logged decision started to where its last one left them (`describeCaseChange`,
// src/gauntlet/tableReadout.js).
test("the resource panel of 전체 기록 opens on the six numbers of the case, from the start of its first decision to the end of its last", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/?debug=1");
  // Two scenes from the report, so the case's first decision and its last are two entries.
  await startDebugNode(page, "case01", "c1_final_system");
  await completeCurrentCase(page);
  const decisionNext = page.getByTestId("decision-next");
  if (await decisionNext.isVisible()) await decisionNext.click();
  await expect(page.locator(".decision-reveal-backdrop")).toHaveCount(0, { timeout: TRANSITION_TIMEOUT_MS });
  await expect(page.locator(".result-page")).toBeVisible();
  await expect
    .poll(async () => Boolean((await readJsonStorage(page, TEST_STORAGE_KEYS.save))?.caseResults?.case01), { message: "the closed case is in the save" })
    .toBe(true);

  const { log } = await readJsonStorage(page, TEST_STORAGE_KEYS.save);
  expect(log.length, "the case closed on more than one decision").toBeGreaterThanOrEqual(2);
  // Each end is the nearest entry that holds numbers, as the row reads them; played here, that is the first and the last.
  const held = (value) => Boolean(value) && Object.keys(value).length > 0;
  const first = log.find((entry) => held(entry?.resourcesBefore));
  const last = log.findLast((entry) => held(entry?.resourcesAfter));
  expect(log.indexOf(first), "the first decision holds what it started from").toBe(0);
  expect(log.indexOf(last), "the last decision holds what it left").toBe(log.length - 1);
  const expected = Object.entries(easyResourceLabels).map(([key, label]) => ({ label, before: first.resourcesBefore[key], after: last.resourcesAfter[key] }));
  expect(expected.every((row) => Number.isFinite(row.before) && Number.isFinite(row.after)), "the save holds all six at both ends").toBe(true);
  expect(expected.some((row) => row.before !== row.after), "the case moved at least one of the six").toBe(true);

  await page.locator("details.report-archive > summary").click();
  await expect(page.locator(".report-archive-body")).toBeVisible();
  const row = page.getByTestId("case-resource-change");
  await expect(row).toHaveCount(1);
  await expect(row).toBeVisible();
  expect(await row.evaluate((element) => element === element.parentElement.firstElementChild), "the case's row is ahead of its decisions'").toBe(true);

  // Each resource is "{name} {before} → {after}"; the names and the two numbers are read, not the mark between them.
  const printed = await row.locator("span").evaluateAll((spans) => spans.map((span) => ({ text: span.textContent ?? "", mark: span.className })));
  const read = printed.map(({ text }) => {
    const parts = text.match(/^(.+?) (-?\d+)\D+?(-?\d+)$/);
    return parts ? { label: parts[1], before: Number(parts[2]), after: Number(parts[3]) } : { unread: text };
  });
  expect(read).toEqual(expected);
  // A value that did not move is marked neither as a gain nor as a loss; one that moved is marked as one of them.
  printed.forEach(({ mark }, index) => {
    const moved = expected[index].before !== expected[index].after;
    expect(mark, `${expected[index].label} ${moved ? "moved" : "did not move"}`).toMatch(moved ? /^delta-(up|down)$/ : /^$/);
  });
});

test("completed case is retained in the local ranking after leaving the ending", async ({ page }) => {
  // With motion, so the quiet line holds: both ending tests used to ask for
  // reduced motion and then press the skip only `if` it was there, which it
  // never was, so the control had not been pressed by any test.
  await page.goto("/?debug=1");
  await startDebugNode(page, "final", "f_aftershock");
  await completeCurrentCase(page);

  for (let index = 0; index < 3; index += 1) {
    await page.locator(".ending-sequence button").click();
  }
  const quietSkip = page.locator(".ending-quiet-skip");
  await expect(quietSkip, "the hold is running, and can be skipped").toBeVisible();
  await expect(page.getByTestId("ending-next")).toHaveCount(0);
  await quietSkip.click();
  await expect(quietSkip).toHaveCount(0);
  await page.getByTestId("ending-next").click();
  await page.locator(".ending-step-2 textarea").fill("랭킹 저장 확인");
  await page.locator(".ending-step-2 button").click();

  await page.locator(".result-page .top-actions button").nth(1).click();
  await expect(page.locator(".ranking-list .ranking-row")).toHaveCount(1);
  await expect(page.locator(".ranking-list .ranking-row")).toContainText("SEASON 01 COMPLETE");
  await expect
    .poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem("critical-point-local-ranking-v12") || "[]").length))
    .toBeGreaterThan(0);
});

// F1 phase 3, S7: 시작 on the intro opens the season's first case, and with it
// the first opening snapshot (S3). The pre-start shell writes the save with no
// table yet (`dynamics: null`); the runtime stamps the snapshot when it loads
// that save, and the save holds it from the next write on -- the first
// decision at the latest. It opens empty, on the hand the season deals, and
// the first decision starts from that hand: the server's chain check reads the
// season's start off these.
test("시작 stamps the first case's opening snapshot, empty, on the hand the first decision starts from", { tag: "@once" }, async ({ page }) => {
  await page.goto("/");
  await startFirstRun(page);
  const readSave = () => readJsonStorage(page, TEST_STORAGE_KEYS.save);
  const started = await readSave();
  // Before the first write the save is the shell's (no table yet) or already the runtime's.
  if (started.dynamics !== null) expect(started.dynamics.open?.caseId).toBe(CASE_SEQUENCE[0]);

  await chooseFirstAvailableChoice(page);
  await expect.poll(async () => (await readSave()).log.length, { timeout: TRANSITION_TIMEOUT_MS }).toBe(1);
  const played = await readSave();
  const opened = played.dynamics.open;
  expect(opened).toMatchObject({ caseId: CASE_SEQUENCE[0], windowIndex: 0, practiceWindows: 0, vault: 0, handVault: 0, busts: 0, cashes: 0, relics: [], linksIn: [], practice: false });
  expect(opened.resources, "the snapshot holds the hand the season opened on").toEqual(started.resources);
  expect(played.log[0].resourcesBefore, "the first decision starts from the snapshot's hand").toEqual(opened.resources);
  // A reload puts the same opening back: the save holds it, nothing stamps it again.
  await page.reload();
  await expect(page.locator(".game-shell")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  expect((await readSave()).dynamics.open).toEqual(opened);
});

// The data notice used to say a deletion request is handled by the session
// code, and name nowhere to send one. It says where now (SUPPORT_CONTACT in
// appConfig.js), or, while that is not decided, that it is still to come --
// and the session code it needs is in the same panel, and on the report.
test("the data notice says where a deletion request goes, beside the record code", { tag: "@prod" }, async ({ page }) => {
  await page.goto("/");
  await openIntroDrawer(page, ".data-info-panel");
  const panel = page.locator(".data-info-panel");
  const line = panel.getByTestId("deletion-request");
  await expect(line).toBeVisible();
  await expect(line).toContainText("8자리 기록 코드");
  await expect(panel.getByTestId("session-code")).toHaveText(/^[A-Z0-9]{8}$/);
  const link = line.getByRole("link");
  if (await link.count()) {
    await expect(link).toHaveAttribute("href", /^mailto:[^@\s]+@[^@\s]+$/);
  } else {
    await expect(line).toContainText("아직 정하지 않았습니다");
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

// The scene's sound on a desk screen (2026-11-03). The plate picks the word's
// centre and size inside the drawing (placePlateSound) and the word is centred
// on that spot. When the centring was lost in the build, the word sat half
// its size right of and below its spot and ran past the picture's right edge:
// 「째깍」 and 「カチッ」 ended 10px past it on the first scene at 1280px.
test.describe("the sound on a desk screen", () => {
  test.skip(({ isMobile }) => isMobile, "a desk screen is measured on desktop");

  for (const lang of ["ko", "en", "ja"]) {
    test(`the sound in the briefing's picture is centred on its spot and stays inside the picture on a desk screen (${lang})`, { tag: "@prod" }, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width: 1280, height: 720 });
      // From the intro, so the production build (no debug jump) runs it too: the
      // centring was lost there and not on the dev server.
      await page.goto(lang === "ko" ? "/" : `/?lang=${lang}`);
      await page.getByTestId("start-first-case").click();
      await expect(page.getByTestId("scene-briefing")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
      // Held, so the reading clock does not open the table under the measurement.
      const clock = page.getByTestId("reading-timer");
      if ((await clock.getAttribute("aria-checked")) !== "true") await clock.click();
      await expect(clock).toHaveAttribute("aria-checked", "true");
      for (const size of [{ width: 1024, height: 720 }, { width: 1280, height: 720 }, { width: 1440, height: 900 }]) {
        await page.setViewportSize(size);
        const sound = page.locator(".gx-sfx");
        await expect(sound).toBeVisible();
        await waitForEntrance(page.getByTestId("scene-briefing"));
        // The slam lands before the word is measured.
        await expect.poll(() => sound.evaluate((word) => word.getAnimations().filter((motion) => motion.playState === "running").length)).toBe(0);
        const where = await sound.evaluate((word) => {
          const picture = word.closest(".gx-panel-splash").querySelector("svg").getBoundingClientRect();
          const box = word.getBoundingClientRect();
          const unit = picture.width / 320;
          const spot = [picture.left + Number(word.style.getPropertyValue("--sfx-x")) * unit, picture.top + Number(word.style.getPropertyValue("--sfx-y")) * unit];
          return {
            off: Math.max(Math.abs(box.left + box.width / 2 - spot[0]), Math.abs(box.top + box.height / 2 - spot[1])),
            left: box.left - picture.left,
            top: box.top - picture.top,
            right: picture.right - box.right,
            bottom: picture.bottom - box.bottom,
          };
        });
        const at = `${lang} @ ${size.width}x${size.height}`;
        expect(where.off, `${at}: the word's centre is the spot the plate chose`).toBeLessThanOrEqual(2);
        for (const side of ["left", "top", "right", "bottom"]) expect(where[side], `${at}: the word is inside the picture on the ${side}`).toBeGreaterThanOrEqual(0);
      }
    });
  }
});
