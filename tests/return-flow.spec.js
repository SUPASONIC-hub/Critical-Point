import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./helpers/network.js";
import { clickElement, completeCurrentCase, dismissProtocolBreach, openIntroDrawer, startDebugNode, TRANSITION_TIMEOUT_MS } from "./helpers/gameFlow.js";
import { acceptConfirms } from "./helpers/dialogs.js";
import { savedRunAt, seedSave } from "./helpers/seededSave.js";
import { readJsonStorage, TEST_STORAGE_KEYS } from "./helpers/storage.js";
import { LAST_PLAY_KEY, LAST_VISIT_KEY } from "../src/appConfig.js";
import { CASE_RESULT_NODES, CASE_SEQUENCE, CASE_START_NODES } from "../src/gameData.js";
import { ENDING_GATES } from "../src/gameConstants.js";
import reportLinesCopy from "../src/copy/reportLines.js";
import returnHomeCopy from "../src/copy/returnHome.js";
import edgeCopy from "../src/copy/edge.js";
import sceneRatesCopy from "../src/copy/sceneRates.js";
import { LISTENING_BUST_SHARE } from "../src/viewModels/reportViewModels.js";
import enScreens from "../src/locales/en/screens/index.js";
import jaScreens from "../src/locales/ja/screens/index.js";
import { RULES_MARK, RULES_MARK_KEY } from "../src/gauntlet/gauntletEngine.js";
import { SIGN_ENDING_WEIGHT, SIGN_HALF_COUNT, SIGN_HALF_WEIGHT, SIGN_NAME_ENDING, SIGN_TERMS_ENDING, SKILL_HARM_QUARTER, SKILL_HARM_SHARE, SKILL_HARM_SHARE_THIRTY_FIVE } from "../src/gauntlet/nextTableRules.js";

/**
 * 재방문 동선 Q1 (2026-11-30 「전부 1」, src/returnVisit.js): a run left 30
 * minutes ago or more opens on the start screen as a paused save, 이어하기 (or
 * Enter) takes it back in one press, and a live table comes back as it stood.
 * A reload inside 30 minutes still goes straight back into the scene.
 */

const HOUR = 60 * 60 * 1000;
const startedRun = (savedAt) => savedRunAt("case02", "c2_logs", { started: true, paused: false, savedAt: new Date(savedAt).toISOString() });

for (const viewport of [{ width: 390, height: 844 }, { width: 360, height: 740 }, { width: 412, height: 839 }, { width: 1366, height: 768 }]) {
  test(`a run left two hours ago opens on the start screen with 이어하기 on the first screen (${viewport.width}x${viewport.height})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await seedSave(page, startedRun(Date.now() - 2 * HOUR));
    await page.goto("/");
    const resume = page.getByTestId("resume-save");
    await expect(resume).toBeVisible();
    await expect(resume).toBeInViewport({ ratio: 1 });
    await expect(page.locator(".game-shell")).toHaveCount(0);
    // Written back as 「저장하고 나가기」 leaves it.
    await expect.poll(async () => (await readJsonStorage(page, TEST_STORAGE_KEYS.save))?.paused).toBe(true);
    expect((await readJsonStorage(page, TEST_STORAGE_KEYS.save)).started).toBe(false);
    await resume.click();
    await expect(page.locator(".game-shell")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
    const resumed = await readJsonStorage(page, TEST_STORAGE_KEYS.save);
    expect(resumed.started).toBe(true);
    expect(resumed.nodeId).toBe("c2_logs");
  });
}

test("Enter on a return's start screen is 이어하기, and the funnel counts the screen and the press", { tag: "@once" }, async ({ page }) => {
  await seedSave(page, startedRun(Date.now() - 26 * HOUR));
  await page.goto("/");
  await expect(page.getByTestId("resume-save")).toBeVisible();
  await expect.poll(async () => (await readJsonStorage(page, "critical-point-return-tally-v1"))?.home).toBe(1);
  await page.locator("body").press("Enter");
  await expect(page.locator(".game-shell")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  const tally = await readJsonStorage(page, "critical-point-return-tally-v1");
  expect(tally.resume).toBe(1);
  expect(tally.resumeMs).toHaveLength(1);
});

test("a return puts the case's person in the message list unread once, and the front page is the case's article", { tag: "@once" }, async ({ page }) => {
  await seedSave(page, savedRunAt("case05", "c5_voice", { started: true, paused: false, savedAt: new Date(Date.now() - 3 * HOUR).toISOString() }));
  await page.goto("/");
  const block = page.getByTestId("return-home");
  await expect(block).toBeVisible();
  await expect(page.getByTestId("return-home-bubble")).toHaveCount(2);
  await expect(page.getByTestId("return-home-unread")).toHaveText("안 읽은 톡 2개");
  await expect(page.getByTestId("today-front-story")).toHaveAttribute("data-case", "case05");
  // From 1240px (pc-home.css, 12-04) the three stand side by side under the title: the card | the paper | the messages, top to top.
  const box = async (target) => (typeof target === "string" ? page.getByTestId(target) : target).boundingBox();
  const wide = { card: await box(page.locator(".resume-panel").first()), paper: await box("today-front"), messages: await box("return-home-messages") };
  expect(Math.abs(wide.card.y - wide.paper.y), "the card and the paper share a top").toBeLessThanOrEqual(1);
  expect(Math.abs(wide.paper.y - wide.messages.y), "the paper and the messages share a top").toBeLessThanOrEqual(1);
  expect(wide.card.x + wide.card.width).toBeLessThanOrEqual(wide.paper.x);
  expect(wide.paper.x + wide.paper.width).toBeLessThanOrEqual(wide.messages.x);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), "the board stays inside the screen").toBeLessThanOrEqual(0);
  // The order of Q4 on a tablet or a phone: the card, then the paper, then the messages.
  await page.setViewportSize({ width: 1024, height: 768 });
  const top = async (testId) => (await box(testId)).y;
  expect(await top("resume-save")).toBeLessThan(await top("today-front"));
  expect(await top("today-front")).toBeLessThan(await top("return-home-messages"));
  await page.setViewportSize({ width: 1280, height: 720 });
  // A reload adds nothing: the lines are in the list already.
  await page.reload();
  await expect(page.getByTestId("return-home-bubble")).toHaveCount(2);
  await expect(page.getByTestId("return-home-unread")).toHaveText("안 읽은 톡 2개");
  expect((await readJsonStorage(page, "critical-point-inbox-v1")).list).toHaveLength(2);
  await page.getByTestId("return-home-messages").click();
  await expect(page.getByTestId("message-inbox")).toBeVisible();
  await expect(page.getByTestId("message-inbox-item")).toHaveCount(2);
  await page.getByTestId("message-inbox-close").click();
  await expect(page.getByTestId("return-home-unread")).toHaveText("새 톡 없음");
  await expect.poll(async () => (await readJsonStorage(page, "critical-point-return-tally-v1"))?.inbox).toBe(1);
});

test("a reload five minutes after the last play goes straight back into the scene", async ({ page }) => {
  await seedSave(page, startedRun(Date.now() - 5 * 60 * 1000));
  await page.goto("/");
  await expect(page.locator(".game-shell")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  await expect(page.getByTestId("resume-save")).toHaveCount(0);
});

test("a live table left for two hours comes back as it stood, through the start screen", { tag: "@once" }, async ({ page }) => {
  await startDebugNode(page, "case02", "c2_logs");
  await dismissProtocolBreach(page);
  await page.locator(".choices .choice:not([aria-disabled='true'])").first().click();
  await page.getByTestId("commit-push").click();
  const stage = page.getByTestId("gauntlet-stage");
  await expect(stage).toHaveAttribute("data-status", "live");
  // The tab is closed (pagehide writes the window as suspended), and a new one
  // opens two hours later: its save is aged before the app reads it.
  const later = await page.context().newPage();
  // The page's hide stamps the last play as well (#725 리뷰 3), so it is aged with the save.
  await later.addInitScript(({ key, playKey }) => {
    const save = JSON.parse(localStorage.getItem(key) || "null");
    if (!save || save.started !== true) return;
    save.savedAt = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    localStorage.setItem(key, JSON.stringify(save));
    if (localStorage.getItem(playKey) !== null) localStorage.setItem(playKey, save.savedAt);
  }, { key: TEST_STORAGE_KEYS.save, playKey: LAST_PLAY_KEY });
  // runBeforeUnload does not wait for the page to go: its pagehide writes the save and the last play as of now, and
  // under load that write landed after the new tab had aged them, so the load was no return (12-04). Wait until it is gone.
  const gone = page.waitForEvent("close");
  await page.close({ runBeforeUnload: true });
  await gone;
  await later.goto("/");
  const resume = later.getByTestId("resume-save");
  await expect(resume).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  const paused = await readJsonStorage(later, TEST_STORAGE_KEYS.save);
  expect(paused.started).toBe(false);
  expect(paused.dynamics.suspended?.window?.pushes, "the live window is kept in the run").toBe(1);
  await resume.click();
  await expect(later.locator(".game-shell")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  await dismissProtocolBreach(later);
  await expect(later.getByTestId("gauntlet-stage")).toHaveAttribute("data-status", "live");
  await expect(later.locator(".gx-card.selected")).toHaveCount(1);
});

// #725 리뷰 1 (12-02): a story between cases never writes the season save, so
// 35 minutes into 사건 14-1 a reload read the save's time (사건 14's close) and
// opened a return's start screen. The story keeps the last play itself.
test("35 minutes into a story between cases, a reload goes back in, not to a return's start screen", { tag: "@once" }, async ({ page }) => {
  test.setTimeout(180_000);
  await startDebugNode(page, "case14", "c14_aftershock");
  await completeCurrentCase(page);
  await clickElement(page.getByTestId("next-case-button"), "into 사건 14-1");
  await expect(page.getByTestId("side-case-screen")).toHaveAttribute("data-side-node", "s3_start", { timeout: TRANSITION_TIMEOUT_MS });
  // 35 minutes in: the season save was last written as 사건 14 closed, and the story's own stamp is as old.
  const aged = new Date(Date.now() - 35 * 60 * 1000).toISOString();
  await page.evaluate(
    ({ saveKey, playKey, at }) => {
      const save = JSON.parse(localStorage.getItem(saveKey));
      localStorage.setItem(saveKey, JSON.stringify({ ...save, savedAt: at }));
      localStorage.setItem(playKey, at);
    },
    { saveKey: TEST_STORAGE_KEYS.save, playKey: LAST_PLAY_KEY, at: aged },
  );
  // The page goes away mid-story (its pagehide keeps the last play) and opens again, without the debug tools.
  await page.goto("/");
  // Back to the report, as a reload left a story before #725, its door still leading into the story.
  await expect(page.getByTestId("story-link")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  await expect(page.getByTestId("return-home")).toHaveCount(0);
  expect((await readJsonStorage(page, TEST_STORAGE_KEYS.save)).savedAt, "the season save was not written by the story").toBe(aged);
  expect(await readJsonStorage(page, "critical-point-return-tally-v1")).toBeNull();
});

// #725 리뷰 2 (12-02): 「새로 시작」 on a return's start screen kept the old
// run's 「돌아옴」 lines unread in the new season, and its tally for the new
// season's first row.
test("새로 시작 from a return's start screen starts the message list and the return tally over", { tag: "@once" }, async ({ page }) => {
  await seedSave(page, savedRunAt("case05", "c5_voice", { started: true, paused: false, savedAt: new Date(Date.now() - 3 * HOUR).toISOString() }));
  await page.goto("/");
  await expect(page.getByTestId("return-home-bubble")).toHaveCount(2);
  await expect.poll(async () => (await readJsonStorage(page, "critical-point-return-tally-v1"))?.home).toBe(1);
  expect((await readJsonStorage(page, "critical-point-inbox-v1")).list).toHaveLength(2);
  await acceptConfirms(page);
  await clickElement(page.getByTestId("start-first-case"), "새로 시작");
  await expect(page.locator(".game-shell")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  await expect.poll(async () => (await readJsonStorage(page, TEST_STORAGE_KEYS.save))?.runId).not.toBe("e2e-seeded-run");
  const inbox = await readJsonStorage(page, "critical-point-inbox-v1");
  expect((inbox?.list ?? []).filter((item) => String(item?.id ?? "").startsWith("return-")), "the old run's 돌아옴 lines").toEqual([]);
  expect(await readJsonStorage(page, "critical-point-return-tally-v1")).toBeNull();
});

/** The page going to the background or coming back, as the browser tells it. */
async function setPageVisibility(page, state) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => value });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => value === "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
}

// #725 리뷰 3·4 (12-02): a phone reading a scene writes no save as it goes to
// another app, so the hide stamps the last play; and a tab come back to after
// two hours without a reload opens a return's start screen, as a load does.
test("a tab hidden for two hours opens a return's start screen when it is shown again", { tag: "@once" }, async ({ page }) => {
  await seedSave(page, startedRun(Date.now() - 60 * 1000));
  await page.goto("/");
  await expect(page.locator(".game-shell")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  const before = Date.now();
  await setPageVisibility(page, "hidden");
  const stamp = await page.evaluate((key) => localStorage.getItem(key), LAST_PLAY_KEY);
  expect(Date.parse(stamp), "the hide is the last play").toBeGreaterThanOrEqual(before - 1000);
  // Two hours in the background: the save and the stamp as old as that.
  const aged = new Date(Date.now() - 2 * HOUR).toISOString();
  await page.evaluate(
    ({ saveKey, playKey, at }) => {
      const save = JSON.parse(localStorage.getItem(saveKey));
      localStorage.setItem(saveKey, JSON.stringify({ ...save, savedAt: at }));
      localStorage.setItem(playKey, at);
    },
    { saveKey: TEST_STORAGE_KEYS.save, playKey: LAST_PLAY_KEY, at: aged },
  );
  await setPageVisibility(page, "visible");
  await expect(page.getByTestId("resume-save")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  await expect(page.getByTestId("return-home")).toBeVisible();
  await expect(page.locator(".game-shell")).toHaveCount(0);
  const paused = await readJsonStorage(page, TEST_STORAGE_KEYS.save);
  expect(paused.started).toBe(false);
  expect(paused.savedAt, "the runtime did not write the run as just played").toBe(aged);
  await expect.poll(async () => (await readJsonStorage(page, "critical-point-return-tally-v1"))?.home).toBe(1);
  await page.getByTestId("resume-save").click();
  await expect(page.locator(".game-shell")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  expect((await readJsonStorage(page, TEST_STORAGE_KEYS.save)).nodeId).toBe("c2_logs");
});

test("a tab hidden for a minute goes on where it was when it is shown again", { tag: "@once" }, async ({ page }) => {
  await seedSave(page, startedRun(Date.now() - 2 * HOUR));
  await page.goto("/");
  await expect(page.getByTestId("resume-save")).toBeVisible();
  await page.getByTestId("resume-save").click();
  await expect(page.locator(".game-shell")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  // The last choice two hours back (a long read), then a minute in another app: the hide is the last play.
  await page.evaluate((saveKey) => {
    const save = JSON.parse(localStorage.getItem(saveKey));
    localStorage.setItem(saveKey, JSON.stringify({ ...save, savedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString() }));
  }, TEST_STORAGE_KEYS.save);
  await setPageVisibility(page, "hidden");
  await setPageVisibility(page, "visible");
  await page.waitForTimeout(500);
  await expect(page.locator(".game-shell")).toBeVisible();
  await expect(page.getByTestId("resume-save")).toHaveCount(0);
});

// #725 리뷰 5 (12-02): a preference set on a return's start screen wrote the
// save's time as now, and a reload opened the plain start screen.
test("a consent tick on a return's start screen keeps the return through a reload", { tag: "@once" }, async ({ page }) => {
  const savedAt = new Date(Date.now() - 3 * HOUR).toISOString();
  await seedSave(page, savedRunAt("case05", "c5_voice", { started: true, paused: false, savedAt }));
  await page.goto("/");
  await expect(page.getByTestId("return-home")).toBeVisible();
  await openIntroDrawer(page, ".data-info-panel");
  const consentCheckbox = page.locator(".consent-box input");
  await expect(consentCheckbox).not.toBeChecked();
  await consentCheckbox.check();
  await expect.poll(async () => (await readJsonStorage(page, TEST_STORAGE_KEYS.save))?.dataConsent).toBe(true);
  expect((await readJsonStorage(page, TEST_STORAGE_KEYS.save)).savedAt, "the last play is kept").toBe(savedAt);
  await page.reload();
  await expect(page.getByTestId("return-home")).toBeVisible();
  await expect(page.getByTestId("resume-save")).toBeVisible();
  // Still the one return this tab counted.
  expect((await readJsonStorage(page, "critical-point-return-tally-v1"))?.home).toBe(1);
});

/**
 * 16-c 첫 시간 거울 and 16-d 돌아온 사람 (12-03, the user's (1)s): 사건 05's
 * report says the season's own BUST rate against the third door in one line,
 * and a return after four days says where the season stands in three rows
 * of the 이어하기 card. Both on a phone held upright and on its side: no
 * spill, and axe finds nothing in them.
 */
const DAY = 24 * HOUR;
const closedCase = (harm, busts, cashes) => ({
  burstScore: 40,
  rank: "B",
  finalHumanCost: harm,
  finalResources: { time: 0, capital: 80, trust: 58, legitimacy: 61, humanCost: 0, fatigue: 0 },
  pushRecord: { busts, cashes, bestMultiplier: 2.4, potBanked: 600, potLost: 200, pushes: 8, bestLogic: 0, grooveBanked: 0 },
});
const closedThrough = (caseId, make, through = false) =>
  Object.fromEntries(CASE_SEQUENCE.slice(0, CASE_SEQUENCE.indexOf(caseId) + (through ? 1 : 0)).map((id, index) => [id, make(index)]));

async function expectNoSpill(page, selector) {
  const spill = await page.evaluate((target) => {
    const box = document.querySelector(target).getBoundingClientRect();
    return { page: document.documentElement.scrollWidth - document.documentElement.clientWidth, right: box.right - document.documentElement.clientWidth, left: box.left };
  }, selector);
  expect(spill.page, "the page is no wider than the screen").toBeLessThanOrEqual(1);
  expect(spill.right, "the block ends inside the screen").toBeLessThanOrEqual(1);
  expect(spill.left).toBeGreaterThanOrEqual(0);
}

for (const viewport of [{ width: 360, height: 740 }, { width: 740, height: 360 }]) {
  test(`16-c: 사건 05's report reads the season's own BUST rate against the third door (${viewport.width}x${viewport.height})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    // Ten closed cases, 67 tables, 22 BUSTs.
    const caseResults = closedThrough("case05", (index) => closedCase(2, index % 5 < 4 ? 2 : 3, index % 2 ? 5 : 4), true);
    await seedSave(page, savedRunAt("case05", CASE_RESULT_NODES.case05, { completedCases: Object.keys(caseResults), caseResults }));
    await page.goto("/");
    await clickElement(page.getByTestId("resume-save"), "resume onto 사건 05's report");
    const mirror = page.getByTestId("first-hour-mirror");
    await expect(mirror).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
    const gate = String(Math.round(ENDING_GATES.collapseRecklessRate * 100));
    await expect(mirror).toHaveText(`${reportLinesCopy.standing.mirrorTitle} ${reportLinesCopy.standing.mirror.replaceAll("{tables}", "67").replaceAll("{busts}", "22").replaceAll("{rate}", "32").replaceAll("{gate}", gate).replaceAll("{heard}", "5")}`);
    await mirror.scrollIntoViewIfNeeded();
    await expectNoSpill(page, "[data-testid='first-hour-mirror']");
    const audit = await new AxeBuilder({ page }).include(".outcome-panel").analyze();
    expect(audit.violations).toEqual([]);
  });

  test(`16-d: a return after four days says where the season stands inside the 이어하기 card (${viewport.width}x${viewport.height})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const caseResults = closedThrough("case27", (index) => closedCase(index % 5 === 0 ? 12 : 9, 2, 6));
    await seedSave(page, savedRunAt("case27", CASE_START_NODES.case27, { caseResults, started: true, paused: false, savedAt: new Date(Date.now() - 4 * DAY).toISOString() }));
    await page.addInitScript(({ key, at }) => {
      if (sessionStorage.getItem("e2e-visit-seeded")) return;
      sessionStorage.setItem("e2e-visit-seeded", "1");
      localStorage.setItem(key, JSON.stringify({ at, sides: [] }));
    }, { key: LAST_VISIT_KEY, at: Date.now() - 4 * DAY });
    await page.goto("/");
    const seat = page.locator(".resume-panel").getByTestId("return-seat");
    await expect(seat).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
    await expect(page.locator(".resume-panel").getByRole("region", { name: returnHomeCopy.seat.title })).toBeVisible();
    await expect(seat.getByTestId("return-seat-case")).toHaveText("사건 27");
    await expect(seat.getByTestId("return-seat-collapse")).toContainText("%");
    await expect(seat.getByRole("img", { name: /%/ })).toHaveCount(1);
    await expect(seat.getByTestId("return-seat-nearest")).toBeVisible();
    await expectNoSpill(page, ".resume-panel");
    const audit = await new AxeBuilder({ page }).include(".resume-panel").analyze();
    expect(audit.violations).toEqual([]);
  });
}

// #828 (12-04): 이어하기 stays on the first screen with the season seat in the card. The seat stood inside
// the card's lines, above the button: on a 360x740 phone the button ended at 806 (ko), 873 (en), 869 (ja),
// and on a 390x844 one 4 and 10px under the fold in en and ja. It is a row of its own after the button now.
// From 1240px a return's start screen is a board of three whose card is stacked under 1600px: there the
// button is the card's first row (under the lines it ended at 752 on 1280x720 and 775 on 1366x768).
for (const viewport of [{ width: 360, height: 740 }, { width: 390, height: 844 }, { width: 412, height: 839 }, { width: 740, height: 360 }, { width: 1280, height: 720 }, { width: 1366, height: 768 }]) {
  for (const lang of ["ko", "en", "ja"]) {
    test(`16-d: with the season seat in the card, 이어하기 is on the first screen (${lang}, ${viewport.width}x${viewport.height})`, async ({ page }) => {
      await page.setViewportSize(viewport);
      const caseResults = closedThrough("case27", (index) => closedCase(index % 5 === 0 ? 12 : 9, 2, 6));
      await seedSave(page, savedRunAt("case27", CASE_START_NODES.case27, { caseResults, started: true, paused: false, savedAt: new Date(Date.now() - 4 * DAY).toISOString() }));
      await page.addInitScript(({ key, at }) => {
        if (sessionStorage.getItem("e2e-visit-seeded")) return;
        sessionStorage.setItem("e2e-visit-seeded", "1");
        localStorage.setItem(key, JSON.stringify({ at, sides: [] }));
      }, { key: LAST_VISIT_KEY, at: Date.now() - 4 * DAY });
      await page.goto(lang === "ko" ? "/" : `/?lang=${lang}`);
      const seat = page.locator(".resume-panel").getByTestId("return-seat");
      await expect(seat).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
      await expect(seat.locator("dl > div")).toHaveCount(3);
      await expect(page.getByTestId("return-home-messages")).toBeVisible();
      const resume = page.getByTestId("resume-save");
      await expect(resume).toHaveAttribute("aria-describedby", "resume-away");
      await expect(page.locator("#resume-away")).toBeVisible();
      const box = await resume.boundingBox();
      // A phone on its side (740x360) never had the card on its first screen: there the button stays beside the lines, above the seat.
      if (viewport.height > 400) {
        await expect(resume).toBeInViewport({ ratio: 1 });
        expect(box.y + box.height, "the button ends above the fold").toBeLessThanOrEqual(viewport.height);
      }
      expect((await seat.boundingBox()).y, "the seat's rows come under the button").toBeGreaterThanOrEqual(viewport.width > 480 && viewport.width < 1240 ? box.y : box.y + box.height);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), "no sideways scroll").toBeLessThanOrEqual(0);
    });
  }
}

test("16-d: a return after a day has no seat; the 이어하기 card is as it was", { tag: "@once" }, async ({ page }) => {
  await seedSave(page, savedRunAt("case27", CASE_START_NODES.case27, { caseResults: closedThrough("case27", () => closedCase(9, 2, 6)), started: true, paused: false, savedAt: new Date(Date.now() - 26 * HOUR).toISOString() }));
  await page.goto("/");
  await expect(page.getByTestId("resume-save")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  await expect(page.getByTestId("return-seat")).toHaveCount(0);
});

/**
 * 게임성 17차 17-c·17-b (12-04, the user's 「전부 1」), display only. 17-c: the
 * reports of 사건 07·12·18 read the mirror again -- 사건 05's BUST rate beside
 * the rate now and the season's own door. 17-b: a signed 8막 case's report and
 * the signature panel print the season's count so far, and the panel's count
 * moves with the choice (not choosing is conditions). In ko, en and ja, on a
 * phone upright and on its side: no spill, and axe finds nothing in them.
 */
const withLang = (path, lang) => (lang === "ko" ? path : `${path}?lang=${lang}`);
const WORDS = { ko: { reportLines: reportLinesCopy, edge: edgeCopy, sceneRates: sceneRatesCopy }, en: enScreens, ja: jaScreens };
const fillBlanks = (line, values) => Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), line);
const SIGN_NUMBERS = { nameNeed: SIGN_NAME_ENDING, termsNeed: SIGN_TERMS_ENDING, k: SIGN_ENDING_WEIGHT };

for (const { caseId, lang, viewport } of [
  { caseId: "case07", lang: "ko", viewport: { width: 360, height: 740 } },
  { caseId: "case07", lang: "ko", viewport: { width: 740, height: 360 } },
  { caseId: "case12", lang: "en", viewport: { width: 360, height: 740 } },
  { caseId: "case18", lang: "ja", viewport: { width: 390, height: 844 } },
]) {
  test(`17-c: ${caseId}'s report reads 사건 05's BUST rate beside the rate now and the door (${lang}, ${viewport.width}x${viewport.height})`, { tag: "@once" }, async ({ page }) => {
    await page.setViewportSize(viewport);
    // Up to 사건 05: 3 BUSTs in 10 tables a case (30%); after it 1 in 10.
    const until = CASE_SEQUENCE.indexOf("case05");
    const caseResults = closedThrough(caseId, (index) => (index <= until ? closedCase(2, 3, 7) : closedCase(2, 1, 9)), true);
    const cases = Object.keys(caseResults).length;
    const rate = Math.floor(((3 * (until + 1) + (cases - until - 1)) * 100) / (cases * 10));
    await seedSave(page, savedRunAt(caseId, CASE_RESULT_NODES[caseId], { completedCases: Object.keys(caseResults), caseResults }));
    await page.goto(withLang("/", lang));
    await clickElement(page.getByTestId("resume-save"), `resume onto ${caseId}'s report`);
    const mirror = page.getByTestId("first-hour-mirror");
    await expect(mirror).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    const words = WORDS[lang].reportLines.standing;
    const gate = Math.round(ENDING_GATES.collapseRecklessRate * 100);
    await expect(mirror).toHaveText(`${words.mirrorTitle} ${fillBlanks(words.mirrorAfter, { code: "05", then: 30, rate, gate })}`);
    await mirror.scrollIntoViewIfNeeded();
    await expectNoSpill(page, "[data-testid='first-hour-mirror']");
    const audit = await new AxeBuilder({ page }).include(".outcome-panel").analyze();
    expect(audit.violations).toEqual([]);
  });
}

test("17-c: 사건 06's report has no mirror line", { tag: "@once" }, async ({ page }) => {
  const caseResults = closedThrough("case06", () => closedCase(2, 3, 7), true);
  await seedSave(page, savedRunAt("case06", CASE_RESULT_NODES.case06, { completedCases: Object.keys(caseResults), caseResults }));
  await page.goto("/");
  await clickElement(page.getByTestId("resume-save"), "resume onto 사건 06's report");
  await expect(page.getByTestId("season-standing")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  await expect(page.getByTestId("first-hour-mirror")).toHaveCount(0);
  await expect(page.getByTestId("sign-count")).toHaveCount(0);
});

/**
 * Q-나 (12-04, src/gauntlet/listenLine.js): a season whose BUST rate stood near the third door when 사건 05 closed reads
 * one line on 사건 06's first board -- its rate, the door and what a listening hand does -- at the foot of the reading row.
 * It must not cost the table its first action: the first card and the action bar stay whole on the first screen, and
 * on a phone on its side the line is read out only (threshold.css hides the row's foot lines there).
 */
// The case as the season opens it (runLifecycle's startCaseNow): its open snapshot on the season's window, so the table is the case's first board.
const CASE06_OPEN = { windowIndex: 60, rulesMark: RULES_MARK, open: { caseId: "case06", windowIndex: 60 } };
const listenBoard = async (page, lang, busts, cashes) => {
  const caseResults = closedThrough("case05", () => closedCase(2, busts, cashes), true);
  await seedSave(page, savedRunAt("case06", CASE_START_NODES.case06, { caseResults, dynamics: CASE06_OPEN }));
  await page.goto(withLang("/", lang));
  await clickElement(page.getByTestId("resume-save"), "resume onto 사건 06's first page");
  await expect(page.locator(".game-shell")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  await dismissProtocolBreach(page);
  await expect(page.locator(".choices .choice:not([aria-disabled='true'])").first()).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
};

for (const { lang, viewport } of [
  { lang: "ko", viewport: { width: 360, height: 740 } },
  { lang: "en", viewport: { width: 390, height: 844 } },
  { lang: "ja", viewport: { width: 740, height: 360 } },
  { lang: "en", viewport: { width: 360, height: 740 } },
  { lang: "ja", viewport: { width: 390, height: 844 } },
  { lang: "ko", viewport: { width: 740, height: 360 } },
]) {
  test(`Q-나: 사건 06's first board reads the listening line and keeps its first action on the first screen (${lang}, ${viewport.width}x${viewport.height})`, { tag: "@once" }, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize(viewport);
    // Ten closed cases, 7 BUSTs in 20 tables each: 35%, past 0.8 of the door and under it.
    await listenBoard(page, lang, 7, 13);
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    const line = page.locator(".gx-gauge-read").getByTestId("listen-line");
    await expect(line).toHaveCount(1);
    const words = WORDS[lang].sceneRates;
    const blanks = { code: "05", rate: 35, gate: Math.round(ENDING_GATES.collapseRecklessRate * 100), heard: Math.round(LISTENING_BUST_SHARE * 100) };
    await expect(line.locator("[aria-hidden='true']")).toHaveText(fillBlanks(words.listen, blanks));
    await expect(line.locator(".sr-only")).toHaveText(fillBlanks(words.listenSpoken, blanks));
    const upright = viewport.height > 500;
    if (upright) {
      await expect(line).toBeInViewport({ ratio: 1 });
      // The sentence wraps inside the row and none of it is cut off (it was, at 360 and 390 wide, while it was kept on one line).
      expect(await line.evaluate((item) => { const row = item.parentElement.getBoundingClientRect(); const box = item.firstElementChild.getBoundingClientRect(); return item.scrollWidth - item.clientWidth <= 1 && box.left >= row.left - 1 && box.right <= row.right + 1; }), "the whole line inside the reading row").toBe(true);
      // A line of its own, inside the bar's ends.
      expect(await line.evaluate((item) => [...item.parentElement.children].filter((other) => other !== item && other.getClientRects().length && Math.abs(other.getBoundingClientRect().top - item.getBoundingClientRect().top) < 4).length)).toBe(0);
    } else {
      expect((await line.boundingBox()).height, "read out only on a phone on its side").toBeLessThanOrEqual(1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    // The first action, without a scroll: the first card of the hand and the action bar under it.
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    // Upright, the hand's first card too; on its side the hand is under the fold with or without the line, and the bar is the first action.
    if (upright) await expect(page.locator(".choices .choice:not([aria-disabled='true'])").first()).toBeInViewport({ ratio: 1 });
    if (upright) await expect(page.getByTestId("gauntlet-bpm")).toBeInViewport({ ratio: 1 });
    await expect(page.locator(".gx-actions")).toBeInViewport({ ratio: 1 });
    const audit = await new AxeBuilder({ page }).include(".gx-gauge-read").analyze();
    expect(audit.violations).toEqual([]);
  });
}

test("Q-나: a hand that already listens, and a story season, read no listening line on 사건 06's first board", { tag: "@once" }, async ({ page, context }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 360, height: 740 });
  // 1 BUST in 20 tables a case: 5%, clear of the door.
  await listenBoard(page, "ko", 1, 19);
  await expect(page.getByTestId("gauntlet-bpm")).toBeVisible();
  await expect(page.getByTestId("listen-line")).toHaveCount(0);
  // The same near-door season in story mode.
  const story = await context.newPage();
  await story.setViewportSize({ width: 360, height: 740 });
  const caseResults = closedThrough("case05", () => closedCase(2, 7, 13), true);
  await story.addInitScript(({ key, value }) => { if (!sessionStorage.getItem("e2e-story-seeded")) { sessionStorage.setItem("e2e-story-seeded", "1"); localStorage.clear(); localStorage.setItem(key, JSON.stringify(value)); } },
    { key: TEST_STORAGE_KEYS.save, value: savedRunAt("case06", CASE_START_NODES.case06, { caseResults, dynamics: { ...CASE06_OPEN, story: true } }) });
  await story.goto("/");
  await clickElement(story.getByTestId("resume-save"), "resume the story season onto 사건 06's first page");
  await expect(story.locator(".game-shell")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  await dismissProtocolBreach(story);
  await expect(story.getByTestId("gauntlet-bpm")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  await expect(story.getByTestId("listen-line")).toHaveCount(0);
});

const signedSeason = (caseId, signs) => ({ ...closedThrough(caseId, () => closedCase(2, 1, 9), true), ...Object.fromEntries(Object.entries(signs).map(([id, signed]) => [id, { ...closedCase(2, 1, 9), gauntlet: { signed } }])) });

for (const { lang, viewport } of [
  { lang: "ko", viewport: { width: 360, height: 740 } },
  { lang: "en", viewport: { width: 360, height: 740 } },
  { lang: "ja", viewport: { width: 740, height: 360 } },
]) {
  test(`17-b: a signed 8막 case's report prints the season's signature count (${lang}, ${viewport.width}x${viewport.height})`, { tag: "@once" }, async ({ page }) => {
    await page.setViewportSize(viewport);
    const caseResults = signedSeason("case46", { case44: "name", case46: "terms" });
    await seedSave(page, savedRunAt("case46", CASE_RESULT_NODES.case46, { completedCases: Object.keys(caseResults), caseResults, dynamics: { windowIndex: 300, rulesMark: RULES_MARK } }));
    await page.goto(withLang("/", lang));
    await clickElement(page.getByTestId("resume-save"), "resume onto 사건 46's report");
    const count = page.getByTestId("sign-count");
    await expect(count).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
    const words = WORDS[lang].reportLines.signCount;
    await expect(count).toHaveText(`${words.title} ${fillBlanks(words.text, { name: 1, terms: 1, ...SIGN_NUMBERS })}`);
    await expect(page.getByTestId("first-hour-mirror")).toHaveCount(0);
    await count.scrollIntoViewIfNeeded();
    await expectNoSpill(page, "[data-testid='sign-count']");
    const audit = await new AxeBuilder({ page }).include(".outcome-panel").analyze();
    expect(audit.violations).toEqual([]);
  });

  // A season stamped 35 or before keeps this panel to its end (36 signs by choice, on its own panel: the tests under these).
  test(`17-b: the signature panel of a season stamped 35 counts this case as it is signed now, and the count moves with the choice (${lang}, ${viewport.width}x${viewport.height})`, { tag: "@once" }, async ({ page }) => {
    await page.setViewportSize(viewport);
    const caseResults = signedSeason("case47", { case44: "name", case46: "terms" });
    await seedSave(page, savedRunAt("case48", CASE_START_NODES.case48, { caseResults, dynamics: { windowIndex: 300, rulesMark: 35, open: { caseId: "case48", windowIndex: 300 } } }));
    await page.goto(withLang("/", lang));
    await clickElement(page.getByTestId("resume-save"), "resume onto 사건 48's first page");
    const ask = page.getByTestId("sign-ask");
    await expect(ask).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
    const tally = page.getByTestId("sign-tally");
    const line = WORDS[lang].edge.sign.tally;
    // Not choosing is conditions: 사건 48 is counted with them from the start.
    await expect(page.getByTestId("sign-terms")).toHaveAttribute("aria-pressed", "true");
    await expect(tally).toHaveText(fillBlanks(line, { name: 1, terms: 2, ...SIGN_NUMBERS }));
    await expect(tally).toHaveAttribute("aria-live", "polite");
    // The count is under the buttons it reflects: above them it pushed them off a phone on its side (Linux CI probe, 740x360 ja: 362 > 360).
    // With the panel's top at the top of the screen, both buttons are whole on it.
    await ask.evaluate((element) => element.scrollIntoView({ block: "start" }));
    await expectNoSpill(page, "[data-testid='sign-ask']");
    await expect.poll(async () => (await page.getByTestId("sign-name").boundingBox()).height).toBeGreaterThanOrEqual(44);
    await expect(page.getByTestId("sign-name")).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId("sign-terms")).toBeInViewport({ ratio: 1 });
    expect((await tally.boundingBox()).y, "the count sits under the buttons").toBeGreaterThanOrEqual((await page.getByTestId("sign-terms").boundingBox()).y);
    const audit = await new AxeBuilder({ page }).include("[data-testid='sign-ask']").analyze();
    expect(audit.violations).toEqual([]);
    await page.getByTestId("sign-name").click();
    await expect(page.getByTestId("sign-name")).toHaveAttribute("aria-pressed", "true");
    await expect(tally).toHaveText(fillBlanks(line, { name: 2, terms: 1, ...SIGN_NUMBERS }));
    await expectNoSpill(page, "[data-testid='sign-ask']");
  });
}

test("17-b: a season begun before RULES_MARK 33 has no count in the signature panel", { tag: "@once" }, async ({ page }) => {
  await seedSave(page, savedRunAt("case48", CASE_START_NODES.case48, { dynamics: { windowIndex: 300, rulesMark: 32, open: { caseId: "case48", windowIndex: 300 } } }));
  await page.goto("/");
  await clickElement(page.getByTestId("resume-save"), "resume onto 사건 48's first page");
  await expect(page.getByTestId("sign-ask")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  await expect(page.getByTestId("sign-tally")).toHaveCount(0);
  await expect(page.getByTestId("sign-ending")).toHaveCount(0);
});

/**
 * 게임성 18차 18-c (12-07, 12-04 후보 1안), display only: under the mirror's
 * line, the reports of 사건 07·12·18 say how many of the season's tables were
 * cashed at ×64 or more and the share of their 사람 피해 such a table leaves.
 * In ko, en and ja on three phones, with a long season's numbers: the line is
 * the mirror's next sibling, nothing spills, axe finds nothing -- and the
 * start screen it is reached from still has 이어하기 on its first screen.
 */
const HARM_WORDS = { ko: "사람 피해", en: "Human cost", ja: "人的被害" };
/** A long season: 200 tables a case, 40 and more of them cashed at ×64 or more. */
const skilledSeason = (caseId, extra = {}) => {
  const until = CASE_SEQUENCE.indexOf("case05");
  return closedThrough(caseId, (index) => ({ ...closedCase(2, index <= until ? 60 : 20, index <= until ? 140 : 180), skilledCashes: 40 + index, ...extra }), true);
};
const skilledBlanks = (caseResults, lang, share = SKILL_HARM_SHARE_THIRTY_FIVE) => {
  const summaries = Object.values(caseResults);
  const count = summaries.reduce((sum, summary) => sum + summary.skilledCashes, 0);
  return { at: SKILL_HARM_QUARTER, count, tables: summaries.length * 200, rate: Math.floor((count * 100) / (summaries.length * 200)), share, harmLabel: HARM_WORDS[lang] };
};

for (const [caseId, lang] of [["case07", "ko"], ["case12", "en"], ["case18", "ja"]]) {
  for (const viewport of [{ width: 360, height: 740 }, { width: 390, height: 844 }, { width: 412, height: 839 }]) {
    test(`18-c: ${caseId}'s report prints the season's ×64 cashes under the mirror (${lang}, ${viewport.width}x${viewport.height})`, { tag: "@once" }, async ({ page }) => {
      await page.setViewportSize(viewport);
      const caseResults = skilledSeason(caseId);
      // A run left two hours ago: the return's start screen, whose 이어하기 the first screen holds (the tests at the top of this file).
      await seedSave(page, savedRunAt(caseId, CASE_RESULT_NODES[caseId], { completedCases: Object.keys(caseResults), caseResults, started: true, paused: false, savedAt: new Date(Date.now() - 2 * HOUR).toISOString() }));
      await page.goto(withLang("/", lang));
      // The start screen the report is reached from: 이어하기 whole on the first screen, nothing wider than the phone.
      const resume = page.getByTestId("resume-save");
      await expect(resume).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
      await expect(resume).toBeInViewport({ ratio: 1 });
      const button = await resume.boundingBox();
      expect(button.y + button.height, "이어하기 ends above the fold").toBeLessThanOrEqual(viewport.height);
      expect(button.height, "a touch target").toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), "no sideways scroll on the start screen").toBeLessThanOrEqual(0);
      await clickElement(resume, `resume onto ${caseId}'s report`);
      const line = page.getByTestId("skilled-cashes");
      await expect(line).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      const words = WORDS[lang].reportLines.skilledCashes;
      const numbers = skilledBlanks(caseResults, lang);
      expect(numbers.count, "a count of three or four figures").toBeGreaterThanOrEqual(400);
      await expect(line).toHaveText(`${fillBlanks(words.title, numbers)} ${fillBlanks(words.text, numbers)}`);
      // The standing line and the mirror are as they were, and this line is the mirror's next sibling.
      await expect(page.getByTestId("season-standing")).toBeVisible();
      await expect(page.getByTestId("first-hour-mirror")).toBeVisible();
      await expect(page.locator("[data-testid='first-hour-mirror'] + [data-testid='skilled-cashes']")).toHaveCount(1);
      await line.scrollIntoViewIfNeeded();
      await expectNoSpill(page, "[data-testid='skilled-cashes']");
      await expectNoSpill(page, "[data-testid='first-hour-mirror']");
      const audit = await new AxeBuilder({ page }).include(".outcome-panel").analyze();
      expect(audit.violations).toEqual([]);
    });
  }
}

test("18-c: a season stamped before RULES_MARK 35 reads its own share, and a hand that never reached ×64 reads 0", { tag: "@once" }, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const caseResults = closedThrough("case07", () => ({ ...closedCase(2, 1, 9), skilledCashes: 0, gauntlet: { [RULES_MARK_KEY]: 34 } }), true);
  await seedSave(page, savedRunAt("case07", CASE_RESULT_NODES.case07, { completedCases: Object.keys(caseResults), caseResults }));
  await page.goto("/");
  await clickElement(page.getByTestId("resume-save"), "resume onto 사건 07's report");
  const line = page.getByTestId("skilled-cashes");
  await expect(line).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  const words = reportLinesCopy.skilledCashes;
  const numbers = { at: SKILL_HARM_QUARTER, count: 0, tables: Object.keys(caseResults).length * 10, rate: 0, share: SKILL_HARM_SHARE, harmLabel: HARM_WORDS.ko };
  await expect(line).toHaveText(`${fillBlanks(words.title, numbers)} ${fillBlanks(words.text, numbers)}`);
});

for (const [caseId, why, extra] of [["case05", "the first mirror's report", {}], ["case06", "not an act's last case", {}], ["case07", "a story case", { assistStory: true }]]) {
  test(`18-c: no ×64 line on ${caseId} (${why})`, { tag: "@once" }, async ({ page }) => {
    const caseResults = skilledSeason(caseId, extra);
    await seedSave(page, savedRunAt(caseId, CASE_RESULT_NODES[caseId], { completedCases: Object.keys(caseResults), caseResults }));
    await page.goto("/");
    await clickElement(page.getByTestId("resume-save"), `resume onto ${caseId}'s report`);
    await expect(page.getByTestId("season-standing")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
    await expect(page.getByTestId("skilled-cashes")).toHaveCount(0);
  });
}

/**
 * Q-가 「서명 꼭 고르게」 + 18-b (RULES_MARK 36, the owner's Q-36 (1) and Q-서명란 (1) of 2026-12-07): in a season of 36 a
 * case that asks how to sign has neither way pressed, opens no table until one is chosen -- the page's button says the
 * signature line comes first, and pressing it (or the table's key) brings the panel up with the reason -- and draws the
 * season's two counts as steps of four, the third the half weight. The start screen and its 이어하기 are where they were.
 */
const SIGN_HALF = { ...SIGN_NUMBERS, half: SIGN_HALF_COUNT, h: SIGN_HALF_WEIGHT };
const signedByName = () => ({ ...closedCase(2, 1, 9), gauntlet: { signed: "name", tableRules: RULES_MARK } });
const namedTwice = () => ({ ...closedThrough("case47", () => closedCase(2, 1, 9), true), case44: signedByName(), case46: signedByName() });

for (const lang of ["ko", "en", "ja"]) {
  for (const viewport of [{ width: 390, height: 844 }, { width: 360, height: 740 }]) {
    test(`Q-가: a season of 36 signs 사건 48 by choice before its first table, and a third by name lights the half step (${lang}, ${viewport.width}x${viewport.height})`, { tag: "@once" }, async ({ page }) => {
      await page.setViewportSize(viewport);
      const byKeys = viewport.width === 390;
      await seedSave(page, savedRunAt("case48", CASE_START_NODES.case48, { started: true, paused: false, savedAt: new Date(Date.now() - 2 * HOUR).toISOString(), caseResults: namedTwice(), dynamics: { windowIndex: 300, rulesMark: RULES_MARK, open: { caseId: "case48", windowIndex: 300 } } }));
      await page.goto(withLang("/", lang));
      // The start screen (the static shell, then the app) is as it was: 이어하기 whole on the first screen.
      const resume = page.getByTestId("resume-save");
      await expect(resume).toBeVisible();
      await expect(resume).toBeInViewport({ ratio: 1 });
      await clickElement(resume, "resume onto 사건 48's first page");
      const ask = page.getByTestId("sign-ask");
      await expect(ask).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      const words = WORDS[lang].edge.sign;
      // The page as it opens: the speaker's portrait is drawn, and the button that opens the table is whole on the first screen.
      await expect(page.locator(".gx-speaker-frame")).toBeVisible();
      const open = page.getByTestId("open-table");
      await expect(open).toBeInViewport({ ratio: 1 });
      await expect(open).toHaveAttribute("aria-disabled", "true");
      await expect(page.getByTestId("open-note")).toHaveText(words.must);
      await expect(page.getByTestId("sign-name")).toHaveAttribute("aria-pressed", "false");
      await expect(page.getByTestId("sign-terms")).toHaveAttribute("aria-pressed", "false");
      await expect(page.locator("#gx-sign-ask")).toHaveText(words.questionMust);
      // The case is not counted until it is signed: two by name so far, and the three weights in words.
      const tally = page.getByTestId("sign-tally");
      await expect(tally).toHaveAttribute("aria-live", "polite");
      await expect(tally).toContainText(fillBlanks(words.meterName, { name: 2, ...SIGN_HALF }));
      await expect(tally).toContainText(fillBlanks(words.meterTerms, { terms: 0, ...SIGN_HALF }));
      await expect(page.getByTestId("sign-ending")).toHaveText(`${fillBlanks(words.ruleFull, SIGN_HALF)} · ${fillBlanks(words.ruleHalf, SIGN_HALF)} · ${words.ruleNone}`);
      const steps = tally.locator(".gx-sign-steps").first().locator("span");
      await expect(steps).toHaveCount(4);
      await expect(tally.locator(".gx-sign-steps").first().locator("span.is-on")).toHaveCount(2);
      await expect(steps.nth(2)).toHaveText(`+${SIGN_HALF_WEIGHT}`);
      await expect(steps.nth(3)).toHaveText(`+${SIGN_ENDING_WEIGHT}`);
      // No table before the choice: by the table's key or by the button, the briefing stays and the panel says why.
      await expect(page.getByTestId("sign-must")).toHaveCount(0);
      if (byKeys) await page.keyboard.press("w");
      else await open.click({ force: true });
      await expect(page.getByTestId("sign-must")).toHaveText(words.mustAlert);
      await expect(page.getByTestId("sign-must")).toHaveAttribute("role", "alert");
      await expect(page.getByTestId("scene-briefing")).toBeVisible();
      await expect(ask).toBeInViewport();
      // With the panel's top at the top of the screen: nothing wider than the screen, nothing cut, both buttons whole and 44px or taller.
      await ask.evaluate((element) => element.scrollIntoView({ block: "start" }));
      await expectNoSpill(page, "[data-testid='sign-ask']");
      expect(await ask.evaluate((panel) => [...panel.querySelectorAll("*")].filter((element) => element.scrollWidth > element.clientWidth + 1 && getComputedStyle(element).display !== "inline").length), "no line of the panel is cut").toBe(0);
      await expect.poll(async () => (await page.getByTestId("sign-name").boundingBox()).height).toBeGreaterThanOrEqual(44);
      await expect(page.getByTestId("sign-name")).toBeInViewport({ ratio: 1 });
      await expect(page.getByTestId("sign-terms")).toBeInViewport({ ratio: 1 });
      await expect(open).toBeInViewport({ ratio: 1 });
      const audit = await new AxeBuilder({ page }).include("[data-testid='sign-ask']").analyze();
      expect(audit.violations).toEqual([]);
      // Chosen (by the keyboard on one screen, the pointer on the other): counted at once, the third step lit, the table free to open.
      if (byKeys) {
        await page.getByTestId("sign-name").focus();
        await page.keyboard.press("Enter");
      } else await page.getByTestId("sign-name").click();
      await expect(page.getByTestId("sign-name")).toHaveAttribute("aria-pressed", "true");
      await expect(tally).toContainText(fillBlanks(words.meterName, { name: 3, ...SIGN_HALF }));
      await expect(tally.locator(".gx-sign-steps").first().locator("span.is-on")).toHaveCount(3);
      await expect(page.getByTestId("sign-must")).toHaveCount(0);
      await expect(page.getByTestId("open-note")).toHaveCount(0);
      await expect(open).not.toHaveAttribute("aria-disabled", "true");
      await expect.poll(async () => (await readJsonStorage(page, TEST_STORAGE_KEYS.save))?.dynamics?.open?.signed).toBe("name");
      await expectNoSpill(page, "[data-testid='sign-ask']");
      // It can still be changed before the first table, and then the table opens.
      await page.getByTestId("sign-terms").click();
      await expect(page.getByTestId("sign-terms")).toHaveAttribute("aria-pressed", "true");
      await expect(tally).toContainText(fillBlanks(words.meterTerms, { terms: 1, ...SIGN_HALF }));
      if (byKeys) {
        await page.getByTestId("sign-terms").blur();
        await page.keyboard.press("w");
      } else await open.click();
      await expect(page.getByTestId("scene-briefing")).toHaveCount(0);
      await expect(page.getByTestId("sign-ask")).toHaveCount(0);
    });
  }
}

test("Q-가: a season stamped 35 opens its table without a choice, 조건 pressed from the start", { tag: "@once" }, async ({ page }) => {
  await seedSave(page, savedRunAt("case48", CASE_START_NODES.case48, { dynamics: { windowIndex: 300, rulesMark: 35, open: { caseId: "case48", windowIndex: 300 } } }));
  await page.goto("/");
  await clickElement(page.getByTestId("resume-save"), "resume onto 사건 48's first page");
  await expect(page.getByTestId("sign-ask")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  await expect(page.getByTestId("sign-terms")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("sign-weights")).toHaveCount(0);
  await expect(page.getByTestId("open-note")).toHaveCount(0);
  await page.getByTestId("open-table").click();
  await expect(page.getByTestId("scene-briefing")).toHaveCount(0);
});
