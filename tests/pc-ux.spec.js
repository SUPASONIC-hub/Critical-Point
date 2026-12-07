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
