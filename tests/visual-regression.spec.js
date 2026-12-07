import { expect, test } from "./helpers/network.js";
import { existsSync, readFileSync } from "node:fs";
import { cashStakedCard, completeCurrentCase, startDebugNode, TRANSITION_TIMEOUT_MS } from "./helpers/gameFlow.js";
import AxeBuilder from "@axe-core/playwright";
import { measureTable } from "./helpers/layout.js";
import { savedRunAt, seedSave } from "./helpers/seededSave.js";
import { readJsonStorage, TEST_STORAGE_KEYS } from "./helpers/storage.js";
import { ACCESSIBILITY_SETTINGS_KEY } from "../src/appConfig.js";

test.use({ colorScheme: "light" });

// The table deals every window from `${runId}:${windowIndex}:${node}`
// (src/GameRuntime.jsx:289), and the run id is a fresh crypto.randomUUID()
// (src/appConfig.js:824). Everything the seed draws is therefore new on every
// run -- above all the 안전선 ×N chip (data-testid="commit-safe",
// src/gauntlet/GauntletStage.jsx:613), whose count is how many seeded steps fit
// under the wall band (tableAfterword.js readSafeLine). Its text, its width and
// whether it renders at all moved ~40px of the play capture between two CI runs
// of the same commit. Pinning the id pins the deal, so the baseline records one
// table the comparison can always reproduce. Every randomUUID() in the page
// returns it; the other callers (tab token, telemetry and board event ids) are
// one-tab, never-sent ids in this capture.
const PINNED_RUN_UUID = "00000000-0000-4000-8000-000000000000";

async function pinRunSeed(page) {
  await page.addInitScript((uuid) => {
    Object.defineProperty(globalThis.crypto, "randomUUID", { configurable: true, value: () => uuid });
  }, PINNED_RUN_UUID);
}

async function stabilizeVisualPage(page, { expectMasked = [] } = {}) {
  // Pretendard is shipped as ~90 dynamic subsets with `font-display: swap`, so a
  // screen paints first in fallback metrics and relays itself when the subset
  // carrying its glyphs arrives. Nothing here used to wait for that, and the
  // window is small enough that the same screen settles before the capture on
  // most runs and after it on some -- which is not a flake that shows up as
  // noise, because the reflow is a real layout change. It cost a whole CI cycle
  // to read: the Linux baseline and the Linux comparison of the same commit
  // disagreed by 2,840 pixels, all of them the fourth choice card, whose box was
  // two pixels taller in the recording than in the comparison because the
  // recording captured it mid-relay while its row-mate had already settled.
  //
  // `document.fonts.ready` resolves once every face the document has asked for
  // has loaded or failed, and the two frames after it are where the reflow it
  // triggers actually lands. Both recording and comparison now capture the
  // settled layout, so a baseline cannot be recorded in a state the comparison
  // can never reproduce.
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await page.addStyleTag({
    content: `
      *, *::before, *::after {
        animation: none !important;
        transition: none !important;
        caret-color: transparent !important;
      }
      /* Blanked, not removed: every element here is one a player sees, so its
         box is a real layout fact the baseline should keep. Only the content is
         noise. The music controls are in this group for determinism, not for
         geometry -- they are position: fixed and contribute no height either
         way, but the toggle's label, icon, background colour and even the
         number of buttons all change with audioState and modeKey
         (src/components/AdaptiveMusic.jsx:473-512), and the CI container may
         have no audio device at all (tests/helpers/gameFlow.js:210 already
         filters that error), so a rendered control would differ between
         captures and between platforms. */
      .debug-overlay,
      .music-controls,
      .music-toggle,
      /* The window's countdown and the heartbeat read change between captures;
         the heartbeat also depends on a seeded tell, not on layout. */
      .gx-clock,
      .gx-bpm,
      /* The gauge's ticks are lit by that same pulse. */
      .gx-gauge-ticks,
      /* The situation board prints the same seeded pulse. */
      .gx-situation-bpm,
      /* 안전선 xN counts the pushes left under the wall, and the clock's creep
         moves the heat under it: the same case play capture read x4 in its
         baseline and x5 in a comparison that ran a few frames sooner
         (2026-10-23, desktop and mobile). Its box stays. */
      [data-testid="commit-safe"],
      /* Regenerated per browser context, so it is eight glyphs of noise in
         every baseline that prints it. */
      [data-testid="session-code"] {
        visibility: hidden !important;
      }
      /* The start screen's newest notes are the ones out by the day the build
         ran (src/notes/noteIndex.js), so the list grows by date with no change
         to the code: taken out of the flow, its heading and link kept. */
      .home-reading-notes ul,
      .home-reading-notes > p,
      /* 오늘의 1면 (src/news/newsIndex.js) is a different article each day in
         Seoul, and arrives as its own chunk: out of the flow the same way.
         At the top of the screen since 2026-11-30 (.today-front): its
         article is blanked in place at one height, so the frame stands still. */
      .home-reading-story {
        display: none !important;
      }
      .today-front-story {
        visibility: hidden !important;
        height: 12rem !important;
        overflow: hidden !important;
      }
      /* Debug-only chrome, taken out of the flow rather than blanked. The
         ?debug=1 entry turns these buttons on in the harness
         (tests/helpers/gameFlow.js:27, src/appConfig.js:22) and nothing turns
         them on for a player, so leaving their boxes behind would bake 100px no
         player can ever see into the mobile result baseline, where
         src/styles/app/responsive.css:196-212 stacks .top-actions into
         full-width rows. Neither button has a class of its own; aria-expanded
         is the error-log disclosure's only signature in this row
         (src/screens/ResultScreen.jsx:208) and the export button carries a
         testid (:224). The expectMasked guard below is what keeps those two
         selectors honest. */
      .result-page .top-actions button[aria-expanded],
      .result-page .top-actions [data-testid="export-diagnostic-log"] {
        display: none !important;
      }
    `,
  });

  // A mask selector that silently stops matching would put debug chrome back
  // into a baseline without failing anything, so assert both halves: the target
  // is still in the DOM, and it no longer takes up space.
  for (const selector of expectMasked) {
    await expect(page.locator(selector), `mask selector matched nothing: ${selector}`).not.toHaveCount(0);
    await expect(page.locator(`${selector}:visible`), `mask selector left something rendered: ${selector}`).toHaveCount(0);
  }
}

// The selectors the display:none block above has to keep hitting on a result
// capture. Intro and play captures never render them. The telemetry and replay
// diagnostics are in the report archive, which the captures leave closed and
// which draws nothing until it is opened (src/screens/ReportArchive.jsx).
const RESULT_MASK_SELECTORS = [
  ".result-page .top-actions button[aria-expanded]",
  '.result-page .top-actions [data-testid="export-diagnostic-log"]',
];

function readPngSize(file) {
  const buffer = readFileSync(file);
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
  };
}

async function readCaptureGeometry(target, { fullPage = false } = {}) {
  if (fullPage) {
    return await target.evaluate(() => {
      const root = document.documentElement;
      const body = document.body;
      return {
        width: Math.ceil(Math.max(root.clientWidth, root.scrollWidth, body?.scrollWidth ?? 0)),
        height: Math.ceil(Math.max(root.clientHeight, root.scrollHeight, body?.scrollHeight ?? 0)),
      };
    });
  }

  const box = await target.boundingBox();
  expect(box, "visual capture target must have a measurable bounding box").not.toBeNull();
  return {
    width: Math.ceil(box.width),
    height: Math.ceil(box.height),
  };
}

async function expectCaptureGeometry(target, testInfo, screenshotName, options = {}) {
  // `--update-snapshots` exists to rewrite the baseline; this gate exists to stop
  // a *comparison* run from rewriting one without an explanation. Leaving it
  // armed in record mode makes recording impossible: the throw below lands before
  // toHaveScreenshot() is ever reached, so neither a local refresh nor the
  // workflow's update_baselines dispatch (.github/workflows/visual-regression.yml:55)
  // could record a drifted screen. This is a positive allowlist on purpose --
  // the default "missing" and an explicit "none" both keep the gate armed, so
  // comparison runs are unchanged.
  if (testInfo.config.updateSnapshots === "all" || testInfo.config.updateSnapshots === "changed") return;
  const baselinePath = testInfo.snapshotPath(screenshotName, { kind: "screenshot" });
  expect(existsSync(baselinePath), `visual baseline is missing: ${baselinePath}`).toBe(true);
  const baseline = readPngSize(baselinePath);
  const actual = await readCaptureGeometry(target, options);

  if (actual.width !== baseline.width || actual.height !== baseline.height) {
    const actualPngPath = testInfo.outputPath(`${screenshotName.replace(/\.png$/u, "")}-geometry-actual.png`);
    await target.screenshot({
      path: actualPngPath,
      ...(options.fullPage ? { fullPage: true } : {}),
      animations: "disabled",
      caret: "hide",
    });
    const captured = readPngSize(actualPngPath);
    const classification = captured.width === actual.width && captured.height === actual.height ? "layout" : "harness";
    const diagnostics = {
      screenshotName,
      classification,
      baseline,
      measuredDomGeometry: actual,
      capturedPngGeometry: captured,
      widthDelta: actual.width - baseline.width,
      heightDelta: actual.height - baseline.height,
    };
    await testInfo.attach(`${screenshotName} geometry diagnostics`, {
      body: JSON.stringify(diagnostics, null, 2),
      contentType: "application/json",
    });

    // The captured PNG is the geometry `toHaveScreenshot()` will compare, so it
    // is the one that decides. A DOM reading that disagrees with a capture which
    // still matches the baseline is this helper approximating, not the screen
    // drifting: the document height is fractional, `scrollHeight` rounds it its
    // own way, and the answer lands a pixel or two off what Chromium rasterises.
    // That gap is invisible until a copy edit moves the intro onto a fractional
    // height, and then it fails a run where nothing about the layout is wrong.
    expect(
      captured,
      `${screenshotName} capture geometry changed: classification=${classification}; ` +
        `expected baseline ${baseline.width}x${baseline.height}, measured DOM ${actual.width}x${actual.height}, ` +
        `captured PNG ${captured.width}x${captured.height}. ` +
        `Fix the rendered layout before refreshing baselines.`,
    ).toEqual(baseline);
    return;
  }

  expect(
    actual,
    `${screenshotName} capture geometry changed: expected ${baseline.width}x${baseline.height}, ` +
      `measured ${actual.width}x${actual.height}. Identify the layout or harness cause before refreshing baselines.`,
  ).toEqual(baseline);
}

test("intro desktop visual baseline @visual", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto("/");
  await expect(page.locator(".intro")).toBeVisible();
  await stabilizeVisualPage(page);
  await expectCaptureGeometry(page, testInfo, "intro-desktop.png", { fullPage: true });
  await expect(page).toHaveScreenshot("intro-desktop.png", {
    fullPage: true,
    animations: "disabled",
    caret: "hide",
    maxDiffPixels: 500,
  });
});

test("case play desktop visual baseline @visual", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.addInitScript(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
  });
  await pinRunSeed(page);
  await startDebugNode(page, "case05", "c5_voice");
  await expect(page.locator(".game-shell")).toBeVisible();
  await stabilizeVisualPage(page);
  const gameShell = page.locator(".game-shell");
  await expectCaptureGeometry(gameShell, testInfo, "case-play-desktop.png");
  await expect(gameShell).toHaveScreenshot("case-play-desktop.png", {
    animations: "disabled",
    caret: "hide",
  });
});

// The densest screen in the app, and the one the layout work was aimed at.
test("case play mobile visual baseline @visual", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
  });
  await pinRunSeed(page);
  await startDebugNode(page, "case05", "c5_voice");
  await expect(page.locator(".game-shell")).toBeVisible();
  await stabilizeVisualPage(page);
  const gameShell = page.locator(".game-shell");
  await expectCaptureGeometry(gameShell, testInfo, "case-play-mobile.png");
  await expect(gameShell).toHaveScreenshot("case-play-mobile.png", {
    animations: "disabled",
    caret: "hide",
  });
});

test("case result desktop visual baseline @visual", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.addInitScript(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
  });
  await startDebugNode(page, "case01", "c1_aftershock");
  await completeCurrentCase(page);
  await expect(page.locator(".result-page")).toBeVisible();
  await stabilizeVisualPage(page, { expectMasked: RESULT_MASK_SELECTORS });
  // Eight buttons render under ?debug=1 and six of them are the player's. If the
  // first line breaks the row changed; if only the second breaks, a mask
  // selector went stale.
  await expect(page.locator(".result-page .top-actions button")).toHaveCount(8);
  await expect(page.locator(".result-page .top-actions button:visible")).toHaveCount(6);
  // The report prints numbers derived from real response times, so a few
  // hundred glyph pixels differ every run. The budget is wide enough to ignore
  // those and narrow enough that a moved block still fails.
  const resultPage = page.locator(".result-page");
  await expectCaptureGeometry(resultPage, testInfo, "case-result-desktop.png");
  await expect(resultPage).toHaveScreenshot("case-result-desktop.png", {
    animations: "disabled",
    caret: "hide",
    maxDiffPixels: 4000,
  });
});

test("case result mobile layout stays within the viewport", { tag: "@layout" }, async ({ page, browserName }) => {
  // A whole case is played to reach the report, against a dev server that
  // hands WebKit its modules one at a time.
  test.slow(browserName === "webkit");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
  });
  await startDebugNode(page, "case01", "c1_aftershock");
  await completeCurrentCase(page);
  await expect(page.locator(".result-page")).toBeVisible();
  const dimensions = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    resultWidth: document.querySelector(".result-page")?.getBoundingClientRect().width ?? 0,
  }));
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth + 1);
  expect(dimensions.resultWidth).toBeLessThanOrEqual(dimensions.clientWidth + 1);
});

test("case result mobile visual baseline @visual", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
  });
  await startDebugNode(page, "case01", "c1_aftershock");
  await completeCurrentCase(page);
  await expect(page.locator(".result-page")).toBeVisible();
  await stabilizeVisualPage(page, { expectMasked: RESULT_MASK_SELECTORS });
  await expect(page.locator(".result-page .top-actions button")).toHaveCount(8);
  await expect(page.locator(".result-page .top-actions button:visible")).toHaveCount(6);
  const resultPage = page.locator(".result-page");
  await expectCaptureGeometry(resultPage, testInfo, "case-result-mobile.png");
  await expect(resultPage).toHaveScreenshot("case-result-mobile.png", {
    animations: "disabled",
    caret: "hide",
    maxDiffPixels: 2500,
  });
});

test("case result explains the ending signals", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
  });
  await startDebugNode(page, "case01", "c1_aftershock");
  await completeCurrentCase(page);
  await page.locator("details.report-archive > summary").click();
  // The two labels are printed whatever the run did, so finding them said only
  // that the line exists. What explains an ending is the numbers beside them:
  // the standing the run closed on, and the clues it found.
  const rationale = page.locator(".ending-rationale");
  await expect(rationale).toHaveText(/^엔딩 근거: 믿음 \d+ · 공정함 \d+ · \S+ \d+ · 단서 \d+$/);
  const saved = await readJsonStorage(page, TEST_STORAGE_KEYS.save);
  await expect(rationale).toContainText(`믿음 ${saved.resources.trust}`);
  await expect(rationale).toContainText(`공정함 ${saved.resources.legitimacy}`);
  await expect(rationale).toContainText(`단서 ${saved.discoveredClues.length}`);
});

// U-1: one decision used to be seven screens of scrolling on a phone. On the
// gauntlet table it is one: the pot, the gauge, every card and both verbs fit a
// 390x844 viewport with nothing scrolled. A budget, not a pixel comparison, so it
// fails on a layout regression rather than on a font hint.
test("mobile play screen keeps the whole decision on one screen", { tag: "@layout" }, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
  });
  await startDebugNode(page, "case05", "c5_voice");
  await expect(page.locator(".game-shell")).toBeVisible();
  await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
  // `measureTable` refuses a table with no hand on it: read here by hand, the
  // last card of no cards was -Infinity, which is above any action bar.
  const layout = await measureTable(page);
  expect(layout.cards).toBeGreaterThan(1);
  expect(layout.lastCard, `last card ${layout.lastCard - layout.actionsTop}px under the action bar`).toBeLessThanOrEqual(layout.actionsTop);
  expect(await page.evaluate(() => document.body.scrollHeight)).toBeLessThanOrEqual(844 + 2);
});

test("intro mobile visual baseline @visual", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator(".intro")).toBeVisible();
  await stabilizeVisualPage(page);
  await expectCaptureGeometry(page, testInfo, "intro-mobile.png", { fullPage: true });
  await expect(page).toHaveScreenshot("intro-mobile.png", {
    fullPage: true,
    animations: "disabled",
    caret: "hide",
    maxDiffPixels: 500,
  });
});

// The two spec widths plus the three the layout has to survive between them.
for (const viewport of [
  { name: "desktop", width: 1366, height: 768 },
  { name: "laptop", width: 1280, height: 720 },
  // The PC type scale (11-02) reads 18px from 1025px; 1024 stays at 16px and
  // 1440x900 is the common large laptop.
  { name: "tablet landscape", width: 1024, height: 768 },
  { name: "large laptop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 },
  { name: "narrow phone", width: 320, height: 844 },
  // The short Android phone the table is laid out for (hand5): production put
  // the Korean button's foot at 742 here (10-30), under none of the others.
  { name: "small phone", width: 360, height: 740 },
  { name: "large phone", width: 412, height: 915 },
]) {
  // Each language's start screen (10-29): the English premise ran two lines
  // longer than the Korean and put the button at 738 on a 1280x720 screen,
  // where only the Korean page was measured.
  for (const lang of ["ko", "en", "ja"]) {
    test(`intro start controls stay reachable on ${viewport.name}${lang === "ko" ? "" : ` (${lang})`}`, { tag: "@prod" }, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto(lang === "ko" ? "/" : `/?lang=${lang}`);
      if (lang !== "ko") await expect(page.locator("html")).toHaveAttribute("lang", lang);
      const startButton = page.getByTestId("start-first-case");
      await expect(startButton).toBeVisible();
      const box = await startButton.boundingBox();
      expect(box?.y ?? Number.POSITIVE_INFINITY).toBeGreaterThanOrEqual(0);
      // Was "inside the document" until 2026-09-09, which an eight-screen intro
      // passed at y=3,000 on an 844px phone. The control the first click needs has
      // to be in the first viewport, so the viewport is the bound.
      expect((box?.y ?? 0) + (box?.height ?? Number.POSITIVE_INFINITY)).toBeLessThanOrEqual(viewport.height);
      const horizontalOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(horizontalOverflow).toBe(0);
    });
  }
}

// PC 시작 화면 (12-04, pc-home-first.css): from 1240px the first visit and a save that is not a return are a board
// of three under the title -- 시작 (or the 이어하기 card) | 오늘의 1면 | the premise, the numbers and the credit --
// as a return's is (pc-home.css, tests/return-flow.spec.js). Each language, because the English premise is longer.
for (const viewport of [{ width: 1280, height: 720 }, { width: 1366, height: 768 }, { width: 1440, height: 900 }, { width: 1873, height: 1066 }]) {
  for (const lang of ["ko", "en", "ja"]) {
    for (const state of ["first visit", "saved run"]) {
      test(`the start screen is a board of three with its door on the first screen (${state}, ${lang}, ${viewport.width}x${viewport.height})`, { tag: "@prod" }, async ({ page }) => {
        await page.setViewportSize(viewport);
        if (state === "saved run") await seedSave(page, savedRunAt("case02", "c2_logs", { savedAt: new Date().toISOString() }));
        await page.goto(lang === "ko" ? "/" : `/?lang=${lang}`);
        const door = page.getByTestId(state === "saved run" ? "resume-save" : "start-first-case");
        await expect(door).toBeVisible();
        await expect(page.getByTestId("return-home"), "not a return").toHaveCount(0);
        await expect(door).toBeInViewport({ ratio: 1 });
        const doorBox = await door.boundingBox();
        expect(doorBox.y + doorBox.height, "the door ends above the fold").toBeLessThanOrEqual(viewport.height);
        const box = (selector) => page.locator(selector).first().boundingBox();
        const action = await box(state === "saved run" ? ".intro-hero-copy > .resume-panel" : ".intro-launch");
        const paper = await box(".intro-hero > .today-front");
        const premise = await box(".intro-hero-copy > p:not([class])");
        expect(Math.abs(action.y - paper.y), "the door's column and the paper share a top").toBeLessThanOrEqual(1);
        expect(Math.abs(paper.y - premise.y), "the paper and the premise share a top").toBeLessThanOrEqual(1);
        expect(action.x + action.width).toBeLessThanOrEqual(paper.x);
        expect(paper.x + paper.width).toBeLessThanOrEqual(premise.x);
        for (const selector of [".intro-stats", ".intro .studio-credit"]) expect((await box(selector)).x, `${selector} is in the premise's column`).toBeGreaterThanOrEqual(premise.x - 1);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), "no sideways scroll").toBe(0);
      });
    }
  }
}

// Under 1240px the order is the one before: the premise, the door, then the paper under them.
for (const state of ["first visit", "saved run"]) {
  test(`a tablet's start screen keeps its one column: the premise, the door, the paper (${state}, 1024x768)`, { tag: "@prod" }, async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    if (state === "saved run") await seedSave(page, savedRunAt("case02", "c2_logs", { savedAt: new Date().toISOString() }));
    await page.goto("/");
    const door = page.getByTestId(state === "saved run" ? "resume-save" : "start-first-case");
    await expect(door).toBeVisible();
    const top = async (locator) => (await locator.boundingBox()).y;
    const premise = await top(page.locator(".intro-hero-copy > p:not([class])"));
    const paper = await top(page.locator(".intro-hero > .today-front"));
    expect(premise).toBeLessThan(await top(door));
    expect(await top(door)).toBeLessThan(paper);
    expect(await page.locator(".intro-hero-copy").evaluate((element) => getComputedStyle(element).display)).toBe("flex");
  });
}

// The copy column draws no box on the board (`display: contents`): what a screen reader is given is unchanged.
for (const state of ["first visit", "saved run"]) {
  test(`the board's start screen passes axe and keeps its order for a screen reader (${state}, 1440x900)`, { tag: "@prod" }, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    if (state === "saved run") await seedSave(page, savedRunAt("case02", "c2_logs", { savedAt: new Date().toISOString() }));
    await page.goto("/");
    const door = page.getByTestId(state === "saved run" ? "resume-save" : "start-first-case");
    await expect(door).toBeVisible();
    await expect(page.getByTestId("today-front-story")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    // The page's own order: the title, the door, then the paper's headline.
    const order = await page.evaluate((doorId) => {
      const before = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
      const title = document.querySelector(".intro h1");
      const doorEl = document.querySelector(`[data-testid="${doorId}"]`);
      return before(title, doorEl) && before(doorEl, document.querySelector("#today-front-title"));
    }, state === "saved run" ? "resume-save" : "start-first-case");
    expect(order).toBe(true);
    const audit = await new AxeBuilder({ page }).include(".intro-hero").analyze();
    expect(audit.violations).toEqual([]);
  });
}

// 오늘의 1면 (.today-front) flows under the start row on a phone with a gutter on
// each side. A 100% flex basis plus those margins put it at 33..413 on a
// 412x839 phone (2026-11-30): a pixel past the edge and no right gutter, which
// the overflow check above missed because the stage clips it.
for (const viewport of [
  { width: 412, height: 839 },
  { width: 390, height: 844 },
  { width: 360, height: 740 },
]) {
  test(`today's front page keeps equal gutters at ${viewport.width}x${viewport.height}`, { tag: "@prod" }, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    const front = page.locator(".today-front");
    await expect(front).toBeVisible();
    const box = await front.boundingBox();
    const left = box?.x ?? -1;
    const right = viewport.width - ((box?.x ?? 0) + (box?.width ?? Number.POSITIVE_INFINITY));
    expect(left).toBeGreaterThan(0);
    expect(right).toBeGreaterThan(0);
    expect(Math.abs(left - right), `left gutter ${left}, right gutter ${right}`).toBeLessThanOrEqual(1);
  });
}

// Budget, not a measurement: ratchet it down, never up. The intro was 6,687px on
// a 390x844 screen -- 7.9 viewports -- against 3,953px for the play screen it was
// supposed to be the door to.
test("intro fits a phone reading budget", { tag: "@prod" }, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator(".intro")).toBeVisible();
  // 읽을거리 (HomeReading.jsx, 2026-11-20) is the site's reading under the game's
  // door, not part of it: the budget is the intro's, taken without that section.
  // 오늘의 1면 (.today-front, TodayFront) is the same reading, moved up from that
  // section to under the start row on 2026-11-30 (PC 브라우저 테스트 2); it is taken
  // out with its margin, so the door's own budget is the one it was.
  const pageHeight = await page.evaluate(() => {
    const reading = document.querySelector(".home-reading")?.getBoundingClientRect().height ?? 0;
    const front = document.querySelector(".today-front");
    const frontHeight = front ? front.getBoundingClientRect().height + parseFloat(getComputedStyle(front).marginTop) + parseFloat(getComputedStyle(front).marginBottom) : 0;
    return document.body.scrollHeight - reading - frontHeight;
  });
  expect(pageHeight).toBeLessThan(844 * 4);
});

/**
 * The season's first briefing page on the two phones most players hold
 * (improvement notes D-12, 2026-10-22): 프롤로그 01's p1_start, where a new
 * player meets the story. Its reading clock starts held so nothing opens the
 * table under the capture. The page scrolls inside itself, so the budget is
 * its own scroll height in screens, not the document's: ratchet it down,
 * never up. Measured 2026-10-22 on this branch: 2.61 screens at 360x740 and
 * 2.17 at 390x844, rounded up.
 */
const BRIEFING_PHONES = [
  { name: "360x740", width: 360, height: 740, screens: 2.65 },
  { name: "390x844", width: 390, height: 844, screens: 2.2 },
];

/**
 * The briefing captures differed by 12 and 13 pixels now and then (2026-10-28
 * to 11-02), scattered over the page's text with nothing moved: glyph edges
 * drawn a shade apart. They are taken once the page's pictures have decoded
 * and two frames have passed, and allow 30 pixels of that edge noise.
 */
const BRIEFING_SHOT = { animations: "disabled", caret: "hide", maxDiffPixels: 30 };

async function settleBriefing(sheet) {
  await sheet.evaluate(async (element) => {
    await Promise.all([...element.querySelectorAll("img")].map((image) => image.decode().catch(() => {})));
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
}

async function openFirstBriefing(page, viewport) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: viewport.width, height: viewport.height });
  await page.addInitScript(
    ({ key, value }) => localStorage.setItem(key, value),
    { key: ACCESSIBILITY_SETTINGS_KEY, value: JSON.stringify({ holdReadingClock: true }) },
  );
  await startDebugNode(page, "prologue01", "p1_start", { openTable: false });
  await expect(page.getByTestId("scene-briefing")).toBeVisible();
  await expect(page.getByTestId("reading-timer")).toHaveAttribute("aria-checked", "true");
  return page.locator(".gx-comic-page");
}

for (const viewport of BRIEFING_PHONES) {
  // Not @prod: the page is reached by the debug jump, which the release build
  // does not carry (production-build.spec.js checks it is gone).
  test(`the first briefing fits a phone reading budget at ${viewport.name}`, async ({ page }) => {
    const sheet = await openFirstBriefing(page, viewport);
    const height = await sheet.evaluate((element) => element.scrollHeight);
    expect(height, `${viewport.name}: the page is ${(height / viewport.height).toFixed(2)} screens`).toBeLessThanOrEqual(viewport.height * viewport.screens);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width + 1);
    // The story begins on the first screen, above 판 열기.
    const story = await page.locator(".gx-panel-story").boundingBox();
    const open = await page.getByTestId("open-table").boundingBox();
    expect(story.y).toBeLessThan(open.y);
  });
}

// The two captures, each with its name written out (check:visual-baselines
// reads the names from this file). Their baselines are recorded in the pinned
// Linux image by the Visual Regression workflow.
test("first briefing 360x740 visual baseline @visual", async ({ page }, testInfo) => {
  const sheet = await openFirstBriefing(page, BRIEFING_PHONES[0]);
  await stabilizeVisualPage(page);
  await settleBriefing(sheet);
  await expectCaptureGeometry(sheet, testInfo, "briefing-p1-360x740.png");
  await expect(sheet).toHaveScreenshot("briefing-p1-360x740.png", BRIEFING_SHOT);
});

test("first briefing 390x844 visual baseline @visual", async ({ page }, testInfo) => {
  const sheet = await openFirstBriefing(page, BRIEFING_PHONES[1]);
  await stabilizeVisualPage(page);
  await settleBriefing(sheet);
  await expectCaptureGeometry(sheet, testInfo, "briefing-p1-390x844.png");
  await expect(sheet).toHaveScreenshot("briefing-p1-390x844.png", BRIEFING_SHOT);
});

// N37 (2026-11-18): four screens 2안 「감사 장부」 reached without a picture of
// their own -- the board, the comfort settings, the cold opening and the
// side-case slot. Each is captured by its own panel at the phone width, so a
// colour that slides back to the night shift fails here, not on a phone.
const PANEL_SHOT = { animations: "disabled", caret: "hide", maxDiffPixels: 200 };

async function openPhone(page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
}

test("board mobile visual baseline @visual", async ({ page }, testInfo) => {
  await openPhone(page);
  await page.goto("/");
  await page.getByRole("button", { name: "게시판" }).first().click();
  const board = page.locator(".board-page");
  await expect(board).toBeVisible();
  await stabilizeVisualPage(page);
  await expectCaptureGeometry(board, testInfo, "board-mobile.png");
  await expect(board).toHaveScreenshot("board-mobile.png", PANEL_SHOT);
});

test("comfort settings mobile visual baseline @visual", async ({ page }, testInfo) => {
  await openPhone(page);
  await page.addInitScript(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
  });
  await pinRunSeed(page);
  await startDebugNode(page, "case05", "c5_voice");
  await page.getByTestId("open-comfort-settings").click();
  const dialog = page.locator(".comfort-dialog");
  await expect(dialog).toBeVisible();
  await stabilizeVisualPage(page);
  await expectCaptureGeometry(dialog, testInfo, "comfort-settings-mobile.png");
  await expect(dialog).toHaveScreenshot("comfort-settings-mobile.png", PANEL_SHOT);
});

test.describe("a device that has not seen the cold opening", () => {
  test.use({ coldOpeningSeen: false });

  test("cold opening mobile visual baseline @visual", async ({ page }, testInfo) => {
    await openPhone(page);
    await page.goto("/");
    await page.getByTestId("start-first-case").click();
    const panel = page.getByTestId("cold-opening").locator(".opening-burst-panel");
    await expect(panel).toBeVisible();
    await stabilizeVisualPage(page);
    await expectCaptureGeometry(panel, testInfo, "cold-opening-mobile.png");
    await expect(panel).toHaveScreenshot("cold-opening-mobile.png", PANEL_SHOT);
  });
});

// PC browser pass (2026-11-29 report; the start screen's side slot left on
// 12-01 with the 번외 칸): the reveal's way on, the KD은행 계좌 and the result's lead row, measured at the
// common laptop and desktop sizes. Desktop Chrome only: the sizes are set in each test.

test.describe("PC layout", () => {
  test.beforeEach(({ browserName }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium" || browserName !== "chromium", "desktop sizes are set by the test");
  });

  for (const viewport of [{ width: 1920, height: 1080 }, { width: 1366, height: 900 }]) {
    test(`the reveal's next button keeps its gap from the box above at ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await startDebugNode(page, "case01", "start");
      await page.locator(".choices .choice:not([aria-disabled='true'])").first().click();
      await cashStakedCard(page);
      await expect(page.getByTestId("decision-next")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
      const gap = await page.locator(".decision-reveal-footer").evaluate((footer) => {
        let above = footer.previousElementSibling;
        while (above && !above.getClientRects().length) above = above.previousElementSibling;
        const button = footer.querySelector("button").getBoundingClientRect();
        return button.top - above.getBoundingClientRect().bottom;
      });
      expect(gap).toBeGreaterThanOrEqual(16);
    });
  }

  for (const viewport of [{ width: 1366, height: 768 }, { width: 1920, height: 1080 }]) {
    test(`the KD은행 계좌 and the music pills end on the header's edge at ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await startDebugNode(page, "case01", "start");
      const purse = page.getByTestId("gauntlet-purse");
      await expect(purse).toBeVisible();
      const edges = await page.evaluate(() => {
        const rect = (selector) => document.querySelector(selector).getBoundingClientRect();
        return { header: rect(".gauntlet-shell .game-header"), pills: rect(".music-controls"), purse: rect("[data-testid=gauntlet-purse]") };
      });
      expect(Math.abs(edges.pills.right - edges.header.right)).toBeLessThanOrEqual(2);
      expect(edges.purse.right).toBeLessThanOrEqual(edges.pills.left);
      expect(edges.pills.left - edges.purse.right).toBeLessThanOrEqual(24);
      expect(Math.abs(edges.purse.top - edges.pills.top)).toBeLessThanOrEqual(2);
    });
  }
  for (const viewport of [{ width: 1366, height: 768 }, { width: 1920, height: 1080 }]) {
    test(`the result's lead row is one block with even edges at ${viewport.width}x${viewport.height}`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize(viewport);
      await startDebugNode(page, "case01", "c1_aftershock");
      await completeCurrentCase(page);
      await expect(page.locator(".result-page > .interlude-panel")).toBeVisible();
      const boxes = await page.evaluate(() => {
        const rect = (selector) => document.querySelector(selector).getBoundingClientRect();
        return {
          page: rect(".result-page"),
          outcome: rect(".result-page > .outcome-panel"),
          interlude: rect(".result-page > .interlude-panel"),
          next: rect(".result-page > .next-case-panel"),
        };
      });
      const near = (a, b) => expect(Math.abs(a - b)).toBeLessThanOrEqual(1.5);
      // The consequence on the left; on the right the next case over the interlude (12-07, styles/app/pc-result.css:
      // drawn in that order from 1240px so the way on is on the first screen; the markup's order is as it was).
      near(boxes.outcome.left, boxes.page.left);
      near(boxes.interlude.left, boxes.next.left);
      near(boxes.interlude.right, boxes.page.right);
      near(boxes.next.right, boxes.page.right);
      expect(boxes.next.left).toBeGreaterThan(boxes.outcome.right);
      near(boxes.outcome.top, boxes.next.top);
      near(boxes.outcome.bottom, boxes.interlude.bottom);
      // Two equal halves, and the page's edges on both sides.
      expect(Math.abs(boxes.outcome.width - boxes.next.width)).toBeLessThanOrEqual(1.5);
      near(boxes.interlude.width, boxes.next.width);
      expect(boxes.interlude.top).toBeGreaterThan(boxes.next.bottom);
    });
  }
});
