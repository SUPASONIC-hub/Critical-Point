import { expect, test } from "./helpers/network.js";
import { dismissProtocolBreach, startDebugNode } from "./helpers/gameFlow.js";
import { measureStakedTable, measureTable } from "./helpers/layout.js";
import { readJsonStorage, TEST_STORAGE_KEYS } from "./helpers/storage.js";

/**
 * A desk, a mouse and a keyboard (PC audit 2026-11-30): keys pressed fast
 * through a modal, the page behind one, Enter in the name field, and the
 * laptop sizes Windows' scaling makes.
 */

async function closeCaseOneIntoDraft(page) {
  await startDebugNode(page, "case01", "c1_aftershock");
  await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
  await page.locator(".choices .choice:not([aria-disabled='true'])").first().click();
  await page.getByTestId("commit-push").click();
  await page.getByTestId("commit-confirm").click();
  // The reveal is up: the page behind it is still.
  await expect(page.getByTestId("decision-next")).toBeVisible();
  expect(await isInert(page, ".music-controls"), "the music pills under the reveal").toBe(true);
  if (await page.locator(".kd-account").count()) expect(await isInert(page, ".kd-account"), "the account strip under the reveal").toBe(true);
  await page.getByTestId("decision-next").click();
  await page.locator(".next-case-panel button").click();
  await expect(page.getByTestId("relic-draft")).toBeVisible();
}

const isInert = (page, selector) => page.locator(selector).first().evaluate((node) => Boolean(node.closest("[inert]")));

test("Escape pressed fast through to the draft passes nothing, and Escape then Enter passes", async ({ page }) => {
  await closeCaseOneIntoDraft(page);
  const draft = page.getByTestId("relic-draft");
  // Mashed as the draft comes up: neither a pass nor a spend.
  for (const key of ["Escape", "Escape", "r", "b", "Escape"]) await page.keyboard.press(key);
  await expect(draft).toBeVisible();
  const saved = await readJsonStorage(page, TEST_STORAGE_KEYS.save);
  expect(saved.dynamics.relicOffer.length, "the offer still stands").toBeGreaterThan(0);
  expect(saved.dynamics.relics).toEqual([]);

  // Settled: Escape walks to the pass button and leaves the pass to Enter.
  const skip = draft.getByTestId("relic-skip");
  await expect(async () => {
    await page.keyboard.press("Escape");
    await expect(skip).toBeFocused({ timeout: 200 });
  }).toPass();
  await expect(draft).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(draft).toHaveCount(0);
  const after = await readJsonStorage(page, TEST_STORAGE_KEYS.save);
  expect(after.dynamics.relics).toEqual([]);
  expect(after.dynamics.relicOffer).toEqual([]);
});

test("the page behind the draft is inert, Tab stays in it, and it all comes back after", async ({ page }) => {
  await closeCaseOneIntoDraft(page);
  for (const selector of [".music-controls", ".kd-account"]) {
    if (await page.locator(selector).count()) expect(await isInert(page, selector), selector).toBe(true);
  }
  for (let press = 0; press < 25; press += 1) {
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => Boolean(document.activeElement?.closest("[data-testid='relic-draft']"))), `Tab ${press + 1} stays in the draft`).toBe(true);
  }
  await draftPass(page);
  await dismissProtocolBreach(page);
  expect(await isInert(page, ".music-controls"), "the pills are back").toBe(false);
  expect(await page.locator("[inert]").count(), "nothing is left inert").toBe(0);
});

async function draftPass(page) {
  const skip = page.getByTestId("relic-skip");
  await skip.click();
  await expect(page.getByTestId("relic-draft")).toHaveCount(0);
}

test("Enter in the name field moves on to the next setting and starts nothing", async ({ page }) => {
  await page.goto("/");
  const name = page.locator("#playerName");
  await name.fill("PC 테스터");
  await name.press("Enter");
  await expect(name).not.toBeFocused();
  expect(await page.evaluate(() => document.activeElement?.closest("#case-access-setup, .intro") !== null), "focus stays on the start page").toBe(true);
  await page.waitForTimeout(600);
  await expect(page.locator(".intro")).toBeVisible();
  await expect(page.locator(".game-shell, [data-testid='cold-opening']")).toHaveCount(0);
});

// A 1366x768 laptop at Windows' 125% and 1536x864 at 125%, then the plain laptop sizes.
for (const [width, height] of [[1093, 614], [1229, 691], [1366, 768], [1280, 720]]) {
  test(`a ${width}x${height} desk window has the two-pane table and every card above the dock`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await startDebugNode(page, "case01", "start");
    await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
    const columns = await page.locator(".gx-table").evaluate((table) => getComputedStyle(table).gridTemplateColumns.split(" ").length);
    expect(columns, "two panes").toBe(2);
    const layout = await measureTable(page);
    expect(layout.lastCard, `the last card ends ${layout.lastCard - layout.actionsTop}px under the dock`).toBeLessThanOrEqual(layout.actionsTop);
    expect(layout.widest).toBeLessThanOrEqual(layout.innerWidth + 1);
  });
}

// The 게시판 and the 랭킹 are two panes from 1240px (styles/app/pc-wide.css), drawn with CSS alone: Tab keeps
// the page's own order -- the way back, the left pane from its top, then the right pane.
test("Tab walks the two-pane board and ranking in the page's own order", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const backend = "https://e2e.supabase.co";
  const answer = (rows) => (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(rows) });
  await page.route(`${backend}/**`, answer([]));
  await page.route(`${backend}/rest/v1/board_posts**`, answer([
    { id: 2, nickname: "나중에 온 사람", body: "두 번째 글입니다.", created_at: "2026-09-28T09:00:00Z" },
    { id: 1, nickname: "먼저 온 사람", body: "끝까지 가 보세요.", created_at: "2026-09-27T09:00:00Z" },
  ]));
  await page.route(`${backend}/rest/v1/public_rankings**`, answer([{
    run_tag: "TABRUN01", player_name: "익명 분석관", case_id: "season-final", case_title: "SEASON 01 COMPLETE", completed_at: "2026-11-20T09:00:00Z", score: 80,
    summary: { burstScore: 80, rank: "A", primary: ["curiosity", 90], seasonComplete: true, averageResponseTime: 14, reframeCount: 2 },
  }]));
  await page.addInitScript((url) => {
    localStorage.setItem("critical-point-telemetry-url", url);
    localStorage.setItem("critical-point-telemetry-key", "anon");
  }, backend);
  /** The stops Tab makes inside `root`, from the heading the screen focuses, as short names. */
  const tabStops = async (root, names) => {
    const stops = [];
    for (let press = 0; press < 14; press += 1) {
      await page.keyboard.press("Tab");
      const stop = await page.evaluate(({ root, names }) => {
        const node = document.activeElement;
        if (!node?.closest(root)) return null;
        return names.find(([selector]) => node.matches(selector))?.[1] ?? null;
      }, { root, names });
      if (stop && !stops.includes(stop)) stops.push(stop);
    }
    return stops;
  };

  await page.goto("/");
  await page.getByRole("button", { name: "게시판" }).first().click();
  await expect(page.locator(".board-post")).toHaveCount(2);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  expect(await page.locator(".board-composer").evaluate((node) => getComputedStyle(node).position), "the two panes are drawn").toBe("sticky");
  // From the heading on: the back button is before it in the page, as it always was.
  expect(await tabStops(".board-page", [
    [".board-field input", "name"],
    [".board-field textarea", "words"],
    [".board-composer-actions button", "post"],
    ["[data-testid=board-report-toggle]", "report"],
  ])).toEqual(["name", "words", "post", "report"]);
  await page.keyboard.press("Shift+Tab");
  await page.getByRole("button", { name: "첫 화면으로 돌아가기" }).click();

  await page.getByRole("button", { name: "랭킹" }).first().click();
  await expect(page.locator(".ranking-row")).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  expect(await page.locator(".ranking-status-bar").evaluate((node) => getComputedStyle(node).position), "the two panes are drawn").toBe("sticky");
  expect(await tabStops(".ranking-page", [[".ranking-status-bar button", "make a record"]])).toEqual(["make a record"]);
  // Shift+Tab from the heading is the way back, over the left pane.
  await page.getByRole("heading", { level: 1 }).focus();
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByRole("button", { name: "첫 화면으로 돌아가기" })).toBeFocused();
});

// 1024x768 with a mouse (a small desk window): one column, narrower than the two panes. The room the bar takes
// had been lost to the page's 16px padding, and the laptop's height rules alone left the column 608px tall in
// 570px (styles/app/tablet-dock.css): case 01's first hand ended 18px under the bar, 41px with a card staked.
// A touch screen of this size has no such promise (it keeps the tablet's sizes and scrolls), so it is not read.
test("a 1024x768 window keeps every card above the action bar, open, with each card staked, and staked and pushed", async ({ page, hasTouch }) => {
  test.skip(hasTouch, "the short desk window's rules are a mouse's (pointer: fine)");
  await page.setViewportSize({ width: 1024, height: 768 });
  await startDebugNode(page, "case01", "start");
  await page.addStyleTag({ content: ".debug-overlay { display: none !important; } .gx-table { transform: none !important; }" });
  const open = await measureTable(page);
  expect(open.lastCard, `the open hand ends ${open.lastCard - open.actionsTop}px under the bar`).toBeLessThanOrEqual(open.actionsTop);
  for (const row of await measureStakedTable(page)) {
    expect(row.lastCard, `card ${row.staked} staked: ${row.lastCard - row.actionsTop}px under the bar`).toBeLessThanOrEqual(row.actionsTop);
  }
  const stage = page.getByTestId("gauntlet-stage");
  const card = page.locator(".choices .choice:not(.gx-card-wild):not([aria-disabled='true'])").first();
  await card.click();
  await card.locator(".gx-card-preview").waitFor();
  const gauge = await stage.getAttribute("data-gauge");
  await page.getByTestId("commit-push").click();
  await expect.poll(() => stage.getAttribute("data-gauge"), { message: "the push moved the gauge" }).not.toBe(gauge);
  await expect(stage, "the push did not end the hand").toHaveAttribute("data-status", "live");
  await page.locator(".gx-hand").evaluate(async (hand) => {
    await Promise.all(hand.getAnimations({ subtree: true }).filter((animation) => Number.isFinite(animation.effect?.getComputedTiming().endTime)).map((animation) => animation.finished.catch(() => {})));
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  const staked = await measureTable(page);
  expect(staked.lastCard, `staked and pushed, the last card ends ${staked.lastCard - staked.actionsTop}px under the bar`).toBeLessThanOrEqual(staked.actionsTop);
  expect(staked.widest).toBeLessThanOrEqual(staked.innerWidth + 1);
  expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight), "the page does not scroll").toBeLessThanOrEqual(0);
});

// A wide, tall monitor (PC 테스트 12-03, 1873x1066; styles/app/pc-wide-3.css): from 1600px by 900px the table is
// 1440px wide, a hand of four or fewer takes more of the height, and the read pane is a step larger. The table's
// rules are held, not eyeballed: one decision on one screen (no scroll), every card above the action bar with
// each card staked in turn, the clock and the wall's band on the screen, and the hand's heading unbroken (HAND and
// the count a line each; a mouse's key line of nine keys is 760px and still takes a second line of the 748px pane).
const WIDE_SCENES = [
  ["prologue01", "p1_ledger", 3],
  ["case01", "start", 4],
  ["case01", "c1_start_hold", 5],
];
for (const [width, height] of [[1873, 1066], [1600, 900]]) {
  test(`a ${width}x${height} monitor has the 1440px table with every hand above the dock, staked too, and no scroll`, async ({ page }) => {
    test.setTimeout(300_000);
    await page.setViewportSize({ width, height });
    for (const [caseId, nodeId, dealt] of WIDE_SCENES) {
      const where = `${nodeId} @ ${width}x${height}`;
      await startDebugNode(page, caseId, nodeId);
      await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
      const table = await page.evaluate(() => {
        const box = (selector) => document.querySelector(selector).getBoundingClientRect();
        const dock = box(".gx-actions");
        const onScreen = (rect) => rect.width > 0 && rect.top >= 0 && rect.bottom <= dock.top && rect.left >= 0 && rect.right <= window.innerWidth;
        return {
          width: Math.round(box(".gx-table").width),
          columns: getComputedStyle(document.querySelector(".gx-table")).gridTemplateColumns.split(" ").length,
          // Each part of the heading against its own type: its line height is `normal`, about 1.2 to 1.5 of the font size.
          headLines: [...document.querySelector(".gx-hand-head").children].map((part) => Math.round(part.getBoundingClientRect().height / (parseFloat(getComputedStyle(part).fontSize) * 1.45))),
          clock: Math.round(box(".gx-clock").width),
          clockOnScreen: onScreen(box(".gx-clock")),
          wallOnScreen: onScreen(box(".gx-gauge-band")),
          label: parseFloat(getComputedStyle(document.querySelector(".gx-card-label")).fontSize),
          scroll: document.documentElement.scrollHeight - window.innerHeight,
        };
      });
      expect(table.width, `${where}: the table's width`).toBe(Math.min(1440, width - 56));
      expect(table.columns, `${where}: two panes`).toBe(2);
      expect(Math.max(...table.headLines.slice(0, 2)), `${where}: HAND and the count of cards are a line each, unbroken`).toBe(1);
      expect(Math.max(...table.headLines), `${where}: the key line is two lines at most`).toBeLessThanOrEqual(2);
      expect(table.clock, `${where}: the clock is no smaller`).toBeGreaterThanOrEqual(72);
      expect(table.clockOnScreen, `${where}: the clock is on the screen`).toBe(true);
      expect(table.wallOnScreen, `${where}: the wall's band is on the screen`).toBe(true);
      expect(table.label, `${where}: the card's words are a step larger`).toBeGreaterThan(18);
      expect(table.scroll, `${where}: the page does not scroll`).toBeLessThanOrEqual(0);
      const open = await measureTable(page);
      expect(open.cards, `${where}: the hand dealt`).toBeGreaterThanOrEqual(dealt);
      expect(open.lastCard, `${where}: the last card ends ${open.lastCard - open.actionsTop}px under the dock`).toBeLessThanOrEqual(open.actionsTop);
      expect(open.widest, `${where}: wider than the screen`).toBeLessThanOrEqual(open.innerWidth + 1);
      for (const row of await measureStakedTable(page)) {
        expect(row.lastCard, `${where}, card ${row.staked} staked: ${row.lastCard - row.actionsTop}px under the dock`).toBeLessThanOrEqual(row.actionsTop);
        expect(row.widest, `${where}, card ${row.staked} staked: wider than the screen`).toBeLessThanOrEqual(row.innerWidth + 1);
      }
      expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight), `${where}: no scroll with a card staked`).toBeLessThanOrEqual(0);
    }
  });
}

// One pixel under either edge, and the laptops: the table they had.
test("under 1600px wide or 900px high the table keeps its 1240px and its type", async ({ page }) => {
  test.setTimeout(180_000);
  for (const [width, height] of [[1599, 900], [1600, 899], [1440, 900], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    await startDebugNode(page, "case01", "start");
    const table = await page.evaluate(() => ({
      width: Math.round(document.querySelector(".gx-table").getBoundingClientRect().width),
      label: parseFloat(getComputedStyle(document.querySelector(".gx-card-label")).fontSize),
      portrait: Math.round(document.querySelector(".gx-portrait").getBoundingClientRect().width),
    }));
    expect(table.width, `${width}x${height}: the table's width`).toBe(Math.min(1240, width - 56));
    expect(table.label, `${width}x${height}: the card's words`).toBe(18);
    expect(table.portrait, `${width}x${height}: the portrait`).toBeLessThanOrEqual(74);
  }
});
