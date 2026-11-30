import { expect, test } from "./helpers/network.js";
import { startDebugNode } from "./helpers/gameFlow.js";

/**
 * 9-f 「다음 문턱」 (src/gauntlet/nextThreshold.js, NextThreshold.jsx): on a
 * table that plays the rules, the heat bar carries one tick at the nearest
 * threshold ahead and a flag under it. The flag says how far it is, and once
 * the next push's top reaches it, 「밀면 넘음」 in red -- read here at the
 * smallest phone the layout is held to, where the flag must stay inside the
 * bar, and the speaker's portrait on screen on a Pixel 7.
 *
 * 사건 05 counts the audit (heat 40) and its wall band starts above it, so a
 * push made while the flag is not in reach can never reach the wall: the walk
 * stops at the first 「밀면 넘음」 without risking a BUST. It sets its own
 * viewport, so it is @once: the phone project would only run it again.
 */

const box = (locator) => locator.evaluate((element) => {
  const { left, right, top, bottom } = element.getBoundingClientRect();
  return { left, right, top, bottom };
});

test("the next threshold's flag counts down, then says a push crosses it", { tag: "@once" }, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await startDebugNode(page, "case05", "c5_voice");
  await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
  await page.locator(".choices .choice:not([aria-disabled='true'])").first().click();

  const stage = page.getByTestId("gauntlet-stage");
  const flag = page.getByTestId("threshold-flag");
  const tick = page.getByTestId("threshold-tick");
  await expect(flag).toBeVisible();
  await expect(tick).toHaveCount(1);

  for (let press = 0; press < 8 && (await flag.getAttribute("data-reach")) === null; press += 1) {
    await expect(flag).toHaveText(/\d+ 남음$/);
    const gauge = await stage.getAttribute("data-gauge");
    await page.getByTestId("commit-push").click();
    await expect.poll(() => stage.getAttribute("data-gauge")).not.toBe(gauge);
  }

  await expect(flag).toHaveAttribute("data-reach", "");
  await expect(flag).toHaveText(/밀면 넘음$/);
  await expect(tick).toHaveClass(/is-reach/);
  await expect(stage).toHaveAttribute("data-status", "live");

  // Inside the bar's ends, and the tick's x within the flag.
  const track = await box(page.locator(".gx-gauge-track"));
  const hung = await box(flag);
  const mark = await box(tick);
  expect(hung.left).toBeGreaterThanOrEqual(track.left - 1);
  expect(hung.right).toBeLessThanOrEqual(track.right + 1);
  expect(mark.left).toBeGreaterThanOrEqual(hung.left - 2);
  expect(mark.left).toBeLessThanOrEqual(hung.right + 2);
  // No page-wide overflow. At 740 tall the short-phone rules fold the portrait
  // away, as on main; on a phone over 800 tall (Pixel 7) the row the flag
  // takes must not push it off screen.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  await page.setViewportSize({ width: 412, height: 839 });
  await expect(flag).toBeVisible();
  await expect(page.locator(".gx-portrait")).toBeInViewport();
});
