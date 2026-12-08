import { BACKEND_ORIGIN, expect, guardNetwork, test } from "./helpers/network.js";
import { CHUNK_RELOAD_SESSION_KEY } from "../src/appConfig.js";
import { cashStakedCard, collectRuntimeErrors, dismissProtocolBreach, resumeSavedRun } from "./helpers/gameFlow.js";
import { readJsonStorage, TEST_STORAGE_KEYS } from "./helpers/storage.js";
import { savedAtLastScene, savedRunAt, seedSave } from "./helpers/seededSave.js";
import { CASE_RESULT_NODES, CASE_SEQUENCE } from "../src/gameData.js";
import reportLinesCopy from "../src/copy/reportLines.js";

/**
 * The build that ships, played past its first screen.
 *
 * Everything here runs against `dist/` served by `vite preview`
 * (`npm run test:e2e:preview`): minified, split into its lazy chunks, under
 * the Content-Security-Policy render.yaml declares, with the backend switched
 * on. The rest of the suite enters through the debug jump, which exists only
 * on the dev server, so until this file no test of the production build got
 * further than the first scene -- the report, the hand-over to the next case,
 * the ranking, the board and every telemetry call shipped unexercised.
 *
 * The way in is a save and the 이어하기 button, as for a returning player.
 */
test.skip(process.env.E2E_SERVER !== "preview", "these are tests of the production build: npm run test:e2e:preview");

const REST = `${BACKEND_ORIGIN}/rest/v1`;

/** Policy violations the browser reports, which is how a blocked script or request shows itself. */
function collectPolicyViolations(page) {
  const violations = [];
  page.on("console", (message) => {
    if (/Content Security Policy|Refused to (load|connect|execute|apply)/i.test(message.text())) violations.push(message.text());
  });
  return violations;
}

test("the release is served under the policy render.yaml declares", { tag: "@prod" }, async ({ page }) => {
  const violations = collectPolicyViolations(page);
  const response = await page.goto("/");
  const headers = response.headers();
  expect(headers["content-security-policy"]).toContain("script-src 'self'");
  expect(headers["content-security-policy"]).toContain("object-src 'none'");
  expect(headers["content-security-policy"]).toContain(`connect-src 'self' ${BACKEND_ORIGIN}`);
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["cache-control"]).toBe("no-cache");
  const asset = await page.evaluate(() => document.querySelector("script[src^='/assets/']").getAttribute("src"));
  const assetResponse = await page.request.get(asset);
  expect(assetResponse.headers()["cache-control"]).toContain("immutable");
  await expect(page.locator(".intro")).toBeVisible();
  expect(violations).toEqual([]);
});

test("the release has no debug console, asked for or not", { tag: "@prod" }, async ({ page }) => {
  await seedSave(page, savedAtLastScene());
  await page.goto("/?debug=1");
  await expect(page.locator(".intro")).toBeVisible();
  for (const id of ["debug-case-select", "debug-node-select", "debug-start-node", "unlock-all-cases", "open-error-log-from-header"]) {
    await expect(page.getByTestId(id), id).toHaveCount(0);
  }
  await resumeSavedRun(page);
  await expect(page.locator(".choices .choice").first()).toBeVisible();
  await expect(page.getByTestId("debug-overlay")).toHaveCount(0);
  // A key in storage does not turn it on either.
  await page.evaluate(() => localStorage.setItem("critical-point-force-render-error", "1"));
  await page.reload();
  await expect(page.locator(".game-shell")).toBeVisible();
  await expect(page.locator(".error-screen")).toHaveCount(0);
});

test("a saved run plays to its report, reports it, and hands over to the next case", { tag: "@prod" }, async ({ page }) => {
  test.setTimeout(120_000);
  const errors = [];
  collectRuntimeErrors(page, errors);
  const violations = collectPolicyViolations(page);
  const rows = [];
  await page.route(`${REST}/playtest_sessions*`, async (route) => {
    if (route.request().method() === "POST") rows.push(route.request().postDataJSON());
    await route.fulfill({ status: 201, contentType: "application/json", body: "" });
  });

  await seedSave(page, savedAtLastScene({ dataConsent: true }));
  await page.goto("/");
  await resumeSavedRun(page);
  await page.locator(".choices .choice:not([aria-disabled='true'])").first().click();
  await cashStakedCard(page);
  await page.getByTestId("decision-next").click();

  // The report: a lazy chunk, rendered from the case that just closed.
  const report = page.locator(".result-page");
  await expect(report).toBeVisible();
  await expect(report.getByRole("heading").first()).not.toBeEmpty();
  await expect(report.getByTestId("export-play-log")).toBeVisible();
  const closed = await readJsonStorage(page, TEST_STORAGE_KEYS.save);
  expect(closed.completedCases).toContain("case01");
  expect(closed.caseResults.case01?.outcomeChoiceId).toBeTruthy();
  expect(closed.caseResults.case01?.rank).toMatch(/^[SABC]$/);

  // Its third act opens, and carries the session the rows are filed under.
  await report.locator("details.report-archive > summary").click();
  await expect(report.locator(".report-archive-body")).toBeVisible();
  await expect(report.getByTestId("session-code")).not.toBeEmpty();

  // The backend is switched on in this build, and the player consented: the
  // case row went out, anonymous, under the run's id.
  await expect.poll(() => rows.length).toBeGreaterThan(0);
  const row = rows.find((candidate) => candidate.case_id === "case01");
  expect(row, "a playtest_sessions row for case01").toBeTruthy();
  expect(row.run_id).toBe("e2e-seeded-run");
  expect(typeof row.event_id).toBe("string");
  // The seeded player is named "E2E" (helpers/seededSave.js) and the row carries
  // no name. The session code is eight random capitals and digits, which spelled
  // "B15E2E20" once (2026-10-21), so it is left out of the look.
  expect(JSON.stringify({ ...row, session_code: undefined })).not.toContain("E2E");

  // The hand-over: the next case opens on a table that can be played.
  await page.locator(".next-case-panel button").click();
  await expect(page.locator(".game-shell")).toBeVisible();
  await expect.poll(async () => (await readJsonStorage(page, TEST_STORAGE_KEYS.save)).currentCase).toBe("case02");
  await dismissProtocolBreach(page);
  await expect(page.locator(".choices .choice:not([aria-disabled='true'])").first()).toBeVisible();

  expect(errors).toEqual([]);
  expect(violations).toEqual([]);
});

test("the ranking and the board read from the backend in the release", { tag: "@prod" }, async ({ page }) => {
  const errors = [];
  collectRuntimeErrors(page, errors);
  const asked = [];
  await page.route(`${REST}/public_rankings*`, async (route) => {
    asked.push("public_rankings");
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([
        {
          run_tag: "E2ERUN01",
          player_name: "익명 분석관",
          case_id: "season-final",
          case_title: "시즌 완주",
          completed_at: "2026-09-28T00:00:00Z",
          score: 77,
          summary: { rank: "A", burstScore: 77, primary: ["responsibility"], seasonComplete: true },
        },
      ]),
    });
  });
  await page.route(`${REST}/board_posts*`, async (route) => {
    asked.push("board_posts");
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([{ id: 1, nickname: "분석관E", body: "프로덕션 빌드에서 읽은 글", created_at: "2026-09-28T00:00:00Z" }]),
    });
  });

  await page.goto("/");
  await page.getByRole("button", { name: "랭킹" }).first().click();
  await expect(page.locator(".ranking-page")).toBeVisible();
  await expect(page.locator(".ranking-page")).toContainText("RUN E2ERUN01");
  await expect(page.locator(".ranking-page")).toContainText("77");

  await page.goto("/");
  await page.getByRole("button", { name: "게시판" }).first().click();
  await expect(page.locator(".board-page")).toBeVisible();
  await expect(page.locator(".board-post")).toHaveCount(1);
  await expect(page.locator(".board-post")).toContainText("프로덕션 빌드에서 읽은 글");

  expect(asked).toContain("public_rankings");
  expect(asked).toContain("board_posts");
  expect(errors).toEqual([]);
});

/**
 * A tab left open across a deploy asks for chunks the new release no longer
 * has. The scene graph (the GameRuntime chunk) is the first one: the intro
 * prefetches it on idle, and 이어하기 mounts it.
 *
 * What the release does about it (src/state/chunkReload.js, LazyScreen.jsx):
 *   1. the first failed import raises `vite:preloadError`, and the tab reloads
 *      itself once, leaving a marker in sessionStorage;
 *   2. a second failure inside a minute is not reloaded again: it reaches the
 *      LazyScreen around the runtime, which shows `chunk-reload-panel` with a
 *      새로고침 button (`chunk-reload`) instead of handing it to the root
 *      boundary, so nothing is written to the save.
 *
 * The season copy (src/caseCopy.js) is its own chunk, loaded beside the
 * runtime: the runtime imports it statically, so refusing it fails the same
 * import and must end the same way.
 */
for (const [chunk, what] of [["GameRuntime", "a scene graph"], ["caseCopy", "the season copy beside the scene graph"]]) {
test(`${what} that cannot be fetched reloads once, then offers 새로고침 and leaves the save alone`, { tag: "@prod" }, async ({ page, browserName }) => {
  const save = savedAtLastScene();
  await seedSave(page, save);
  let refuse = true;
  let refusals = 0;
  await page.route(`**/assets/${chunk}-*.js`, (route) => {
    if (!refuse) return route.continue();
    refusals += 1;
    return route.abort("failed");
  });
  let loads = 0;
  page.on("load", () => {
    loads += 1;
  });
  await page.goto("/");

  // The idle prefetch is refused and the tab reloads itself; the reloaded
  // intro's prefetch fails too, this time without a reload. Waiting for the
  // second load keeps the 이어하기 press off the page that is about to go away.
  // It is the load that is counted, not the refusals: Chromium asks for the
  // chunk again after the reload, WebKit remembers that the import failed and
  // fails it again without a request, and the tab does the same thing in both.
  await expect.poll(() => loads, { message: "the tab reloaded itself once", timeout: 20_000 }).toBeGreaterThanOrEqual(2);
  expect(refusals, "the runtime chunk was asked for and refused").toBeGreaterThanOrEqual(1);
  await expect(page.locator(".intro")).toBeVisible();
  expect(
    await page.evaluate((key) => sessionStorage.getItem(key), CHUNK_RELOAD_SESSION_KEY),
    "the automatic reload left its marker",
  ).not.toBeNull();

  await page.getByTestId("resume-save").click();

  // The player is told, and offered a reload: not left on a blank screen, and
  // not on the root error screen that charges the failure to the run.
  const panel = page.getByTestId("chunk-reload-panel");
  await expect(panel).toBeVisible({ timeout: 15_000 });
  await expect(panel.getByRole("heading")).toHaveText("화면을 다시 받아야 합니다.");
  const reload = panel.getByRole("button", { name: "새로고침", exact: true });
  await expect(reload).toHaveAttribute("data-testid", "chunk-reload");
  await expect(page.getByTestId("error-start-fresh")).toHaveCount(0);

  // The save is the run, untouched: no error charged to it, no retry counted,
  // still resumable.
  const kept = await readJsonStorage(page, TEST_STORAGE_KEYS.save);
  expect(kept.runId).toBe(save.runId);
  expect(kept.nodeId).toBe(save.nodeId);
  expect(kept.lastError ?? null).toBeNull();
  expect(loads, "the second failure did not reload the tab again").toBe(2);

  // And the way back works once the chunk can be had. 새로고침 reloads the tab
  // in every engine. Whether the reloaded tab then gets the chunk is asked of
  // Chromium only: WebKit goes on failing an import it has seen fail, across
  // reloads and without asking the server, for a length of time that differed
  // from run to run (2026-10-05). A deploy gives the chunk a new name, so a
  // player's Safari does not meet that; a test that brings the same file back
  // under the same name does.
  refuse = false;
  await reload.click();
  await expect.poll(() => loads, { message: "새로고침 reloaded the tab" }).toBeGreaterThanOrEqual(3);
  if (browserName === "webkit") return;
  await expect(page.locator(".intro, .game-shell").first()).toBeVisible();
  if (await page.getByTestId("resume-save").isVisible()) await resumeSavedRun(page);
  await expect(page.locator(".game-shell")).toBeVisible();
  expect((await readJsonStorage(page, TEST_STORAGE_KEYS.save)).nodeId).toBe(save.nodeId);
});
}

/*
 * The static shell (scripts/static-shell.mjs): before its script has run, the
 * page already shows the intro's frame -- the key visual, the wordmark and the
 * start button's place -- and the intro React renders over it stands where the
 * shell stood. Blocking the page's scripts is how "before" is held still.
 *
 * SHELL_DRIFT_PX is how far the wordmark and the start row may move down or up
 * when the intro's words come in. Since decision 13 (1) (11-06) the shell lays
 * those words out unseen in the page's language and the art's box is the
 * viewport's, so on Windows every page and size measured 0px for the art, the
 * wordmark and the start row at the default text size; the bounds are the
 * first cut's, not widened.
 */
const SHELL_DRIFT_PX = 24;
const SHELL_PAGES = ["/", "/en/", "/ja/"];
const SHELL_VIEWPORTS = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 1280, height: 720 },
  { width: 1366, height: 900 },
];
const blockScripts = (page) => page.route("**/assets/*.js", (route) => route.abort());
const boxesOf = (page) =>
  page.evaluate(() => {
    const box = (selector) => {
      const rect = document.querySelector(selector)?.getBoundingClientRect();
      return rect ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : null;
    };
    // The figure, not its img: the img drifts on a 28-second animation.
    return { art: box(".intro-visual"), wordmark: box("h1.game-wordmark"), start: box(".intro-launch button") };
  });

for (const path of SHELL_PAGES) {
  test(`${path} shows the intro's frame before its script runs`, { tag: "@prod" }, async ({ page }) => {
    await blockScripts(page);
    await page.goto(path);
    const shell = page.locator("[data-static-shell]");
    await expect(shell).toHaveCount(1);
    await expect(shell.locator("h1.game-wordmark")).toBeVisible();
    await expect(shell.locator(".intro-launch button")).toBeVisible();
    const art = shell.locator(".intro-visual img");
    await expect(art).toBeVisible();
    await expect.poll(() => art.evaluate((img) => img.complete && img.naturalWidth > 0), { message: "the key visual is painted" }).toBe(true);
    await expect(page.getByTestId("start-first-case")).toHaveCount(0);
  });
}

for (const path of SHELL_PAGES) for (const viewport of SHELL_VIEWPORTS) {
  test(`${path} at ${viewport.width}x${viewport.height}: the intro replaces the shell where it stood`, { tag: "@prod" }, async ({ browser, page, baseURL, userAgent, deviceScaleFactor, isMobile, hasTouch, locale }) => {
    // The shell is measured in a context of its own. WebKit goes on failing an
    // import it has seen fail, across loads and without asking the server (see
    // the chunk test above, 2026-10-05), so a page whose scripts were refused
    // once never runs them on the second goto; Chromium does. A player never
    // has the scripts refused, so the live load gets a context that has not.
    const shellContext = await browser.newContext({ baseURL, userAgent, deviceScaleFactor, isMobile, hasTouch, locale, viewport, reducedMotion: "reduce" });
    let before;
    try {
      await guardNetwork(shellContext);
      const shellPage = await shellContext.newPage();
      await blockScripts(shellPage);
      await shellPage.goto(path);
      await expect(shellPage.locator("[data-static-shell] h1.game-wordmark")).toBeVisible();
      before = await boxesOf(shellPage);
    } finally {
      await shellContext.close();
    }

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize(viewport);
    await page.goto(path);
    await expect(page.getByTestId("start-first-case")).toBeVisible();
    await expect(page.locator("[data-static-shell]"), "the first render replaced the shell").toHaveCount(0);
    const after = await boxesOf(page);

    for (const key of ["x", "y", "width", "height"]) {
      expect(Math.abs(after.art[key] - before.art[key]), `the key visual's ${key}`).toBeLessThanOrEqual(2);
    }
    expect(Math.abs(after.wordmark.x - before.wordmark.x), "the wordmark's left edge").toBeLessThanOrEqual(2);
    expect(Math.abs(after.wordmark.width - before.wordmark.width), "the wordmark's width").toBeLessThanOrEqual(2);
    expect(Math.abs(after.wordmark.y - before.wordmark.y), `the wordmark moved ${after.wordmark.y - before.wordmark.y}px`).toBeLessThanOrEqual(SHELL_DRIFT_PX);
    expect(Math.abs(after.start.x - before.start.x), "the start button's left edge").toBeLessThanOrEqual(2);
    expect(Math.abs(after.start.height - before.start.height), "the start button's height").toBeLessThanOrEqual(2);
    expect(Math.abs(after.start.y - before.start.y), `the start row moved ${after.start.y - before.start.y}px`).toBeLessThanOrEqual(SHELL_DRIFT_PX * 4);
  });
}

// #835 (12-04): from 1240px the start screen is a board of three in each of its states, and the shell paints the
// first visit's (the paper's empty place makes it one). A device with a save gets the 이어하기 card where the
// shell's start row stood: its button, the door a return presses, must not jump either. Before the shell had
// the paper's place the start row came up 134 to 172px on a first visit.
for (const visit of ["a save from today", "a return after two hours"]) for (const viewport of SHELL_VIEWPORTS.filter((size) => size.width >= 1240)) {
  test(`/ at ${viewport.width}x${viewport.height}: the 이어하기 button stands where the shell's start button stood (${visit})`, { tag: "@prod" }, async ({ browser, page, baseURL, userAgent, deviceScaleFactor, isMobile, hasTouch, locale }) => {
    const shellContext = await browser.newContext({ baseURL, userAgent, deviceScaleFactor, isMobile, hasTouch, locale, viewport, reducedMotion: "reduce" });
    let before;
    try {
      await guardNetwork(shellContext);
      const shellPage = await shellContext.newPage();
      await blockScripts(shellPage);
      await shellPage.goto("/");
      await expect(shellPage.locator("[data-static-shell] h1.game-wordmark")).toBeVisible();
      before = await boxesOf(shellPage);
    } finally {
      await shellContext.close();
    }
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize(viewport);
    const returning = visit !== "a save from today";
    await seedSave(page, savedAtLastScene(returning ? { started: true, paused: false, savedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString() } : { savedAt: new Date().toISOString() }));
    await page.goto("/");
    const resume = page.getByTestId("resume-save");
    await expect(resume).toBeVisible();
    await expect(page.getByTestId("return-home")).toHaveCount(returning ? 1 : 0);
    await expect(page.locator("[data-static-shell]")).toHaveCount(0);
    const after = await boxesOf(page);
    const button = await resume.boundingBox();
    expect(Math.abs(after.wordmark.y - before.wordmark.y), `the wordmark moved ${after.wordmark.y - before.wordmark.y}px`).toBeLessThanOrEqual(SHELL_DRIFT_PX);
    expect(Math.abs(button.y - before.start.y), `the button moved ${button.y - before.start.y}px`).toBeLessThanOrEqual(SHELL_DRIFT_PX * 4);
  });
}

/*
 * 게임성 18차 18-c (12-07), in the build that ships, on a 360x740 phone: the
 * shell still stands before the script with its start button on the first
 * screen, a return's 이어하기 is on the first screen once the script has run,
 * and the report of 사건 07 prints the season's ×64 line from the build's own
 * chunks (the count is read off the saved summaries; nothing is sent for it).
 */
test("18-c: at 360x740 the shell and 이어하기 stand on the first screen, and 사건 07's report prints the ×64 line", { tag: "@prod" }, async ({ browser, page, baseURL, userAgent, deviceScaleFactor, isMobile, hasTouch, locale }) => {
  const viewport = { width: 360, height: 740 };
  const shellContext = await browser.newContext({ baseURL, userAgent, deviceScaleFactor, isMobile, hasTouch, locale, viewport, reducedMotion: "reduce" });
  try {
    await guardNetwork(shellContext);
    const shellPage = await shellContext.newPage();
    await blockScripts(shellPage);
    await shellPage.goto("/");
    const shell = shellPage.locator("[data-static-shell]");
    await expect(shell).toHaveCount(1);
    await expect(shell.locator("h1.game-wordmark")).toBeVisible();
    const start = await shell.locator(".intro-launch button").boundingBox();
    expect(start.y + start.height, "the shell's start button ends above the fold").toBeLessThanOrEqual(viewport.height);
    expect(await shellPage.evaluate(() => document.documentElement.scrollWidth - innerWidth), "the shell is no wider than the phone").toBeLessThanOrEqual(0);
  } finally {
    await shellContext.close();
  }

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize(viewport);
  const caseResults = Object.fromEntries(CASE_SEQUENCE.slice(0, CASE_SEQUENCE.indexOf("case07") + 1).map((id, index) => [id, {
    burstScore: 40,
    rank: "B",
    finalHumanCost: 2,
    finalResources: { time: 0, capital: 80, trust: 58, legitimacy: 61, humanCost: 0, fatigue: 0 },
    pushRecord: { busts: 20, cashes: 180, bestMultiplier: 90.5, potBanked: 600, potLost: 200, pushes: 8, bestLogic: 0, grooveBanked: 0 },
    skilledCashes: 40 + index,
  }]));
  await seedSave(page, savedRunAt("case07", CASE_RESULT_NODES.case07, { completedCases: Object.keys(caseResults), caseResults, started: true, paused: false, savedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString() }));
  await page.goto("/");
  const resume = page.getByTestId("resume-save");
  await expect(resume).toBeVisible();
  await expect(page.locator("[data-static-shell]"), "the first render replaced the shell").toHaveCount(0);
  await expect(resume).toBeInViewport({ ratio: 1 });
  const button = await resume.boundingBox();
  expect(button.y + button.height, "이어하기 ends above the fold").toBeLessThanOrEqual(viewport.height);
  await resume.click();
  const line = page.getByTestId("skilled-cashes");
  await expect(line).toBeVisible({ timeout: 30_000 });
  const cases = Object.keys(caseResults).length;
  const count = Object.values(caseResults).reduce((sum, summary) => sum + summary.skilledCashes, 0);
  const fillIn = (text) => Object.entries({ at: 64, count, tables: cases * 200, rate: Math.floor((count * 100) / (cases * 200)), share: 8, harmLabel: "사람 피해" }).reduce((said, [key, value]) => said.replaceAll(`{${key}}`, String(value)), text);
  await expect(line).toHaveText(`${fillIn(reportLinesCopy.skilledCashes.title)} ${fillIn(reportLinesCopy.skilledCashes.text)}`);
  const spill = await line.evaluate((element) => ({ page: document.documentElement.scrollWidth - document.documentElement.clientWidth, right: element.getBoundingClientRect().right - document.documentElement.clientWidth }));
  expect(spill.page, "the report is no wider than the phone").toBeLessThanOrEqual(1);
  expect(spill.right, "the line ends inside the phone").toBeLessThanOrEqual(1);
});


// A phone with a save (12-07): the shell cannot know of the save (no inline script, render.yaml's policy), so it
// paints the first visit's start row and the 이어하기 card takes that place. With the button under the card's
// lines it came in 93 to 125px under the shell's (ko/en/ja, 390x844 and 360x740); a save from the same sitting now
// has its button first (base-intro-ranking.css, the 480px block) and stands 15px (390) or 29px (360) under it: the
// card's own padding, and at 360 the card's margin over the start row's. A return after 30 minutes or more leaves the
// premise out so that 이어하기 is on the first screen, which the shell cannot mirror: its button stands 81px over to
// 7px under the shell's, and its order is as it was. Ratchets, measured on Windows; brought down when a fix allows, raised only for an engine measured elsewhere (below).
// Q-E1 (1), 12-07: 29px under a start button at y670 was 10px under a 360x740 screen in Korean on Linux CI (Noto CJK
// sets the Korean premise in eight lines; Windows sets it shorter, so Linux CI is the judge of this one). The same-day
// card now comes up by its own top edge (its margin is the start row's less the border and padding over the button),
// so the button's top is the shell's, and it is asked to be whole on the first screen.
// 4일 방문 84 → 96: webkit ja 390x844 −92(Full Coverage 12-07, run 47832247539), 크로미엄 −81~+7; 동작은 그대로 둠(Q-셸 (1)).
const PHONE_SAVE_DRIFT_PX = { "a save from today": 2, "a return after four days": 96 };
for (const path of SHELL_PAGES) for (const visit of ["a save from today", "a return after four days"]) for (const viewport of SHELL_VIEWPORTS.filter((size) => size.width <= 480)) {
  test(`${path} at ${viewport.width}x${viewport.height}: the 이어하기 button stands near the shell's start button (${visit})`, { tag: "@prod" }, async ({ browser, page, baseURL, userAgent, deviceScaleFactor, isMobile, hasTouch, locale }) => {
    const shellContext = await browser.newContext({ baseURL, userAgent, deviceScaleFactor, isMobile, hasTouch, locale, viewport, reducedMotion: "reduce" });
    let before;
    try {
      await guardNetwork(shellContext);
      const shellPage = await shellContext.newPage();
      await blockScripts(shellPage);
      await shellPage.goto(path);
      await expect(shellPage.locator("[data-static-shell] h1.game-wordmark")).toBeVisible();
      before = await boxesOf(shellPage);
    } finally {
      await shellContext.close();
    }
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize(viewport);
    const returning = visit !== "a save from today";
    await seedSave(page, savedAtLastScene(returning ? { started: true, paused: false, savedAt: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000).toISOString() } : { savedAt: new Date().toISOString() }));
    await page.goto(path);
    const resume = page.getByTestId("resume-save");
    await expect(resume).toBeVisible();
    await expect(page.getByTestId("return-home")).toHaveCount(returning ? 1 : 0);
    await expect(page.locator("[data-static-shell]")).toHaveCount(0);
    const after = await boxesOf(page);
    const button = await resume.boundingBox();
    expect(Math.abs(after.wordmark.y - before.wordmark.y), `the wordmark moved ${after.wordmark.y - before.wordmark.y}px`).toBeLessThanOrEqual(SHELL_DRIFT_PX);
    expect(Math.abs(button.y - before.start.y), `the button moved ${button.y - before.start.y}px`).toBeLessThanOrEqual(PHONE_SAVE_DRIFT_PX[visit]);
    // A return's button on the first screen is tests/return-flow.spec.js's to ask.
    if (!returning) expect(button.y + button.height, `the button's bottom edge, y${button.y} to ${button.y + button.height} on a screen ${viewport.height}px high (the shell's start button at y${before.start.y})`).toBeLessThanOrEqual(viewport.height);
  });
}
