import { expect, test } from "./helpers/network.js";
import { dismissProtocolBreach, startDebugNode } from "./helpers/gameFlow.js";
import { measureTable } from "./helpers/layout.js";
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
