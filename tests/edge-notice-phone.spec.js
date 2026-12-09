import { expect, test } from "./helpers/network.js";
import { ACCESSIBILITY_SETTINGS_KEY, LOCALE_KEY } from "../src/appConfig.js";
import { CASE_START_NODES } from "../src/gameData.js";
import { startDebugNode } from "./helpers/gameFlow.js";

/**
 * The edge notice on a phone (Q-E1알림en 3안, 2026-12-09, EdgeNotice.jsx and
 * edge-pill.css): a one-line pill over the action bar, and on the KD은행
 * account band at the top when the pill would cover a card -- so it covers
 * no card of the hand, where it first comes up and with the hand scrolled to
 * the bar. Before it, English at 360x740 put the two-line bubble 52px over
 * the hand's last card (Linux CI probe, 사건 08's third press); that one is
 * the size that goes to the top, the others keep the corner.
 *
 * Each sets its own viewport and language, and a phone's layout is what is
 * measured: mobile-chromium only.
 */
const SIZES = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 412, height: 839 },
  { width: 740, height: 360 },
];
const TOP = new Set(["en 360x740"]);

/** The notice's box, where it sits, how many lines its words take, and the px of each card it covers. */
const read = (notice) =>
  notice.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const line = element.querySelector(".gx-edge-bubble > span");
    const name = element.querySelector(".gx-edge-bubble b");
    const lineHeight = parseFloat(getComputedStyle(line).lineHeight);
    const covered = [...document.querySelectorAll(".choices .choice")]
      .map((card) => card.getBoundingClientRect())
      .filter((b) => b.width > 0 && box.left < b.right && box.right > b.left && box.top < b.bottom && box.bottom > b.top)
      .map((b) => Math.round(Math.min(box.bottom, b.bottom) - Math.max(box.top, b.top)));
    return {
      place: element.dataset.place ?? "corner",
      top: Math.round(box.top),
      height: Math.round(box.height),
      lines: Math.round(line.getBoundingClientRect().height / lineHeight),
      oneRow: Math.abs(name.getBoundingClientRect().top - line.getBoundingClientRect().top) < lineHeight,
      covered,
      pointer: getComputedStyle(element).pointerEvents,
    };
  });

const settle = (notice) =>
  notice.evaluate(async (element) => {
    await Promise.all(element.getAnimations().map((animation) => animation.finished.catch(() => {})));
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });

for (const lang of ["ko", "en", "ja"]) {
  for (const size of SIZES) {
    const name = `${lang} ${size.width}x${size.height}`;
    test(`the edge notice on a phone covers no card and is one line: ${name}`, async ({ page }) => {
      test.skip(test.info().project.name !== "mobile-chromium", "a phone layout");
      await page.setViewportSize(size);
      await page.addInitScript(([key, code]) => localStorage.setItem(key, code), [LOCALE_KEY, lang]);
      // The table's slowest clock, so the third press comes well inside the window.
      await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: ACCESSIBILITY_SETTINGS_KEY, value: JSON.stringify({ tableTime: 2 }) });
      await startDebugNode(page, "case08", CASE_START_NODES.case08);
      await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
      await page.locator(".choices .choice:not([aria-disabled='true'])").first().click();
      const stage = page.getByTestId("gauntlet-stage");
      for (let press = 0; press < 3; press += 1) {
        await expect(stage).toHaveAttribute("data-status", "live");
        const gauge = await stage.getAttribute("data-gauge");
        await page.getByTestId("commit-push").click();
        await expect(stage).not.toHaveAttribute("data-gauge", gauge);
      }
      const notice = page.getByTestId("edge-notice");
      await expect(notice).toBeVisible();
      await expect(page.locator(".gx-edge-live")).toHaveAttribute("aria-live", "polite");
      await settle(notice);

      const first = await read(notice);
      expect(first.covered, "no card under the notice where it comes up").toEqual([]);
      expect(first.lines, "the line is one line").toBe(1);
      expect(first.oneRow, "the name and the line on one row").toBe(true);
      expect(first.pointer).toBe("none");
      expect(first.place).toBe(TOP.has(name) ? "top" : "corner");
      if (first.place === "top") {
        expect(first.top).toBe(0);
        expect(first.height).toBeLessThanOrEqual(24);
      } else {
        expect(first.height, "a pill, not the two-line bubble").toBeLessThanOrEqual(32);
      }

      // The hand scrolled to the bar under it: still no card covered, and the hand did not move for it.
      await page.evaluate(() => {
        scrollTo(0, document.scrollingElement.scrollHeight);
        document.querySelectorAll(".gx-act").forEach((element) => {
          element.scrollTop = element.scrollHeight;
        });
      });
      await settle(notice);
      const scrolled = await read(notice);
      expect(scrolled.covered, "no card under the notice with the hand at the bar").toEqual([]);
      expect(scrolled.lines).toBe(1);
    });
  }
}
