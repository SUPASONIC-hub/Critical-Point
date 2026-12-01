import { expect, test } from "./helpers/network.js";
import { dismissProtocolBreach, resumeSavedRun } from "./helpers/gameFlow.js";
import { savedRunAt, seedSave } from "./helpers/seededSave.js";
import { nodes } from "../src/gameData.js";
import { FINALE_PREVIEW_NODE, previewFinaleAnswers } from "../src/finalePreview.js";
import { fill } from "../src/locale.js";
import seasonEndCopy from "../src/copy/seasonEnd.js";
import tableCopy from "../src/copy/table.js";
import enTable from "../src/locales/en/screens/table.js";
import jaTable from "../src/locales/ja/screens/table.js";

/**
 * 9-b 마지막 답 미리보기 (게임성 9차, 3안): on the finale's last scene each of
 * the three answers' cards names the ending the season closes on with it
 * (src/finalePreview.js; the rule itself is held in
 * tests/unit/finale-preview.test.mjs). Here: the line is on the card, names
 * the ending the preview reads for that save, and is there in every language.
 */
const RESOURCES = { time: 72, capital: 40, trust: 50, legitimacy: 50, humanCost: 0, fatigue: 10 };
const SAVE = savedRunAt("final", FINALE_PREVIEW_NODE, { resources: RESOURCES });
const CARDS = nodes[FINALE_PREVIEW_NODE].choices;
const PREVIEW = previewFinaleAnswers({ nodeId: FINALE_PREVIEW_NODE, cards: CARDS, caseResults: {}, resources: RESOURCES, discoveredClues: [], log: [] });

async function openAnswers(page, lang = "") {
  await seedSave(page, SAVE);
  await page.goto(lang ? `/?lang=${lang}` : "/");
  await resumeSavedRun(page);
  await dismissProtocolBreach(page);
  await expect(page.locator(".choices .choice").first()).toBeVisible({ timeout: 20_000 });
}

test("each last answer's card names the ending the season closes on with it", async ({ page }) => {
  await openAnswers(page);
  await expect(page.getByTestId("finale-preview-line")).toHaveCount(3);
  for (const card of CARDS) {
    const entry = PREVIEW[card.id];
    const line = page.locator(".choices .choice").filter({ hasText: card.label }).getByTestId("finale-preview-line");
    const words = fill(entry.steady ? tableCopy.finalePreview.toward : tableCopy.finalePreview.towardShaky, { ending: seasonEndCopy.names[entry.endingId] });
    await expect(line, card.id).toContainText(words);
    await expect(line, card.id).toContainText(tableCopy.finalePreview.srLabel.trim());
    expect(await line.evaluate((node) => node.classList.contains("is-shaky")), card.id).toBe(!entry.steady);
  }
});

for (const [lang, copy] of [["en", enTable], ["ja", jaTable]]) {
  test(`the line reads in ${lang}`, async ({ page }) => {
    await openAnswers(page, lang);
    const lines = page.getByTestId("finale-preview-line");
    await expect(lines).toHaveCount(3);
    const leads = [copy.finalePreview.toward, copy.finalePreview.towardShaky].map((line) => line.split("{ending}")[0].trim());
    const either = new RegExp(leads.map((lead) => lead.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"));
    for (let index = 0; index < 3; index += 1) await expect(lines.nth(index)).toContainText(either);
    await expect(lines.first()).toContainText(copy.finalePreview.srLabel.trim());
  });
}

test("no other scene's cards carry the line", async ({ page }) => {
  await seedSave(page, savedRunAt("final", "f_choice", { resources: RESOURCES }));
  await page.goto("/");
  await resumeSavedRun(page);
  await dismissProtocolBreach(page);
  await expect(page.locator(".choices .choice").first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("finale-preview-line")).toHaveCount(0);
});
