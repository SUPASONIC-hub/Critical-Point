import { expect, test } from "./helpers/network.js";
import { startDebugNode } from "./helpers/gameFlow.js";

/**
 * 9-f 「다음 문턱」 (src/gauntlet/nextThreshold.js, NextThreshold.jsx): on a
 * table that plays the rules, the heat bar carries one tick at the nearest
 * threshold ahead and a flag under it. The flag says how far it is; once the
 * next push's top reaches it, 「밀면 넘을 수 있음」; once its least step does,
 * 「밀면 넘음」 in red -- read here at the smallest phone the layout is held
 * to, where the flag must stay inside the bar, and with the speaker's portrait
 * on screen on a Pixel 7.
 *
 * 사건 05's next threshold is the record's ×32 (heat 55, RULES_MARK 11). The
 * walk only pushes while the next push's top lands short of the wall band's
 * near end (56 on this board), and lets the clock's creep carry the heat the
 * rest of the way -- under the band, so it never risks a BUST. It sets its own
 * viewport, so it is @once: the phone project would only run it again.
 */

const PINNED_RUN_UUID = "00000000-0000-4000-8000-000000000000";

const box = (locator) => locator.evaluate((element) => {
  const { left, right } = element.getBoundingClientRect();
  return { left, right };
});

test("the next threshold's flag counts down, then says a push crosses it", { tag: "@once" }, async ({ page }) => {
  test.setTimeout(90_000);
  // The page's clock, held once the card is staked and moved by hand: the
  // table's seconds are spent only where the walk says, however loaded the
  // machine (a wall clock let the table run out under a slow run).
  await page.clock.install();
  await page.addInitScript((uuid) => {
    Object.defineProperty(globalThis.crypto, "randomUUID", { configurable: true, value: () => uuid });
  }, PINNED_RUN_UUID);
  await page.setViewportSize({ width: 360, height: 740 });
  await startDebugNode(page, "case05", "c5_voice");
  await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
  await page.locator(".choices .choice:not([aria-disabled='true'])").first().click();
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1_000));
  const move = async (ms) => {
    for (let moved = 0; moved < ms; moved += 250) await page.clock.fastForward(250);
  };

  const stage = page.getByTestId("gauntlet-stage");
  const flag = page.getByTestId("threshold-flag");
  const tick = page.getByTestId("threshold-tick");
  await expect(flag).toBeVisible();
  await expect(tick).toHaveCount(1);
  await expect(flag).toHaveText(/^×32 기록 · \d+ 남음$/);
  // On a Pixel 7 (over 800 tall) the row the flag takes must not push the
  // portrait off screen; at 740 tall the short-phone rules fold it away, as on main.
  await page.setViewportSize({ width: 412, height: 839 });
  await expect(page.locator(".gx-portrait")).toBeInViewport();
  await page.setViewportSize({ width: 360, height: 740 });

  // Inside the bar's ends, and the tick's x within the flag.
  const track = await box(page.locator(".gx-gauge-track"));
  const hung = await box(flag);
  const mark = await box(tick);
  expect(hung.left).toBeGreaterThanOrEqual(track.left - 1);
  expect(hung.right).toBeLessThanOrEqual(track.right + 1);
  expect(mark.left).toBeGreaterThanOrEqual(hung.left - 2);
  expect(mark.left).toBeLessThanOrEqual(hung.right + 2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);

  const stepMax = Number((await page.getByTestId("commit-push").textContent()).match(/~(\d+)/)[1]);
  const wallMin = Number((await page.locator(".gx-band-label").first().textContent()).match(/(\d+)\s*[-–]/)[1]);
  expect(wallMin, "the walk needs the band to start past ×32's heat").toBeGreaterThan(55);
  for (let press = 0; press < 8 && (await flag.getAttribute("data-reach")) === null; press += 1) {
    const gauge = Number(await stage.getAttribute("data-gauge"));
    if (gauge + stepMax >= wallMin) break;
    await page.getByTestId("commit-push").click();
    await move(250);
    await expect.poll(async () => Number(await stage.getAttribute("data-gauge"))).not.toBe(gauge);
  }

  // A push may have landed past 「밀면 넘을 수 있음」 straight to 「밀면 넘음」 (its least step already reaching 55).
  await expect(flag).toHaveAttribute("data-reach", /^(maybe|sure)$/);
  if ((await flag.getAttribute("data-reach")) === "maybe") {
    await expect(flag).toHaveText(/^×32 기록 · 밀면 넘을 수 있음$|^×32 기록 · 밀면 넘음$/);
    await expect(tick).toHaveClass(/is-maybe|is-reach/);
  }

  // The creep, not a push: the heat climbs until the least step reaches 55,
  // a quarter second of the table's clock at a time.
  for (let moved = 0; moved < 30_000 && (await flag.getAttribute("data-reach")) !== "sure"; moved += 250) await move(250);
  await expect(flag).toHaveAttribute("data-reach", "sure");
  await expect(flag).toHaveText(/^×32 기록 · 밀면 넘음$/);
  await expect(tick).toHaveClass(/is-reach/);
  await expect(stage).toHaveAttribute("data-status", "live");
});
