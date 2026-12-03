import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./helpers/network.js";
import { startDebugNode } from "./helpers/gameFlow.js";

/**
 * 14-a DISPLAY DRAFT (12-03): the case's paid looks left, seen on the gauge's
 * row in 1·2·3안 (TableNotices.jsx `readScoutCountDraft`, `?scoutcount=1|2|3`
 * and `&scoutleft=N` on the dev server). Not for main: the draft PR's own
 * check that each 안 keeps SCOUT's name holding what it shows (axe
 * label-in-name) and the row one line inside the gauge, on the phones the row
 * test in accessibility-settings.spec.js holds it to and on 640x360.
 *
 * With SCOUT_SHOTS set it also takes the comparison shots (the screen and
 * the row) into that folder.
 */

const SCENE = { caseId: "case05", nodeId: "c5_voice" };
const VARIANTS = ["1", "2", "3"];
const LEFTS = [5, 2, 0];
const CHECK_VIEWS = [
  { width: 360, height: 740, lang: "ko" },
  { width: 390, height: 844, lang: "en" },
  { width: 412, height: 839, lang: "ja" },
  { width: 640, height: 360, lang: "ko" },
  { width: 740, height: 360, lang: "ko" },
  { width: 844, height: 390, lang: "ko" },
  { width: 640, height: 360, lang: "en" },
  { width: 360, height: 740, lang: "ja" },
];
const SHOT_VIEWS = [
  { width: 360, height: 740, lang: "ko" },
  { width: 390, height: 844, lang: "en" },
  { width: 412, height: 839, lang: "ja" },
  { width: 640, height: 360, lang: "ko" },
  { width: 1280, height: 720, lang: "ko" },
];
const HIDE = ".debug-overlay { display: none !important; } *, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; }";

/** The table of 사건 05 with one card picked and one push made (the clock's rate in the row), the draft asked for. */
async function openRow(page, { width, height, lang }, variant, left) {
  await page.setViewportSize({ width, height });
  await page.goto(`/?debug=1&lang=${lang}&scoutcount=${variant}&scoutleft=${left}`);
  await startDebugNode(page, SCENE.caseId, SCENE.nodeId, { navigate: false });
  await page.addStyleTag({ content: HIDE });
  await expect(page.getByTestId("gauntlet-bpm")).toBeVisible();
  await page.keyboard.press("1");
  await page.keyboard.press("w");
  await expect(page.getByTestId("gauntlet-clock-heat")).toBeAttached();
}

/** The row at its widest (accessibility-settings.spec.js): parts on one line, inside the gauge. */
const measureRow = () => {
  const read = document.querySelector(".gx-gauge-read");
  read.querySelector("[data-testid='gauntlet-gauge']").textContent = "100";
  read.querySelector("[data-testid='gauntlet-bpm'] b").textContent = "190";
  read.querySelector("[data-testid='gauntlet-clock-heat'] b").textContent = "×2.20";
  const box = (element) => element.getBoundingClientRect();
  const bpm = read.querySelector("[data-testid='gauntlet-bpm']");
  return {
    overflow: read.scrollWidth - read.clientWidth,
    lines: [...read.children]
      .filter((part) => box(part).width > 1)
      .map((part) => (box(part).top + box(part).bottom) / 2)
      .sort((a, b) => a - b)
      .filter((middle, index, middles) => index === 0 || middle - middles[index - 1] > 4).length,
    right: Math.round(box(bpm).right),
    innerWidth,
  };
};

for (const variant of VARIANTS) {
  test(`14-a draft ${variant}안: SCOUT's name holds what the row shows, and the row stays one line`, { tag: "@once" }, async ({ page }) => {
    test.setTimeout(400_000);
    for (const view of CHECK_VIEWS) {
      for (const left of LEFTS) {
        const at = `${view.width}x${view.height} ${view.lang}, ${left} left`;
        await openRow(page, view, variant, left);
        if (variant === "1" || (variant === "3" && left <= 2)) await expect(page.getByTestId("scout-left"), at).toBeVisible();
        if (variant !== "1") await expect(page.getByTestId("scout-ticks"), at).toBeAttached();
        if (left > 0) await expect(page.getByTestId("commit-scout"), at).toHaveAccessibleName(new RegExp(`\\b${left}\\b|${left}번|${left}回`));
        const axe = await new AxeBuilder({ page }).include(".gx-gauge-read").withRules(["label-content-name-mismatch", "aria-hidden-focus", "color-contrast"]).analyze();
        expect.soft(axe.violations.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`), at).toEqual([]);
        const row = await page.evaluate(measureRow);
        // Soft, and said in the log: the draft wants the whole table of 안 × screen, not the first miss.
        console.log(`SCOUTCOUNT ${variant}안 ${at}: overflow ${row.overflow}, lines ${row.lines}, axe ${axe.violations.length}`);
        expect.soft(row.overflow, `${at}: the row is not wider than the gauge`).toBeLessThanOrEqual(0);
        expect.soft(row.lines, `${at}: the row is one line`).toBe(1);
        expect.soft(row.right, `${at}: the pulse is on the screen`).toBeLessThanOrEqual(row.innerWidth);
      }
    }
  });
}

test("14-a draft shots: the screen and the row, shipped and 1·2·3안", { tag: "@once" }, async ({ page }) => {
  // SCOUT_SHOTS=1: the 12-03 notes' folder; any other value is the folder.
  const asked = process.env.SCOUT_SHOTS;
  test.skip(!asked, "SCOUT_SHOTS names the folder for the comparison shots");
  const out = asked === "1" ? "D:/PRIVATES/Vibe coding/cp-archive/메모-20261203/scoutcount-shots" : asked;
  test.setTimeout(600_000);
  const { existsSync, readFileSync } = await import("node:fs");
  const kept = path.join(out, "overflow.json");
  const report = existsSync(kept) ? JSON.parse(readFileSync(kept, "utf8")) : {};
  for (const view of SHOT_VIEWS) {
    const size = `${view.width}x${view.height}-${view.lang}`;
    // SCOUT_SHOTS_ONLY=2,3: retake only those 안 (0 is the shipped row).
    const only = process.env.SCOUT_SHOTS_ONLY?.split(",");
    for (const [variant, lefts] of [["0", [5]], ...VARIANTS.map((v) => [v, LEFTS])].filter(([v]) => !only || only.includes(v))) {
      for (const left of lefts) {
        await openRow(page, view, variant, left);
        await page.evaluate(() => document.fonts.ready);
        const key = `${variant === "0" ? "지금" : `${variant}안`}-${left}-${size}`;
        await page.screenshot({ path: path.join(out, `${key}.png`), animations: "disabled", caret: "hide" });
        const read = await page.locator(".gx-gauge-read").boundingBox();
        await page.screenshot({
          path: path.join(out, `${key}-줄.png`),
          clip: { x: Math.max(0, read.x - 8), y: Math.max(0, read.y - 24), width: Math.min(view.width - Math.max(0, read.x - 8), read.width + 16), height: read.height + 40 },
          animations: "disabled",
          caret: "hide",
        });
        report[key] = await page.evaluate(measureRow);
      }
    }
  }
  const { writeFileSync } = await import("node:fs");
  writeFileSync(path.join(out, "overflow.json"), JSON.stringify(report, null, 2));
});
