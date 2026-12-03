import { expect, test } from "./helpers/network.js";
import { startDebugNode } from "./helpers/gameFlow.js";

/**
 * 12-02 접근성 (cp-archive 메모-20261202 접근성-점검 1·3·4·7·8·18): a phone on
 * its side (667x375, height 500 or less) folds the next threshold's flag and
 * 「결재까지 N판」 out of sight, the way .sr-only hides a line -- so both stay
 * in the accessibility tree, and 「지금 상황 듣기」 says them. And the unlock
 * cards move focus with the press: to 「다시 보기」 once folded, to the card's
 * title when opened again.
 *
 * 사건 05 `c5_voice` is three tables before its 결재 판, with the record's ×32
 * (heat 55) as its next threshold. Each sets its own viewport: @once.
 */

test("a phone on its side keeps the next threshold and 결재까지 N판 for a screen reader, and the status says them", { tag: "@once" }, async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 375 });
  await startDebugNode(page, "case05", "c5_voice");
  await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
  await page.locator(".choices .choice:not([aria-disabled='true'])").first().click();
  const stage = page.getByTestId("gauntlet-stage");
  await expect(stage).toHaveAttribute("data-status", "live");

  // Out of sight on this screen...
  // (clipped to a pixel as .sr-only is: Playwright's visibility does not read a parent's clip, so the box is measured)
  await expect(page.getByTestId("threshold-flag")).toHaveCount(1);
  const clipped = (locator) => locator.evaluate((element) => element.getBoundingClientRect().width);
  expect(await clipped(page.locator(".gx-th-row"))).toBeLessThanOrEqual(1);
  const step = page.getByTestId("case-step");
  await expect(step).toHaveText("결재까지 3판");
  expect(await clipped(step)).toBeLessThanOrEqual(1);
  // ...and still read: the flag's sentence with its last words, and the line.
  const tree = await stage.ariaSnapshot();
  expect(tree).toMatch(/다음 문턱 열기 55: 기록 열림, (\d+ 남음|밀면 넘을 수 있음|밀면 넘음)/);
  expect(tree).toContain("결재까지 3판");
  // No page scroll from the folded rows.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);

  // 지금 상황 듣기 (key I's button): the numbers, then what the table shows past its reading row.
  const voice = page.getByTestId("table-voice");
  await page.getByTestId("table-listen").click();
  await expect(voice).toContainText(/심박 (\d+|교란) · 결재까지 3판 · 다음 문턱 열기 55: 기록 열림, /);
});

test("the unlock card moves focus with the press: 「다시 보기」 once folded, the title when opened again", { tag: "@once" }, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await startDebugNode(page, "prologue05", "p5_start", { openTable: false });
  await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
  const cards = page.getByTestId("unlock-cards");
  await expect(cards).toBeVisible();
  // The practice's buttons are a group named by its question; the slots are said by their line alone.
  const practice = cards.getByTestId("unlock-practice-relics");
  await expect(practice.getByRole("group")).toHaveAccessibleName(/도구 하나를 골라/);
  await expect(practice.locator(".gx-unlock-slots")).not.toHaveAttribute("aria-label");

  await cards.getByTestId("unlock-card-next").click();
  const again = cards.getByTestId("unlock-card-again");
  await expect(again).toBeFocused();
  await again.click();
  await expect(cards.locator(".gx-unlock-title")).toBeFocused();
});

// 16: 「Sign-off in 3 hands」 now names its unit; on the narrowest phone the stack under the pot's label stays inside the pot.
test("English 「Sign-off in N hands」 fits beside the pot on a 360 phone", { tag: "@once" }, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/?debug=1&lang=en");
  await startDebugNode(page, "case05", "c5_voice", { navigate: false });
  await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
  const step = page.getByTestId("case-step");
  await expect(step).toHaveText("Sign-off in 3 hands");
  const fits = await step.evaluate((line) => {
    const head = line.closest(".gx-pot-head").parentElement.getBoundingClientRect();
    const own = line.getBoundingClientRect();
    return { right: own.right, room: head.right, scroll: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });
  expect(fits.right, JSON.stringify(fits)).toBeLessThanOrEqual(fits.room + 1);
  expect(fits.scroll).toBeLessThanOrEqual(1);
});
