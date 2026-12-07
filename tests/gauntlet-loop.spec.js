import { expect, test } from "./helpers/network.js";
import { ACCESSIBILITY_SETTINGS_KEY, LOCALE_KEY, MESSAGE_INBOX_KEY } from "../src/appConfig.js";
import { CASE_RESULT_NODES, CASE_START_NODES } from "../src/gameCases.js";
import { isResourceGain } from "../src/gameConstants.js";
import { nodeOrders, nodes } from "../src/gameData.js";
import { FRACTURE_MIN_BURN } from "../src/gauntlet/gauntletEngine.js";
import { START_HEAT_DRAW } from "../src/gauntlet/nextTableRules.js";
import { getLogicDirection, LOGIC_DIRECTIONS } from "../src/gauntlet/logicStreak.js";
import { getDirectionName } from "../src/gauntlet/tableReadout.js";
import { isSignNode, STORY_AUTO_HEAT } from "../src/gauntlet/storyAutoCash.js";
import { isClosingScene } from "../src/gauntlet/holdConfirm.js";
import { getAwayBridge } from "../src/viewModels/sceneBridge.js";
import koRunLines from "../src/copy/runLines.js";
import enRunLines from "../src/locales/en/screens/runLines.js";
import jaRunLines from "../src/locales/ja/screens/runLines.js";
import { bustStakedCard, cashStakedCard, clickElement, dismissProtocolBreach, expectSceneMinutes, findSkippedSceneWalk, openRevealDetails, startDebugNode, TRANSITION_TIMEOUT_MS, waitForEntrance } from "./helpers/gameFlow.js";
import { readJsonStorage, TEST_STORAGE_KEYS } from "./helpers/storage.js";
import { FIVE_RELICS, LAYOUT_VIEWPORTS, measureTable, OVERCLOCKED_BOARD, openBrokenBoard, SEALED_BOARD } from "./helpers/layout.js";

/**
 * The gauntlet's promises, in a browser.
 *
 * Each test is one thing the table says it does: the decision fits on the
 * screen, a push visibly compounds the pot, a bust takes the pot and says so,
 * the next board is broken in a way the player can see, and none of it goes
 * silent for a player who asked for less motion.
 */

/** The debug overlay is harness chrome; on a phone it sits over the action bar. */
async function openTable(page, caseId, nodeId) {
  await startDebugNode(page, caseId, nodeId);
  await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
}

/**
 * A season begun before RULES_MARK 17 (its save marked 16): 16's ladder, with
 * OVERCLOCK in 사건 01, and no start heat of a window's own (9-a), so a board
 * opens at the heat its schema says. For the tests that read OVERCLOCK in
 * 사건 01 or race a wall from a set heat.
 */
const BEFORE_SEVENTEEN = Object.freeze({ rulesMark: 16 });

async function readNumber(locator) {
  return Number((await locator.textContent()).replace(/[^\d.]/g, ""));
}

async function pushUntilBust(page) {
  const stage = page.getByTestId("gauntlet-stage");
  for (let press = 0; press < 20; press += 1) {
    if ((await stage.getAttribute("data-status")) !== "live") break;
    // The table can close between the read above and the press -- its own
    // clock runs out, and that is a bust too. The button is then disabled, and
    // a press with no limit waited on it until the test timed out (seen on the
    // phone project, late in a run of the whole file, 2026-10-08). A press that
    // cannot land is let go; the status below is what is asserted.
    await page
      .getByTestId("commit-push")
      .click({ timeout: 2_000 })
      .catch(() => {});
  }
  await expect(stage).toHaveAttribute("data-status", "bust");
}

/**
 * Four scenes of 사건 01 in a row, read off the graph: a card leaning one way
 * (사람 or 자리, C-3) is on the table in each of the first three (the card to
 * hold the direction with), and in the fourth it is there beside a card
 * leaning the other way. The cards are found by their words, not their place:
 * the hand is dealt shuffled.
 */
function findStreakWalk(caseId = "case01") {
  const results = new Set(Object.values(CASE_RESULT_NODES));
  const playable = (node) => (node?.choices ?? []).filter((choice) => choice.type !== "reframe" && !choice.requiredAuthority);
  for (const startId of nodeOrders[caseId]) {
    for (const type of LOGIC_DIRECTIONS) {
      const held = [];
      let nodeId = startId;
      while (held.length < 3) {
        const card = playable(nodes[nodeId]).find((choice) => getLogicDirection(choice) === type && !results.has(choice.next) && nodes[choice.next]?.caseId === caseId);
        if (!card) break;
        held.push({ nodeId, label: card.label });
        nodeId = card.next;
      }
      const last = playable(nodes[nodeId]);
      const same = last.find((choice) => getLogicDirection(choice) === type);
      const other = last.find((choice) => LOGIC_DIRECTIONS.includes(getLogicDirection(choice)) && getLogicDirection(choice) !== type);
      if (held.length === 3 && same && other) return { caseId, type, held, last: { nodeId, same: same.label, other: other.label, otherType: getLogicDirection(other) } };
    }
  }
  return null;
}

const cardOf = (page, label) => page.locator(".choices .choice").filter({ has: page.getByTestId("card-label").filter({ hasText: new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`) }) });
const clockOf = async (page) => Number(await page.locator(".gx-clock b").textContent());

/** Pushes once (so no COLD FEET seals the next hand), cashes, and reads the reveal's line about the streak. */
async function cashForStreak(page) {
  await page.getByTestId("commit-push").click();
  await page.getByTestId("commit-confirm").click();
  await expect(page.getByTestId("decision-next")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  // A case with no rule left to introduce keeps the ledger behind 자세히; 사건 01 opens OVERCLOCK
  // since C-4 and shows it open (`openRevealDetails` asks either way).
  await openRevealDetails(page);
  return page.getByTestId("consequence-ledger").locator("article", { hasText: "논리 콤보" }).locator("b");
}

async function nextScene(page, nodeId) {
  await clickElement(page.getByTestId("decision-next"), "next scene");
  await expect.poll(async () => (await readJsonStorage(page, TEST_STORAGE_KEYS.save)).nodeId, { timeout: TRANSITION_TIMEOUT_MS }).toBe(nodeId);
  await dismissProtocolBreach(page);
  await expect(page.getByTestId("commit-push")).toBeEnabled({ timeout: TRANSITION_TIMEOUT_MS });
}

test("three cards of one direction in a row grow the logic streak and the pot shows what it pays; the other direction with no rise in pressure ends it; LOCK costs clock", async ({ page }) => {
  test.setTimeout(180_000);
  const walk = findStreakWalk();
  expect(walk, "사건 01 still has four scenes in a row that deal one direction").not.toBeNull();
  // "사람 쪽" or "자리 쪽": the tag prints the word, and " 쪽" for a reader and a wider card.
  const typeName = `${getDirectionName(walk.type)} 쪽`;
  const line = page.getByTestId("gauntlet-logic");
  const bonus = page.getByTestId("gauntlet-logic-bonus");
  await openTable(page, walk.caseId, walk.held[0].nodeId);

  // Before a card is staked: nothing held, nothing paid, and every card says its direction.
  await expect(line).toHaveAttribute("data-streak", "0");
  await expect(line).toContainText("콤보 0");
  await expect(bonus).toHaveCount(0);
  const cards = page.locator(".choices .choice");
  await expect(cards.getByTestId("card-type")).toHaveCount(await cards.count());
  await expect(cardOf(page, walk.held[0].label)).toHaveAccessibleName(new RegExp(`방향 ${typeName}`));

  // The first two build the hold: 1/3, 2/3. The pot is not paid for them yet.
  for (const [index, scene] of walk.held.slice(0, 2).entries()) {
    await cardOf(page, scene.label).click();
    await expect(line).toHaveAttribute("data-move", "build");
    await expect(line).toContainText(`${index + 1}/3`);
    await expect(line).toContainText("쌓는 중");
    await expect(bonus).toHaveCount(0);
    await expect(await cashForStreak(page)).toContainText(`${typeName} ${index + 1}/3`);
    await nextScene(page, walk.held[index + 1].nodeId);
  }

  // The third grows it: the card's tag is lit and says so, the HUD shows the streak it will leave, and the pot is paid on it.
  const third = cardOf(page, walk.held[2].label);
  await expect(third.getByTestId("card-type")).toHaveAttribute("data-move", "grow");
  await expect(third.getByTestId("card-type")).toHaveClass(/is-on/);
  await expect(third).toHaveAccessibleName(new RegExp(`방향 ${typeName} ?\\(콤보 이어 감\\)`));
  await third.click();
  await expect(line).toHaveAttribute("data-streak", "1");
  await expect(line).toContainText("3/3");
  await expect(line).toContainText("이어 감");
  await expect(bonus).toHaveText("콤보 1.06");
  await expect(page.getByTestId("commit-push")).toHaveAccessibleDescription(new RegExp(`논리 콤보 1, 배율 1\\.06배\\. ${typeName} 3/3\\. 이 카드로 이어 감`));
  await expect(page.getByTestId("commit-confirm")).toHaveAccessibleDescription(/논리 콤보 1, 배율 1\.06배/);
  await expect(await cashForStreak(page)).toHaveText(new RegExp(`^${typeName}을 이어 갔다\\. 논리 콤보 1, 배율 ×1\\.06\\.$`));
  await expect(page.locator(".gx-reveal-gain")).toContainText("× 콤보 1.06");
  let saved = await readJsonStorage(page, TEST_STORAGE_KEYS.save);
  expect(saved.dynamics.logic).toMatchObject({ streak: 1, best: 1, type: walk.type, held: 3 });
  expect(saved.log.at(-1).threshold.logic).toMatchObject({ move: "grow", streak: 1, bonus: 1.06 });
  expect(saved.log.at(-1).threshold.logic.pot).toBeGreaterThan(0);
  expect(saved.log.at(-1).handLine.label).toBe("LOGIC STREAK");
  expect([saved.log.at(-1).tempoBonus, saved.log.at(-1).threshold.tempo], "neither line an older build wrote is written").toEqual([undefined, undefined]);
  await nextScene(page, walk.last.nodeId);

  // The fourth scene: the held direction would grow it again, the other ends it -- the last three closed cold, so nothing rose.
  await expect(line).toHaveAttribute("data-streak", "1");
  await expect(line).not.toContainText("전환 가능");
  await expect(bonus).toHaveText("콤보 1.06");
  await expect(cardOf(page, walk.last.same).getByTestId("card-type")).toHaveAttribute("data-move", "grow");
  const other = cardOf(page, walk.last.other);
  await expect(other.getByTestId("card-type")).toHaveAttribute("data-move", "break");
  await expect(other.getByTestId("card-type")).not.toHaveClass(/is-on/);
  await other.click();
  await expect(line).toHaveAttribute("data-streak", "0");
  await expect(line).toContainText("끊김");
  await expect(bonus).toHaveCount(0);

  // LOCK is a plain press: it charges, and the table's clock pays for it.
  const lock = page.getByTestId("commit-focus");
  await expect(lock.locator("small")).toHaveText("0 · −1.5초");
  const before = await clockOf(page);
  await lock.click();
  await lock.click();
  await expect(page.getByTestId("gauntlet-focus")).toContainText("STRIKE 37");
  expect(await clockOf(page)).toBeLessThanOrEqual(before - 3);
  await expect(page.locator(".gx-grade, .gx-beat-ring")).toHaveCount(0);

  await expect(await cashForStreak(page)).toHaveText(new RegExp(`^열기가 오르지 않았는데 ${getDirectionName(walk.last.otherType)} 쪽으로 바꿨다\\. 논리 콤보는 0, 다시 1/3부터 센다\\.$`));
  saved = await readJsonStorage(page, TEST_STORAGE_KEYS.save);
  expect(saved.dynamics.logic).toMatchObject({ streak: 0, best: 1, type: walk.last.otherType, held: 1 });
  expect(saved.log.at(-1).threshold.logic).toMatchObject({ move: "break", streak: 0, bonus: 1, pot: 0 });
  expect(saved.log.at(-1).threshold.focus.charge).toBe(37);
});

/** Closes case01 from its last scene with one push and a cash, and opens case02's first table. */
async function closeCaseOneIntoDraft(page) {
  await openTable(page, "case01", "c1_aftershock");
  await page.locator(".choices .choice:not([aria-disabled='true'])").first().click();
  await page.getByTestId("commit-push").click();
  await page.getByTestId("commit-confirm").click();
  await expect(page.getByTestId("relic-draft-notice")).toContainText("도구 3개");
  await page.getByTestId("decision-next").click();
  await page.locator(".next-case-panel button").click();
  await expect(page.getByTestId("relic-draft")).toBeVisible();
}

/**
 * The two gates in front of every table, pressed the way a finger presses
 * them: the pointer goes down at a point on the screen, and whatever is there
 * takes it. Every other test gets past these through a helper; this is the one
 * place that proves a player can.
 */
async function pressAt(page, locator) {
  await expect(locator).toBeVisible();
  // A finger scrolls to what is below the fold first: the draft's cards say
  // their condition too (G4), and at 1280x720 the pass button sits under them.
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

test("the briefing's open button and the draft's pass button take a pointer", async ({ page }) => {
  await startDebugNode(page, "case01", "start", { openTable: false });
  await expect(page.getByTestId("scene-briefing")).toBeVisible();
  await pressAt(page, page.getByTestId("open-table"));
  await expect(page.getByTestId("scene-briefing")).toHaveCount(0);
  await expect(page.locator(".choices .choice:not([aria-disabled='true'])").first()).toBeVisible();

  await closeCaseOneIntoDraft(page);
  await pressAt(page, page.getByTestId("relic-skip"));
  await expect(page.getByTestId("relic-draft")).toHaveCount(0);
  expect((await readJsonStorage(page, TEST_STORAGE_KEYS.save)).dynamics.relics).toEqual([]);
});

// C-7: passing on a draft that offered something is 「숨 고르기」, and the board says so.
test("passing on the draft is 「숨 고르기」: the case's first board has 10 seconds more and a further wall", async ({ page }) => {
  await closeCaseOneIntoDraft(page);
  const before = (await readJsonStorage(page, TEST_STORAGE_KEYS.save)).dynamics.schema;
  await expect(page.getByTestId("relic-skip")).toContainText("숨 고르기 · +10초");
  await page.getByTestId("relic-skip").click();
  await expect(page.getByTestId("relic-draft")).toHaveCount(0);
  await expect(page.getByTestId("gauntlet-board-mark")).toHaveText("숨 고른 판");
  const after = (await readJsonStorage(page, TEST_STORAGE_KEYS.save)).dynamics.schema;
  expect([after.seconds, after.wallMin, after.wallMax]).toEqual([before.seconds + 10, before.wallMin + 3, before.wallMax + 3]);
  expect(after.mutations).toContain("breather");
});

// C-10: an act's last case deals 「고점 판」, said on its first page and on every board of it.
test("an act's last case is 「고점 판」: the briefing says it and the board is marked", async ({ page }) => {
  await startDebugNode(page, "case07", "c7_start", { openTable: false });
  await expect(page.getByTestId("unlock-intro")).toContainText("PEAK TABLE · 고점 판");
  await expect(page.getByTestId("unlock-intro")).toContainText("벽이 5 가까워지고 칩이 1.25배");
  await page.getByTestId("open-table").click();
  await expect(page.getByTestId("gauntlet-board-mark")).toHaveText("고점 판");
  await expect(page.getByTestId("gauntlet-board-mark")).toHaveAttribute("data-mark", "peak");
  await startDebugNode(page, "case06", "c6_start");
  await expect(page.getByTestId("gauntlet-board-mark")).toHaveText("이번 판");
});
// G23 (RULES_MARK 8): 사건 08 to 42 ask how to open, in the signature's frame, and 크게 연다 deals the nearer wall.
test("a case from 사건 08 asks how to open, inside a 360px phone, and opening big stands the wall from 48 @once", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await startDebugNode(page, "case12", CASE_START_NODES.case12, { openTable: false });
  const ask = page.getByTestId("opening-ask");
  await expect(ask).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  await expect(page.getByTestId("opening-normal")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("opening-big")).toHaveAccessibleDescription(/48/);
  // Polled: the briefing's entrance scales the page for a moment (43.65px mid-way).
  await expect.poll(async () => (await page.getByTestId("opening-big").boundingBox()).height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByTestId("opening-big").click();
  await expect(page.getByTestId("opening-big")).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("open-table").click();
  await expect(page.locator(".gx-band-label").first()).toContainText("48");
});
// C9 (11-30): the KD은행 계좌 pays at the draft. The vault a fresh case01
// close leaves is too small for either buy, so the save is given one and
// reloaded on the draft, which a reload keeps.
for (const viewport of [{ width: 360, height: 740 }, { width: 1280, height: 720 }]) {
  test(`the draft's reroll and one more pay out of the vault at once, and say why when they cannot, at ${viewport.width}x${viewport.height} @once`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await closeCaseOneIntoDraft(page);
    const draft = page.getByTestId("relic-draft");
    // With what the close banked, one more (12,000) cannot pay: it stays, off, with the reason.
    // (The reroll is 1,500 under the next rules (G4), which a case01 close may already hold.)
    await expect(draft.getByTestId("relic-extra")).toHaveAttribute("aria-disabled", "true");
    await expect(draft.getByTestId("relic-extra")).toHaveAccessibleDescription("잔액 부족");
    const saved = await readJsonStorage(page, TEST_STORAGE_KEYS.save);
    // Seeded on the reload itself, before the app reads the save: the page going
    // away writes the run it holds (useWindowSuspension's pagehide save), and a
    // save written here first got the close's own small vault put back over it.
    await page.addInitScript(({ key, value }) => {
      if (sessionStorage.getItem("e2e-draft-vault-seeded")) return;
      sessionStorage.setItem("e2e-draft-vault-seeded", "1");
      localStorage.setItem(key, value);
    }, { key: TEST_STORAGE_KEYS.save, value: JSON.stringify({ ...saved, dynamics: { ...saved.dynamics, vault: 30000 } }) });
    await page.reload();
    await expect(draft).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
    const first = await draft.getByTestId("relic-option").evaluateAll((cards) => cards.map((card) => card.dataset.relic));

    await draft.getByTestId("relic-reroll").click();
    await expect(draft.getByTestId("relic-reroll")).toHaveAccessibleDescription("이번 사건에 사용함");
    const rerolled = await readJsonStorage(page, TEST_STORAGE_KEYS.save);
    expect(rerolled.dynamics.vault).toBe(28500);
    expect(rerolled.dynamics.relicDraft.reroll.offer).toEqual(rerolled.dynamics.relicOffer);
    expect(rerolled.dynamics.relicOffer).not.toEqual(first);
    await expect(page.getByTestId("gauntlet-purse-change").locator('[aria-hidden="true"]')).toHaveText("▼ −$1,500");

    await page.keyboard.press("b");
    await expect(draft.getByTestId("relic-spend")).toBeVisible();
    // A draft that paid for 하나 더 gets no 숨 고르기 on a pass (2026-11-05 decision): the pass button promises nothing.
    await expect(draft.getByTestId("relic-skip")).toHaveText("고르지 않고 진행");
    await draft.getByTestId("relic-option").first().click();
    await expect(draft.getByTestId("relic-option")).toHaveCount(2);
    await expect(draft.getByRole("heading")).toHaveText("하나 더 고르기");
    await draft.getByTestId("relic-option").first().click();
    await expect(draft).toHaveCount(0);
    const done = await readJsonStorage(page, TEST_STORAGE_KEYS.save);
    expect(done.dynamics.vault).toBe(30000 - 1500 - 12000);
    expect(done.dynamics.seasonSpent).toBe(13500);
    expect(done.dynamics.relics).toHaveLength(2);
    expect(done.dynamics.relicDraft.picked).toEqual(done.dynamics.relics);
    // Nothing on the page is wider than the screen while the draft was up (360px: the two buys side by side).
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

// E1 (12-03): on a phone on its side (740x360, touch) the signals row was a
// grid whose streak kept its whole width, so LOCK's STRIKE 0 ran under
// 논리 콤보 in every language. The row is the English phone's flex line now:
// the chain, LOCK and the streak side by side, none over the next.
test.describe("the signals row on a phone on its side", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 740, height: 360 } });
  for (const lang of ["ko", "en", "ja"]) {
    test(`the chain, LOCK and the streak do not run into each other at 740x360 in ${lang} @once`, async ({ page }) => {
      await page.addInitScript(([key, code]) => localStorage.setItem(key, code), [LOCALE_KEY, lang]);
      await openTable(page, "case01", "c1_aftershock");
      await page.locator(".choices .choice:not([aria-disabled='true'])").first().click();
      await page.getByTestId("commit-push").click();
      await page.getByTestId("commit-confirm").click();
      await page.getByTestId("decision-next").click();
      await page.locator(".next-case-panel button").click();
      await expect(page.getByTestId("relic-draft")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
      await page.getByTestId("relic-skip").click();
      await dismissProtocolBreach(page);
      await page.locator(".choices .choice:not([aria-disabled='true'])").first().click();
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await expect(page.getByTestId("gauntlet-focus")).toBeVisible();
      await expect(page.getByTestId("gauntlet-logic")).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const runs = await page.evaluate(() => {
        const words = ["gauntlet-overdrive", "gauntlet-focus", "gauntlet-logic"]
          .map((id) => document.querySelector(`[data-testid='${id}']`))
          .filter(Boolean)
          .map((el) => ({ id: el.dataset.testid, left: el.getBoundingClientRect().left, right: el.querySelector("b").getBoundingClientRect().right }))
          .sort((a, b) => a.left - b.left);
        return words.slice(1).map((next, i) => ({ word: words[i].id, into: next.id, by: Math.round(words[i].right - next.left) }));
      });
      expect(runs.filter((run) => run.by > 0), JSON.stringify(runs)).toEqual([]);
    });
  }
});

// E1 (12-03): the codex strip's twelve icons in one row (332px) held the
// draft 38px wider than a 360px phone in en/ja, scrolling sideways and cutting
// the pass button's right edge. The strip wraps now; nothing in the draft
// scrolls sideways and the pass button sits whole inside the panel.
for (const lang of ["ko", "en", "ja"]) {
  test(`the relic draft fits a 360x740 phone in ${lang}, its pass button whole @once`, async ({ page }) => {
    await page.addInitScript(([key, code]) => localStorage.setItem(key, code), [LOCALE_KEY, lang]);
    await page.setViewportSize({ width: 360, height: 740 });
    await openTable(page, "case01", "c1_aftershock");
    await page.locator(".choices .choice:not([aria-disabled='true'])").first().click();
    await page.getByTestId("commit-push").click();
    await page.getByTestId("commit-confirm").click();
    await page.getByTestId("decision-next").click();
    await page.locator(".next-case-panel button").click();
    const draft = page.getByTestId("relic-draft");
    await expect(draft).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    await page.evaluate(() => document.fonts.ready);
    const fit = await draft.evaluate((el) => {
      const panel = el.querySelector(".gx-draft-panel").getBoundingClientRect();
      const skip = el.querySelector("[data-testid='relic-skip']");
      const box = skip.getBoundingClientRect();
      return {
        scroll: el.scrollWidth - el.clientWidth,
        panelRight: Math.round(panel.right),
        room: el.clientWidth,
        skipCut: skip.scrollWidth - skip.clientWidth,
        skipPast: Math.round(box.right - Math.min(panel.right, el.clientWidth)),
      };
    });
    expect(fit.scroll, "the draft scrolls sideways").toBeLessThanOrEqual(0);
    expect(fit.panelRight, "the panel runs past the screen").toBeLessThanOrEqual(fit.room);
    expect(fit.skipCut, "the pass button's words are cut").toBeLessThanOrEqual(0);
    expect(fit.skipPast, "the pass button runs past the panel").toBeLessThanOrEqual(0);
  });
}

// 3안 of oc-shots (12-03): the chain's sentence was cut to half or less on a
// phone (360x740 Linux: ko 75px, en 160px, ja 109px) and had no room at all
// on one on its side, where STEADY and EXPOSE lost 3px too. Held upright the
// chain has a line of its own; on its side it reads its short words. Nothing
// of either is cut, nor a stance's name.
test.describe("the chain's line on a phone", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 740, height: 360 } });
  for (const lang of ["ko", "en", "ja"]) {
    test(`the chain's words and the stance names are whole at 740x360 and 360x740 in ${lang} @once`, async ({ page }) => {
      await page.addInitScript(([key, code]) => localStorage.setItem(key, code), [LOCALE_KEY, lang]);
      await openTable(page, "case01", "c1_aftershock");
      await page.locator(".choices .choice:not([aria-disabled='true'])").first().click();
      await page.getByTestId("commit-push").click();
      await page.getByTestId("commit-confirm").click();
      await page.getByTestId("decision-next").click();
      await page.locator(".next-case-panel button").click();
      await expect(page.getByTestId("relic-draft")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
      await page.getByTestId("relic-skip").click();
      await dismissProtocolBreach(page);
      await page.locator(".choices .choice:not([aria-disabled='true'])").first().click();
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await expect(page.getByTestId("gauntlet-overdrive")).toBeVisible();
      const read = () =>
        page.evaluate(async () => {
          await document.fonts.ready;
          await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          const shown = (el) => getComputedStyle(el).display !== "none" && el.getBoundingClientRect().width > 0;
          const cut = (el) => ({ text: el.textContent.trim(), by: el.scrollWidth - el.clientWidth });
          const chain = [...document.querySelectorAll("[data-testid='gauntlet-overdrive'] > span")].filter(shown).map(cut);
          const stances = [...document.querySelectorAll(".gx-focus-modes button > span")].filter(shown).map(cut);
          return { chain, cut: [...chain, ...stances].filter((part) => part.by > 0) };
        });
      for (const size of [{ width: 740, height: 360 }, { width: 360, height: 740 }]) {
        await page.setViewportSize(size);
        const seen = await read();
        expect(seen.chain, `${size.width}x${size.height}`).toHaveLength(1);
        expect(seen.cut, `${size.width}x${size.height} ${JSON.stringify(seen.chain)}`).toEqual([]);
      }
    });
  }
});
test("a closed case deals a relic draft that holds the clock and re-deals the table", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // Installed before the page loads so the clock proof below controls time.
  await page.clock.install();
  await closeCaseOneIntoDraft(page);
  const draft = page.getByTestId("relic-draft");
  await expect(draft.getByTestId("relic-option")).toHaveCount(3);
  await expect(page.getByTestId("protocol-breach")).toHaveCount(0);
  const offered = await draft.getByTestId("relic-option").first().getAttribute("data-relic");
  const saved = await readJsonStorage(page, TEST_STORAGE_KEYS.save);
  expect(saved.dynamics.relicOffer).toHaveLength(3);
  expect(saved.dynamics.relicOffer[0]).toBe(offered);

  // The clock does not start behind the draft: 1.2s of the page's own timers
  // and frames run, on a controlled clock, and the readout has not moved.
  const before = await page.locator(".gx-clock b").textContent();
  await page.clock.runFor(1_200);
  await expect(page.locator(".gx-clock b")).toHaveText(before);

  await page.keyboard.press("1");
  await expect(draft).toHaveCount(0);
  await expect(page.getByTestId("relic-equipped")).toBeVisible();
  await expect(page.getByTestId("gauntlet-relics")).toBeVisible();
  const equipped = await readJsonStorage(page, TEST_STORAGE_KEYS.save);
  expect(equipped.dynamics.relics).toEqual([offered]);
  expect(equipped.dynamics.relicOffer).toEqual([]);
  expect(equipped.dynamics.schema.relics).toEqual([offered]);

  // The relics cost the phone one line of the bank row, and the REBOOT board no
  // longer spends a rules panel saying the rules reset -- so a case's first table
  // with a relic is shorter than it was before relics existed. Measured on the
  // table, so the briefing page the pick re-deals into is closed first.
  await dismissProtocolBreach(page);
  await expect(page.getByTestId("active-mutations")).toHaveCount(0);
  const layout = await page.evaluate(() => ({
    relicRow: document.querySelector("[data-testid='gauntlet-relics']").getBoundingClientRect().height,
    widest: Math.max(...[...document.querySelectorAll("body *")].map((element) => element.getBoundingClientRect().right)),
    innerWidth,
  }));
  expect(layout.relicRow).toBeLessThanOrEqual(26);
  expect(layout.widest).toBeLessThanOrEqual(layout.innerWidth + 1);

  // A reload after the pick does not deal the draft again.
  await page.reload();
  await page.locator(".intro button, .game-shell").first().waitFor();
  expect((await readJsonStorage(page, TEST_STORAGE_KEYS.save)).dynamics.relics).toEqual([offered]);
});

test("passing on the draft carries nothing and the table plays on", async ({ page }) => {
  await closeCaseOneIntoDraft(page);
  // Escape walks to the pass button once the draft has settled (PC audit 11-30); Enter on it passes.
  await expect(async () => {
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("relic-skip")).toBeFocused({ timeout: 200 });
  }).toPass();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("relic-draft")).toHaveCount(0);
  await expect(page.getByTestId("gauntlet-relics")).toHaveCount(0);
  const saved = await readJsonStorage(page, TEST_STORAGE_KEYS.save);
  expect(saved.dynamics.relics).toEqual([]);
  expect(saved.dynamics.relicOffer).toEqual([]);
  await dismissProtocolBreach(page);
  await page.locator(".choices .choice:not([aria-disabled='true'])").first().click();
  await page.getByTestId("commit-push").click();
  await expect(page.getByTestId("gauntlet-stage")).not.toHaveAttribute("data-gauge", "0");
});

/**
 * One decision, one screen -- measured against the top of the action bar, on the
 * densest scenes the game has, on the boards that make a card tallest.
 *
 * This test used to open case01's first scene on one phone and compare the last
 * card to the bottom of the viewport, under the fixed bar. It stayed green while
 * 42 of 149 scenes hid a card on that phone. `layout-sweep.spec.js` walks every
 * scene in the weekly full pass; this holds the tightest ones on every push:
 * the five-card scenes a sweep found tightest, a fresh board, a sealed board
 * and an overclocked board carrying five relics, with the last card staked so
 * its detail is open. The project's own screen (1280x720 desktop, Pixel 7) and
 * a 390x844 phone must fit all of it.
 */
const DENSEST_SCENES = [["final", "f_start_owner"], ["case02", "c2_start_people"]];
const BOARD_STATES = [
  ["fresh board", null],
  ["sealed board", { schema: SEALED_BOARD }],
  ["overclocked board with five relics", { schema: OVERCLOCKED_BOARD, streak: 2, runPot: 4200, relics: FIVE_RELICS }],
];

async function expectHandAboveActionBar(page, label) {
  await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
  // dispatchEvent, not click(): whether this card is under the action bar is
  // what the test measures, and a real click on a covered card would wait out
  // the timeout instead of reporting how far under it sits.
  await page.locator(".choices .choice:not(.gx-card-wild)").last().dispatchEvent("click");
  const table = await measureTable(page);
  expect(table.cards, label).toBeGreaterThan(3);
  expect(table.lastCard, `${label}: last card ${table.lastCard - table.actionsTop}px under the action bar`).toBeLessThanOrEqual(table.actionsTop);
  expect(table.widest, `${label}: wider than the screen`).toBeLessThanOrEqual(table.innerWidth + 1);
  for (const control of ["commit-push", "commit-confirm", "gauntlet-pot"]) {
    const box = await page.getByTestId(control).boundingBox();
    expect(box.y + box.height, `${label}: ${control} on screen`).toBeLessThanOrEqual(page.viewportSize().height);
  }
}

async function expectDensestScenesFit(page, size) {
  await page.setViewportSize(size);
  for (const [caseId, nodeId] of DENSEST_SCENES) {
    for (const [board, state] of BOARD_STATES) {
      if (state) await openBrokenBoard(page, caseId, nodeId, state);
      else await startDebugNode(page, caseId, nodeId);
      await expectHandAboveActionBar(page, `${caseId}/${nodeId} on a ${board} at ${size.width}x${size.height}`);
    }
  }
}

test("the densest decisions fit above the action bar on every board", { tag: "@layout" }, async ({ page, browserName }) => {
  test.setTimeout(browserName === "webkit" ? 720_000 : 240_000);
  // The WebKit project's own screen is 390x664 -- what Safari leaves of an
  // iPhone 14 once its bars are drawn -- which is shorter than any screen
  // priority 27 names. It has the test below to itself; here WebKit measures
  // the phone the rule promises.
  const sizes = browserName === "webkit" ? [LAYOUT_VIEWPORTS.phone] : [page.viewportSize(), LAYOUT_VIEWPORTS.phone];
  for (const size of sizes) await expectDensestScenesFit(page, size);
});

test("the densest decisions fit the screen Safari leaves on an iPhone 14", { tag: "@layout" }, async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "the other projects measure their own screens in the test above");
  test.fixme(
    true,
    "390x664: the last card of final/f_start_owner sits 59px under the action bar on a fresh board. " +
      "Measured 2026-09-28 when the WebKit project was added; priority 27 promises 390x844, and Safari with its bars drawn is shorter.",
  );
  test.setTimeout(240_000);
  await expectDensestScenesFit(page, page.viewportSize());
});

/**
 * The header keeps room for the music controls that float over its corner.
 * Between a phone and the table's own width the sum was wrong -- 251px reserved
 * at 481px wide, on a split-screen tablet or a narrow window -- and the title
 * was cut to three characters. No layout viewport sat in that band. The tools
 * have to end just short of the controls: clear of them, and with no dead
 * room between that the title could have had.
 */
test("the play header keeps its title between a phone's width and the table's", { tag: "@layout" }, async ({ page }) => {
  // One board, opened once: only the window's width changes between readings.
  // Opening the scene anew at each of the six widths made the test long enough
  // to fail on a loaded machine.
  const widths = [481, 507, 600, 759, 1100, 1240];
  await page.setViewportSize({ width: widths[0], height: 900 });
  await startDebugNode(page, "final", "f_start_owner");
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    const header = await page.evaluate(async () => {
      // The resize is laid out and any listener on it has run by the second frame.
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const box = (selector) => document.querySelector(selector).getBoundingClientRect();
      return {
        padRight: Number.parseFloat(getComputedStyle(document.querySelector(".game-header")).paddingRight),
        toolsRight: Math.round(box(".game-header .top-actions").right),
        musicLeft: Math.round(box(".music-controls").left),
        // From 1025px the KD은행 계좌 is a box left of the music controls, and the header keeps its room too.
        account: innerWidth >= 1025 ? { left: Math.round(box(".kd-account").left), width: Math.round(box(".kd-account").width) } : null,
      };
    });
    const corner = header.account ? header.account.left : header.musicLeft;
    const reserved = header.account ? 112 + header.account.width + 12 : 112;
    expect(header.padRight, `${width}px: room reserved for the music controls (and the account box)`).toBeLessThanOrEqual(reserved);
    expect(header.toolsRight, `${width}px: the header tools run under the corner's controls`).toBeLessThanOrEqual(corner);
    expect(corner - header.toolsRight, `${width}px: dead room between the tools and the corner's controls`).toBeLessThanOrEqual(24);
  }
});

/**
 * The reveal's way on is a row stuck to the foot of a sheet that scrolls, on a
 * phone and in a window 800px tall or shorter. A sticky row stops at the
 * sheet's padding, so 18px of sheet (28px on a desktop) stayed open under the
 * button, and whatever had scrolled under the row showed again there: the lime
 * 숨은 단서 발견 card as a band over and under the button, its title readable
 * beneath it on a desktop. The row reaches the sheet's edge now.
 *
 * Whether a decision turns up a clue is rolled from the run, so the card is
 * stood in for: an element with the card's own class, put where the sheet puts
 * it, straight before the row. With it the sheet is longer than either screen,
 * and it is scrolled to where the card lies under the row.
 */
for (const size of [{ width: 390, height: 844 }, { width: 1280, height: 720 }]) {
  test(`the reveal's next row reaches the foot of its sheet, and nothing under it shows around it at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await openTable(page, "final", "f_confront");
    await clickElement(page.locator(".choices .choice:not([aria-disabled='true'])").first(), "stake a card");
    await cashStakedCard(page);
    await expect(page.getByTestId("decision-next")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
    // The whole sheet: the short one may fit these screens, and this is about a sheet that scrolls.
    await openRevealDetails(page);
    await waitForEntrance(page.locator(".decision-reveal-backdrop"));
    const at = await page.locator(".decision-reveal").evaluate((sheet) => {
      const row = sheet.querySelector(".decision-reveal-footer");
      if (!sheet.querySelector(".cinematic-clue-card")) {
        const card = document.createElement("div");
        card.className = "cinematic-clue-card";
        card.innerHTML = "<div><span>숨은 단서 발견</span><strong>관찰자의 열쇠</strong><p>이 판에서 나온 단서가 놓이는 자리입니다. 줄 밑으로 지나갑니다.</p></div>";
        row.before(card);
      }
      sheet.scrollTop = 0;
      // Scrolled until the card's top is just inside the row's: the card is
      // taller than the row, so it runs on past the row's foot.
      sheet.scrollTop = sheet.querySelector(".cinematic-clue-card").getBoundingClientRect().top - row.getBoundingClientRect().top - 4;
      const card = sheet.querySelector(".cinematic-clue-card").getBoundingClientRect();
      const rowBox = row.getBoundingClientRect();
      const button = row.querySelector("button").getBoundingClientRect();
      const sheetBox = sheet.getBoundingClientRect();
      // The sheet's own foot, inside its border: where what it scrolls is cut off.
      const foot = sheetBox.top + sheet.clientTop + sheet.clientHeight;
      const strays = [];
      for (let y = Math.ceil(button.bottom) + 1; y < foot - 1; y += 3) {
        for (const x of [rowBox.left + 8, rowBox.left + rowBox.width / 2, rowBox.right - 8]) {
          const hit = document.elementFromPoint(x, y);
          if (!hit || !row.contains(hit)) strays.push(`${Math.round(x)},${y}: ${hit ? hit.className || hit.tagName : "nothing"}`);
        }
      }
      return {
        position: getComputedStyle(row).position,
        scrolls: sheet.scrollHeight > sheet.clientHeight + 1,
        cardUnderRow: Math.round(Math.min(card.bottom, rowBox.bottom) - Math.max(card.top, rowBox.top)),
        openUnderRow: Math.round((foot - rowBox.bottom) * 10) / 10,
        underButton: Math.round(foot - button.bottom),
        strays,
      };
    });
    expect(at.position, "the row is stuck to the sheet's foot").toBe("sticky");
    expect(at.scrolls, "the sheet is longer than the screen").toBe(true);
    expect(at.cardUnderRow, "the clue card has scrolled under the row").toBeGreaterThan(0);
    expect(at.openUnderRow, `${at.openUnderRow}px of the sheet is open under the row`).toBeLessThanOrEqual(1);
    expect(at.underButton, "the button keeps the sheet's padding under it").toBeGreaterThanOrEqual(17);
    expect(at.strays, `under the button the pointer meets something that is not the row: ${at.strays.join("; ")}`).toEqual([]);
    // And the row still does its job.
    await clickElement(page.getByTestId("decision-next"), "next");
    await expect(page.locator(".decision-reveal-backdrop")).toHaveCount(0, { timeout: TRANSITION_TIMEOUT_MS });
  });
}

test("a small phone fits every fresh board's decision", { tag: "@layout" }, async ({ page }) => {
  // 360x740 holds a fresh board with the last card staked; a board carrying
  // rules can still push the reframe card under the bar there. See priority 27.
  await page.setViewportSize(LAYOUT_VIEWPORTS["small phone"]);
  await startDebugNode(page, "case01", "c1_final_system");
  await expectHandAboveActionBar(page, "case01/c1_final_system on a fresh board at 360x740");
});

test("every push visibly compounds the pot, and the odds are never printed", async ({ page }) => {
  // OVERCLOCK opens in 사건 01 on 16's ladder (02 on 17's), and three pushes from no start heat stay under any wall.
  await openBrokenBoard(page, "case01", "start", { run: BEFORE_SEVENTEEN });
  await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
  await expect(page.getByTestId("gauntlet-overdrive")).toContainText("꺼짐");
  await page.locator(".choices .choice").first().click();
  const pot = page.getByTestId("gauntlet-pot");
  let previous = await readNumber(pot);
  expect(previous).toBeGreaterThan(0);
  for (let press = 0; press < 3; press += 1) {
    await page.getByTestId("commit-push").click();
    await expect.poll(() => readNumber(pot)).toBeGreaterThanOrEqual(Math.floor(previous * 1.5));
    previous = await readNumber(pot);
  }
  // G46 (RULES_MARK 12): the chain counts a cash at heartbeat 110 or over, which a wall near or far decides;
  // with none taken yet it is never ready to overclock.
  await expect(page.getByTestId("gauntlet-overdrive")).not.toContainText("오버클럭 준비");
  await expect(page.getByTestId("gauntlet-stage")).not.toContainText(/%/);
});

// B5 seen (N43 ③, 11-18 「전부 1」): the clock's own creep across a stake
// tier cuts the clock as a push does, and no push line had told it. The cut
// is marked beside the clock, 「−5초」, for 0.8 seconds, then goes.
test("the creep across a stake tier marks the clock's cut beside it for a moment", async ({ page }) => {
  // Up to sixty quarter seconds of the page's clock, each drawn: 30 to 43 seconds here.
  test.setTimeout(120_000);
  await page.clock.install();
  await openTable(page, "case01", "start");
  const stage = page.getByTestId("gauntlet-stage");
  const heat = async () => Number(await stage.getAttribute("data-gauge"));
  const mark = page.getByTestId("gauntlet-clock-cut");
  await page.locator(".choices .choice").first().click();
  // Pushes that cannot reach the second tier (45) themselves: a step is 15 at most.
  while ((await heat()) < 30) {
    const before = await heat();
    await page.getByTestId("commit-push").click();
    await expect.poll(heat).toBeGreaterThan(before);
  }
  expect(await heat()).toBeLessThan(45);
  await expect(mark).toHaveCount(0);
  // The page's clock held still from here, so the 0.8 seconds pass only when
  // this test moves them: a flowing clock let the mark come and go between
  // two polls of a busy machine. The creep alone carries the heat across, a
  // tenth of a second at a time, until the mark is up.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1_000));
  for (let step = 0; step < 600 && !(await mark.count()) && (await heat()) < 50; step += 1) await page.clock.runFor(100);
  expect(await heat()).toBeGreaterThanOrEqual(45);
  await expect(stage).toHaveAttribute("data-status", "live");
  await expect(mark).toHaveText("−5초");
  await expect(mark).toHaveAttribute("aria-hidden", "true");
  await page.clock.runFor(1_000);
  await expect(mark).toHaveCount(0);
});

test("a bust takes the pot, says BUST, and deals a broken board", async ({ page }) => {
  // AFTERSHOCK is open from 사건 04 (N18), and the gauge below is its start.
  // 사건 07, because the first BUST of 사건 04~06 keeps a third of the pot (G5).
  await openTable(page, "case07", CASE_START_NODES.case07);
  await expect(page.getByTestId("gauntlet-run-signal")).toContainText("BUST 0");
  // Bank something first, so there is a pot for the wall to take.
  await page.locator(".choices .choice").first().click();
  await page.getByTestId("commit-push").click();
  await page.getByTestId("commit-confirm").click();
  await openRevealDetails(page);
  await expect(page.getByTestId("consequence-ledger")).toContainText("판정 원인");
  await expect(page.getByTestId("consequence-ledger")).toContainText("다음 판");
  await page.getByTestId("decision-next").click();
  const banked = await readJsonStorage(page, TEST_STORAGE_KEYS.save);
  expect(banked.dynamics.runPot).toBeGreaterThan(0);

  await dismissProtocolBreach(page);
  await page.locator(".choices .choice").first().click();
  await pushUntilBust(page);
  await expect(page.locator(".gx-slam-bust")).toContainText("BUST");
  await expect(page.getByTestId("gauntlet-run-pot")).toHaveText("$0");

  const reveal = page.locator(".decision-reveal");
  await expect(reveal.locator("h2")).toHaveText("BUST");
  // Still open from the cash above: 자세히 is the visit's, not the reveal's.
  await expect(page.getByTestId("reveal-details")).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByTestId("consequence-ledger")).toContainText("판돈");
  await expect(reveal.locator(".decision-bonus")).toHaveCount(0);
  await expect(page.getByTestId("next-mutations")).toContainText("BLACKOUT");

  const saved = await readJsonStorage(page, TEST_STORAGE_KEYS.save);
  expect(saved.dynamics.runPot).toBe(0);
  expect(saved.dynamics.busts).toBe(1);
  expect(saved.dynamics.schema.faceDown).toBe(true);

  await page.getByTestId("decision-next").click();
  await expect(page.getByTestId("protocol-breach")).toContainText("BLACKOUT");
  await expect(page.getByTestId("active-mutations")).toContainText("BLACKOUT");
  await expect(page.getByTestId("active-rule-objective")).toContainText("사건 결과까지 살아남아");
  await expect(page.getByTestId("gauntlet-stage")).toHaveClass(/is-face-down/);
  await expect(page.getByTestId("gauntlet-run-signal")).toContainText("BUST 1");
  // BLACKOUT's start is 22, and a season begun under RULES_MARK 17 adds the window's own start heat (9-a), said before the first push.
  const opened = await readNumber(page.getByTestId("gauntlet-gauge"));
  expect(opened).toBeGreaterThanOrEqual(22);
  expect(opened).toBeLessThanOrEqual(22 + START_HEAT_DRAW);
  if (opened > 22) await expect(page.getByTestId("start-heat")).toHaveText(`시작 열기 +${opened - 22}`);
  await expect(page.locator(".gx-card-chips").first()).toHaveText("▒▒");
});

// 11-24: the first BUST of 사건 04~06 keeps a third of the pot (G5), and the table said $0.
test("a passed-down bust shows the third of the pot it keeps", async ({ page }) => {
  await openTable(page, "case05", CASE_START_NODES.case05);
  await page.locator(".choices .choice").first().click();
  await page.getByTestId("commit-push").click();
  await page.getByTestId("commit-confirm").click();
  await page.getByTestId("decision-next").click();
  const banked = await readJsonStorage(page, TEST_STORAGE_KEYS.save);
  const kept = Math.floor(banked.dynamics.runPot / 3);
  expect(kept).toBeGreaterThan(0);

  await dismissProtocolBreach(page);
  await page.locator(".choices .choice").first().click();
  await pushUntilBust(page);
  await expect(page.locator(".gx-slam-bust")).toContainText(`→ $${kept.toLocaleString("en-US")}`);
  await expect(page.getByTestId("gauntlet-run-pot")).toHaveText(`$${kept.toLocaleString("en-US")}`);
  // The settle keeps what the table said, and the next table opens on it.
  await expect(page.locator(".decision-reveal h2")).toHaveText("BUST");
  await expect.poll(async () => (await readJsonStorage(page, TEST_STORAGE_KEYS.save)).dynamics.runPot).toBe(kept);
  await expect(page.getByTestId("gauntlet-run-pot")).toHaveText(`$${kept.toLocaleString("en-US")}`);
});

// money-feedback (2026-11-02): the hand's amount is thrown large at the middle
// of the screen and flies into the bank rail's purse, which holds the run's
// money, the last hand's change with its sign and arrow, and the season's won
// and lost. Under reduced motion the amount stands still, large.
test("a cash and a bust throw their amount, signed, and the purse holds it", async ({ page }) => {
  await openTable(page, "case01", "start");
  const purse = page.getByTestId("gauntlet-purse");
  await expect(page.getByTestId("gauntlet-purse-total")).toHaveText("$0");
  await expect(page.getByTestId("gauntlet-purse-change")).toHaveCount(0);
  await expect(page.getByTestId("gauntlet-purse-season")).toHaveText("시즌 누적 획득 $0 · 손실 $0");
  await expect(purse.locator("[aria-live], [role]")).toHaveCount(0);

  await page.locator(".choices .choice").first().click();
  await page.getByTestId("commit-push").click();
  await page.getByTestId("commit-confirm").click();
  const burst = page.getByTestId("gauntlet-burst");
  // The cash's +N is the slam's own line, read with it.
  await expect(burst).toHaveText(/^\+\$[\d,]+$/);
  await expect(burst).not.toHaveAttribute("aria-hidden", "true");
  const won = await readNumber(burst);
  expect(won).toBeGreaterThan(0);
  await expect(purse).toHaveClass(/is-landing is-up/);
  await expect(page.getByTestId("gauntlet-purse-total")).toHaveText(`$${won.toLocaleString("en-US")}`);

  await page.getByTestId("decision-next").click();
  await dismissProtocolBreach(page);
  await expect(page.getByTestId("gauntlet-purse-total")).toHaveText(`$${won.toLocaleString("en-US")}`);
  const change = page.getByTestId("gauntlet-purse-change");
  await expect(change).toHaveClass(/is-up/);
  await expect(change.locator('[aria-hidden="true"]')).toHaveText(`▲ +$${won.toLocaleString("en-US")}`);
  await expect(change.locator(".sr-only")).toHaveText(`방금 판 +$${won.toLocaleString("en-US")}`);
  await expect(page.getByTestId("gauntlet-purse-season")).toHaveText(`시즌 누적 획득 +$${won.toLocaleString("en-US")} · 손실 $0`);
  const banked = await readJsonStorage(page, TEST_STORAGE_KEYS.save);
  expect([banked.dynamics.lastChange, banked.dynamics.seasonGained, banked.dynamics.seasonLost]).toEqual([won, won, 0]);

  // The bust's −N, out of the alert (its sentence says the pot), and still under reduced motion.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator(".choices .choice").first().click();
  await pushUntilBust(page);
  const lost = page.getByTestId("gauntlet-burst");
  await expect(lost).toHaveText(/^−\$[\d,]+$/);
  await expect(lost).toHaveAttribute("aria-hidden", "true");
  await expect(lost).toHaveCSS("animation-name", "none");
  await expect(lost).toHaveCSS("opacity", "1");
  await expect(page.getByTestId("gauntlet-purse-change")).toHaveClass(/is-down/);
  await expect(page.getByTestId("gauntlet-purse-change").locator('[aria-hidden="true"]')).toHaveText(/^▼ −\$[\d,]+$/);
  await expect(page.getByTestId("gauntlet-purse-total")).toHaveText("$0");

  // And a cash's verdict under reduced motion (2026-11-03): the big ×N and the
  // +N under it are printed where they land and do not move -- no pop, no
  // flight, nothing running in the slam while it is up.
  await page.getByTestId("decision-next").click();
  await dismissProtocolBreach(page);
  await page.locator(".choices .choice").first().click();
  await page.getByTestId("commit-push").click();
  await page.getByTestId("commit-confirm").click();
  const cashed = page.locator(".gx-slam-cashed");
  await expect(cashed).toBeVisible();
  await expect(cashed.locator("strong").first()).toHaveCSS("animation-name", "none");
  await expect(page.getByTestId("gauntlet-burst")).toHaveText(/^\+\$[\d,]+$/);
  await expect(page.getByTestId("gauntlet-burst")).toHaveCSS("animation-name", "none");
  expect(await cashed.evaluate((slam) => slam.getAnimations({ subtree: true }).map((motion) => motion.animationName ?? "transition"))).toEqual([]);
});

// The cash's side under reduced motion: the bust's −N is held still above, and
// the purse's landing pop on a cash (gx-purse-land) went unasserted until the
// 2026-11-03 audit. Neither the +N nor the purse's amount moves.
test("under reduced motion a cash's amount and the purse it lands in stand still", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openTable(page, "case01", "start");
  await page.locator(".choices .choice").first().click();
  await page.getByTestId("commit-push").click();
  await page.getByTestId("commit-confirm").click();
  const burst = page.getByTestId("gauntlet-burst");
  await expect(burst).toHaveText(/^\+\$[\d,]+$/);
  await expect(burst).toHaveCSS("animation-name", "none");
  await expect(page.getByTestId("gauntlet-purse")).toHaveClass(/is-landing is-up/);
  const total = page.getByTestId("gauntlet-purse-total");
  await expect(total).toHaveCSS("animation-name", "none");
  expect(await total.evaluate((element) => element.getAnimations().length), "no animation runs on the purse's amount").toBe(0);
});

// The KD은행 계좌 (2026-11-04): the balance pinned through the briefing page,
// the table and the settle -- a band across the top of a 360px phone, a box
// in the top-right corner at 1280px -- never under a layer, never wider than
// the screen, and always the run's stake and vault together.
/** Where the account is drawn, whether it is the thing at its own centre, and whether it fits. */
async function readAccount(page) {
  return page.getByTestId("gauntlet-purse").evaluate((account) => {
    const box = account.getBoundingClientRect();
    const total = account.querySelector('[data-testid="gauntlet-purse-total"]').getBoundingClientRect();
    // Under the reveal the account is inert (modalBackground.js): shown, not pressed. An inert box is
    // no hit target, so it is woken for the one look at what is drawn over it.
    const still = account.closest("[inert]");
    if (still) still.inert = false;
    const hit = document.elementFromPoint(total.left + total.width / 2, total.top + total.height / 2);
    if (still) still.inert = true;
    return {
      box: { x: box.left, y: box.top, right: box.right, bottom: box.bottom },
      onTop: Boolean(hit && account.contains(hit)),
      fits: account.scrollWidth <= account.clientWidth + 1 && document.documentElement.scrollWidth <= window.innerWidth,
    };
  });
}

async function expectAccountPinned(page, viewport) {
  const account = await readAccount(page);
  expect(account.onTop, "nothing is drawn over the balance").toBe(true);
  expect(account.fits, "the account and the page are no wider than the screen").toBe(true);
  expect(account.box.y).toBeGreaterThanOrEqual(0);
  if (viewport.width < 1025) {
    // A band across the top of the phone.
    expect([account.box.x, account.box.y, account.box.right]).toEqual([0, 0, viewport.width]);
    expect(account.box.bottom).toBeLessThanOrEqual(30);
  } else {
    // A box in the top-right corner, beside the music pills.
    expect(account.box.right).toBeGreaterThan(viewport.width - 140);
    expect(account.box.right).toBeLessThanOrEqual(viewport.width);
    expect(account.box.bottom).toBeLessThanOrEqual(90);
  }
}

async function expectAccountHolds(page) {
  const saved = await readJsonStorage(page, TEST_STORAGE_KEYS.save);
  const held = saved.dynamics.runPot + saved.dynamics.vault;
  await expect(page.getByTestId("gauntlet-purse-total")).toHaveText(`$${held.toLocaleString("en-US")}`);
  return held;
}

for (const viewport of [{ width: 360, height: 740 }, { width: 1280, height: 800 }]) {
  test(`the KD은행 계좌 stays pinned through the briefing, the table and the settle at ${viewport.width}x${viewport.height} @once`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openTable(page, "case01", "start");
    const account = page.getByTestId("gauntlet-purse");
    const head = account.getByRole("button");
    await expect(head).toHaveAccessibleName(/^KD은행 계좌 \$0/);
    await expect(page.getByTestId("gauntlet-purse-total")).toHaveText("$0");
    await expectAccountPinned(page, viewport);

    // The season's columns are a tap away.
    await expect(page.getByTestId("gauntlet-purse-season")).toBeHidden();
    await head.click();
    await expect(head).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByTestId("gauntlet-purse-season")).toBeVisible();
    await expect(page.getByTestId("gauntlet-purse-season")).toHaveText("시즌 누적 획득 $0 · 손실 $0");
    await head.click();
    await expect(page.getByTestId("gauntlet-purse-season")).toBeHidden();

    // The settle: the amount flies into the account, which is still on top of the reveal.
    await page.locator(".choices .choice").first().click();
    await cashStakedCard(page);
    await expect(account).toHaveClass(/is-landing is-up/);
    await expect(page.getByTestId("decision-next")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
    await expectAccountPinned(page, viewport);

    // The next window opens on its briefing page: the account is over it, with the money the save holds.
    await page.getByTestId("decision-next").click();
    await expect(page.getByTestId("scene-briefing")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
    const held = await expectAccountHolds(page);
    expect(held).toBeGreaterThan(0);
    await expect(page.getByTestId("gauntlet-purse-change").locator('[aria-hidden="true"]')).toHaveText(`▲ +$${held.toLocaleString("en-US")}`);
    await expect(account.locator(".kd-account-just")).toHaveText("방금");
    await expectAccountPinned(page, viewport);

    // And at the table behind it, the same balance.
    await dismissProtocolBreach(page);
    await expect(page.getByTestId("scene-briefing")).toHaveCount(0);
    await expectAccountHolds(page);
    await expectAccountPinned(page, viewport);
  });
}

// The readouts of 2026-10-22 (C-5, C-11, C-13): 안전선 presses the pushes no
// wall can stop at once, the reveal says what one more push would have done,
// and the next scene's page opens on its speaker's line about that table.
test("안전선 pushes to the safe line at once, the reveal says what one more push would have done, and the next speaker answers the table", async ({ page }) => {
  await openTable(page, "case01", "start");
  await page.locator(".choices .choice").first().click();
  const stage = page.getByTestId("gauntlet-stage");
  const safe = page.getByTestId("commit-safe");
  await expect(safe).toHaveAccessibleName(/^안전선 ×\d+, 안전선까지 밀기 \d+번, 열기 \d+까지$/);
  const [, pushes, heat] = (await safe.getAttribute("aria-label")).match(/(\d+)번, 열기 (\d+)까지/);
  expect(Number(pushes)).toBeGreaterThan(0);
  await safe.click();
  await expect(stage).toHaveAttribute("data-status", "live");
  await expect.poll(async () => Number(await stage.getAttribute("data-gauge"))).toBeGreaterThanOrEqual(Number(heat));
  await expect(safe, "the button is for the first press only").toHaveCount(0);
  await page.getByTestId("commit-confirm").click();
  // G30 (RULES_MARK 9): a cash 3 or less under the wall says so first.
  await expect(page.getByTestId("reveal-afterword")).toHaveText(/^(아슬아슬 ×1\.25 · 벽까지 \d\. )?한 번 더 밀었다면 \+\d+ → \d+, 벽 \d+: (갈 수 있었다|BUST였다)\.$/);
  await page.getByTestId("decision-next").click();
  await expect(page.getByTestId("table-reaction")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
});

// 스토리 모드: the wall is far, and hitting it still costs the pot -- but the
// room does not move on without the analyst, and the next board is not broken.
// The same card on the same scene, busted at the table and then in story
// mode: the table's bust plays the next scene unattended and lands on the one
// after; the story bust lands on that next scene.
test("a bust in story mode plays the next scene, where the table's bust skips it", async ({ page }) => {
  test.setTimeout(120_000);
  const verdict = page.locator(".decision-reveal h2");
  const bustTheFirstCard = async () => {
    await openTable(page, "case01", "start");
    const stage = page.getByTestId("gauntlet-stage");
    await page.locator(".choices .choice").first().click();
    await expect(page.locator(".gx-card.selected")).toHaveCount(1);
    // Not `pushUntilBust`: it ends by reading "bust" off the stage, and a far
    // wall is reached a dozen pushes in, where a press that found the button
    // already closed waits out its two seconds -- by then the slam is over and
    // the stage under the verdict is the next window, live again (seen once in
    // 72 runs, 2026-10-10). The verdict stays up until it is dismissed, so the
    // loop stops on that and the verdict is what is asserted.
    for (let press = 0; press < 30; press += 1) {
      if ((await verdict.isVisible()) || (await stage.getAttribute("data-status")) !== "live") break;
      await page
        .getByTestId("commit-push")
        .click({ timeout: 1_000 })
        .catch(() => {});
    }
    await expect(verdict).toHaveText("BUST", { timeout: 15_000 });
    return readJsonStorage(page, TEST_STORAGE_KEYS.save);
  };

  const atTheTable = await bustTheFirstCard();
  const skipped = atTheTable.log.at(-1).skippedNodeId;
  expect(skipped, "the table's bust skips the scene the card led to").toBeTruthy();
  expect(atTheTable.nodeId).not.toBe(skipped);
  expect(atTheTable.log.at(-1).assistStory).toBeUndefined();
  await expect(page.getByTestId("next-mutations")).toContainText("BLACKOUT");

  // 판 모두 직접 치기 (G43): this table is not the case's 결재 판, and is played by hand only with it.
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: ACCESSIBILITY_SETTINGS_KEY, value: JSON.stringify({ storyMode: true, playAllTables: true }) });
  const inStoryMode = await bustTheFirstCard();
  const entry = inStoryMode.log.at(-1);
  expect(entry.threshold.busted).toBe(true);
  expect(entry.threshold.wall, "the wall it hit was the far one").toBeGreaterThanOrEqual(88);
  expect(entry.assistStory).toBe(true);
  expect(entry.skippedNodeId, "no scene is played without the analyst").toBeUndefined();
  expect(inStoryMode.nodeId, "the next scene is the one the card led to").toBe(skipped);
  // The bust itself is still a bust: the pot is gone and it is counted.
  expect(inStoryMode.dynamics.runPot).toBe(0);
  expect(inStoryMode.dynamics.busts).toBe(1);
  expect(inStoryMode.dynamics.story).toBe(true);
  // And the next board is whole: nothing is dealt face down.
  expect(inStoryMode.dynamics.schema.faceDown).toBeFalsy();
  await expect(page.locator(".decision-reveal")).not.toContainText("BLACKOUT");

  await page.getByTestId("decision-next").click();
  await dismissProtocolBreach(page);
  const stage = page.getByTestId("gauntlet-stage");
  await expect(stage).toHaveAttribute("data-status", "live");
  await expect(stage).not.toHaveClass(/is-face-down/);
  // The band label is SCOUT's button here, its text followed by " · 조회".
  await expect(page.locator(".gx-band-label")).toHaveText(/^벽 88–98(?: · |$)/);
  expect((await readJsonStorage(page, TEST_STORAGE_KEYS.save)).nodeId).toBe(skipped);
});

// G43 (2026-11-26, Q7 (1)): in story mode a case is played by hand on its
// 결재 판 alone. Every other table is cashed at heat 70 the moment its card is
// picked -- on the briefing page or on the table -- and the reveal says so in
// one line, which fits a 360px phone. The entry it logs is a hand's: the
// replay record, the pushes and a gauge the far wall never reached.
const withStory = (page, settings) => page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: ACCESSIBILITY_SETTINGS_KEY, value: JSON.stringify(settings) });
const autoLine = (page) => page.locator(".decision-reveal").getByTestId("reveal-auto");

test("story mode cashes every table but the case's 결재 판 and its held last decision at heat 70, and says so", async ({ page }) => {
  test.setTimeout(120_000);
  expect(isSignNode("case01", nodes.start), "사건 01's first scene is not its 결재 판").toBe(false);
  expect(isSignNode("case01", nodes.c1_aftershock), "c1_aftershock is").toBe(true);
  await page.setViewportSize({ width: 360, height: 740 });
  await withStory(page, { storyMode: true });

  // Picked on the briefing page: the table never asks for a push.
  await startDebugNode(page, "case01", "start", { openTable: false });
  await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
  const card = page.locator("[data-testid='briefing-card']:not([disabled]):not([aria-disabled='true'])").first();
  const actCard = page.getByTestId("act-card-continue");
  await expect(card.or(actCard).first()).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  if (await actCard.isVisible()) await actCard.click();
  await card.click();
  await expect(autoLine(page)).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  await expect(autoLine(page)).toHaveText(/^자동 확정 · 열기 \d+\. 결재 판만 직접 칩니다\.$/);
  const first = (await readJsonStorage(page, TEST_STORAGE_KEYS.save)).log.at(-1);
  expect(first.nodeId).toBe("start");
  expect(first.assistStory).toBe(true);
  expect(first.threshold.busted).toBe(false);
  expect(first.threshold.cause).toBe("cash");
  expect(first.threshold.pushes).toBeGreaterThan(0);
  expect(first.threshold.gauge).toBeGreaterThanOrEqual(STORY_AUTO_HEAT);
  expect(first.threshold.gauge).toBeLessThan(first.threshold.wall);
  expect(first.replay?.events?.at(-1)?.[1], "the replay record ends on its cash, as a hand's").toBe("C");
  // One line, inside the sheet, and the page no wider for it.
  const fit = await autoLine(page).evaluate((line) => ({
    clipped: line.scrollWidth - line.clientWidth,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }));
  expect(fit.clipped).toBeLessThanOrEqual(0);
  expect(fit.overflow).toBeLessThanOrEqual(1);

  // Picked on the table, with the briefing opened first: cashed the same way.
  await page.getByTestId("decision-next").click();
  await dismissProtocolBreach(page);
  const stage = page.getByTestId("gauntlet-stage");
  await expect(stage).toHaveAttribute("data-status", "live");
  const before = (await readJsonStorage(page, TEST_STORAGE_KEYS.save)).nodeId;
  expect(isSignNode("case01", nodes[before])).toBe(false);
  expect(isClosingScene(nodes[before])).toBe(false);
  await page.locator(".choices .choice:not([aria-disabled='true'])").first().click();
  await expect(autoLine(page)).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  const second = (await readJsonStorage(page, TEST_STORAGE_KEYS.save)).log.at(-1);
  expect(second.nodeId).toBe(before);
  expect(second.threshold.gauge).toBeGreaterThanOrEqual(STORY_AUTO_HEAT);

  // The case's last decision, whose 확정 is held, keeps its long press (#686, the user's (1)): one tap commits nothing.
  expect(isClosingScene(nodes.c1_final_sale) && !isSignNode("case01", nodes.c1_final_sale)).toBe(true);
  await startDebugNode(page, "case01", "c1_final_sale");
  await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
  await page.locator(".choices .choice:not([aria-disabled='true'])").first().click();
  await expect(page.locator(".gx-card.selected")).toHaveCount(1);
  await expect(stage).toHaveAttribute("data-status", "live");
  await expect(page.getByTestId("commit-confirm")).toHaveAttribute("data-hold", /.+/);
  await cashStakedCard(page);
  await expect(page.getByTestId("decision-next").or(page.locator(".result-page")).first()).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  await expect(autoLine(page)).toHaveCount(0);

  // The case's 결재 판 is played by hand: the card is staked, the table stays live.
  await startDebugNode(page, "case01", "c1_aftershock");
  await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
  await page.locator(".choices .choice:not([aria-disabled='true'])").first().click();
  await expect(page.locator(".gx-card.selected")).toHaveCount(1);
  await expect(stage).toHaveAttribute("data-status", "live");
  await cashStakedCard(page);
  await expect(page.getByTestId("decision-next").or(page.locator(".result-page")).first()).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  await expect(autoLine(page)).toHaveCount(0);
});

test("판 모두 직접 치기 plays every story table by hand, set from the play header by keyboard; board mode is untouched", async ({ page }) => {
  test.setTimeout(120_000);
  const stage = page.getByTestId("gauntlet-stage");
  const playByHand = async () => {
    await page.locator(".choices .choice:not([aria-disabled='true'])").first().click();
    await expect(page.locator(".gx-card.selected")).toHaveCount(1);
    await expect(stage).toHaveAttribute("data-status", "live");
    await cashStakedCard(page);
    await expect(page.getByTestId("decision-next")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
    await expect(autoLine(page)).toHaveCount(0);
    return (await readJsonStorage(page, TEST_STORAGE_KEYS.save)).log.at(-1);
  };

  // Board mode: the first scene is played by hand, as before G43.
  await openTable(page, "case01", "start");
  const board = await playByHand();
  expect(board.assistStory).toBeUndefined();

  // Story mode with the switch turned on in the play header's comfort settings, by keyboard.
  await withStory(page, { storyMode: true });
  await openTable(page, "case01", "start");
  await page.getByTestId("open-comfort-settings").click();
  const dialog = page.getByTestId("comfort-dialog");
  const toggle = dialog.getByRole("checkbox", { name: /판 모두 직접 치기/ });
  await expect(toggle).not.toBeChecked();
  await toggle.focus();
  await page.keyboard.press("Space");
  await expect(toggle).toBeChecked();
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).playAllTables, ACCESSIBILITY_SETTINGS_KEY)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  const story = await playByHand();
  expect(story.assistStory).toBe(true);
  expect(story.nodeId).toBe("start");
});

/**
 * What a bust's skip cost, as something that can still be read: the reveal's
 * LOST SCENE line is followed by a closed fold with the skipped scene's
 * minutes (SceneMinutes.jsx). The walk is read off the graph
 * (`findSkippedSceneWalk`): the scene of 사건 01 nearest its result where a
 * plain card leads to a scene a bust skips.
 */
async function bustOnSkippedSceneWalk(page) {
  const walk = findSkippedSceneWalk("case01");
  expect(walk, "사건 01 still has a card whose bust skips a scene").not.toBeNull();
  await openTable(page, walk.caseId, walk.fromId);
  await clickElement(cardOf(page, walk.label), `stake ${walk.label}`);
  await expect(page.locator(".gx-card.selected")).toHaveCount(1);
  await bustStakedCard(page);
  return walk;
}

test("a bust's reveal folds the skipped scene minutes: closed, opened from the keyboard, and in the scene's own words", async ({ page }) => {
  test.setTimeout(120_000);
  const walk = await bustOnSkippedSceneWalk(page);
  const skipped = nodes[walk.skippedId];
  const reveal = page.locator(".decision-reveal");
  const next = page.getByTestId("decision-next");
  const fold = reveal.getByTestId("scene-minutes");
  const summary = fold.locator("summary");

  // The bust's log entry names the scene the room played alone, and the run stands on the one after it.
  await expect.poll(async () => (await readJsonStorage(page, TEST_STORAGE_KEYS.save)).log.at(-1).skippedNodeId, { timeout: TRANSITION_TIMEOUT_MS }).toBe(walk.skippedId);
  expect((await readJsonStorage(page, TEST_STORAGE_KEYS.save)).nodeId).toBe(walk.onwardId);

  // The line that was there before, and under it one fold, closed.
  await expect(page.getByTestId("blackout-skip")).toContainText(`「${skipped.title}」`);
  await expect(fold).toHaveCount(1);
  await expect(fold).toHaveJSProperty("open", false);
  await expect(fold.locator("div > p").first()).toBeHidden();
  await expectSceneMinutes(fold, skipped);

  // From the keyboard: focus opens on the way out, Shift+Tab steps back to the fold (the focusable just
  // before it; a short reveal heads its sheet with 자세히, so Tab would wrap there), Enter opens it.
  await expect(next).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(summary).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(fold).toHaveJSProperty("open", true);
  await expect(fold.locator("div > p").first()).toBeVisible();
  await expect(fold.locator("div > p.spoken-line")).toBeVisible();
  // Enter was the fold's: the reveal is still up, on the same verdict, and the run has not moved.
  await expect(reveal).toBeVisible();
  await expect(reveal.locator("h2")).toHaveText("BUST");
  await expect(summary).toBeFocused();
  expect((await readJsonStorage(page, TEST_STORAGE_KEYS.save)).nodeId).toBe(walk.onwardId);
  // And it closes again on the same key.
  await page.keyboard.press("Enter");
  await expect(fold).toHaveJSProperty("open", false);
  await page.keyboard.press("Enter");
  await expect(fold).toHaveJSProperty("open", true);

  // Tab goes on to the way out, which still leaves: the next table is the scene after the skipped one.
  await page.keyboard.press("Tab");
  await expect(next).toBeFocused();
  await clickElement(next, "next after reading the minutes");
  await expect(page.locator(".decision-reveal-backdrop")).toHaveCount(0, { timeout: TRANSITION_TIMEOUT_MS });
  await dismissProtocolBreach(page);
  await expect(page.getByTestId("gauntlet-stage")).toHaveAttribute("data-status", "live");
  expect((await readJsonStorage(page, TEST_STORAGE_KEYS.save)).nodeId).toBe(walk.onwardId);
});

test("a cash on the same card shows no skipped scene minutes", async ({ page }) => {
  const walk = findSkippedSceneWalk("case01");
  expect(walk, "사건 01 still has a card whose bust skips a scene").not.toBeNull();
  await openTable(page, walk.caseId, walk.fromId);
  await clickElement(cardOf(page, walk.label), `stake ${walk.label}`);
  await cashStakedCard(page);
  await expect(page.getByTestId("decision-next")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  const reveal = page.locator(".decision-reveal");
  await expect(reveal.locator("h2")).toHaveText(/^×/);
  await expect(reveal.getByTestId("blackout-skip")).toHaveCount(0);
  await expect(reveal.getByTestId("scene-minutes")).toHaveCount(0);
  await expect(reveal.locator("details")).toHaveCount(0);
  // The scene the bust would have skipped is the one the run plays next.
  await expect.poll(async () => (await readJsonStorage(page, TEST_STORAGE_KEYS.save)).nodeId, { timeout: TRANSITION_TIMEOUT_MS }).toBe(walk.skippedId);
  const saved = await readJsonStorage(page, TEST_STORAGE_KEYS.save);
  expect(saved.log.at(-1).threshold.busted).toBeFalsy();
  expect(saved.log.at(-1).skippedNodeId).toBeUndefined();
});

/**
 * With the fold open the sheet is longer, and on a phone it scrolls. The way
 * out is a row stuck to the sheet's foot (see the test of that row above): it
 * has to stay under the pointer wherever the sheet is scrolled to, and take it.
 */
for (const size of [LAYOUT_VIEWPORTS.phone, LAYOUT_VIEWPORTS["small phone"]]) {
  test(`the reveal's next button takes the pointer with the skipped scene minutes open at ${size.width}x${size.height}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize(size);
    const walk = await bustOnSkippedSceneWalk(page);
    const next = page.getByTestId("decision-next");
    await waitForEntrance(page.locator(".decision-reveal-backdrop"));
    const fold = page.locator(".decision-reveal").getByTestId("scene-minutes");
    await clickElement(fold.locator("summary"), "open the minutes");
    await expect(fold).toHaveJSProperty("open", true);
    await expect(fold.locator("div > p").first()).toBeVisible();

    // Where the pointer lands on the button: at the sheet's top, with the fold
    // at the top of what is shown, and at the sheet's foot.
    const hitAt = (place) =>
      page.locator(".decision-reveal").evaluate((sheet, where) => {
        if (where === "top") sheet.scrollTop = 0;
        else if (where === "foot") sheet.scrollTop = sheet.scrollHeight;
        else sheet.querySelector("[data-testid='scene-minutes']").scrollIntoView({ block: "start" });
        const button = sheet.querySelector("[data-testid='decision-next']");
        const box = button.getBoundingClientRect();
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        return {
          onScreen: box.top >= 0 && box.bottom <= innerHeight && box.left >= 0 && box.right <= innerWidth,
          hit: hit && (hit === button || button.contains(hit)) ? "" : hit ? `<${hit.tagName.toLowerCase()} class="${hit.getAttribute("class") ?? ""}">` : "nothing",
          widest: Math.round(Math.max(...[...sheet.querySelectorAll("[data-testid='scene-minutes'], [data-testid='scene-minutes'] *")].map((element) => element.getBoundingClientRect().right))),
          innerWidth,
        };
      }, place);
    for (const place of ["top", "fold", "foot"]) {
      const at = await hitAt(place);
      expect(at.onScreen, `${place}: the next button is on the screen`).toBe(true);
      expect(at.hit, `${place}: the pointer on the next button lands on ${at.hit}`).toBe("");
      expect(at.widest, `${place}: the open minutes are wider than the screen`).toBeLessThanOrEqual(at.innerWidth + 1);
    }

    // And it takes a press where it is, with the fold still open above it.
    await page.locator(".decision-reveal").evaluate((sheet) => sheet.querySelector("[data-testid='scene-minutes']").scrollIntoView({ block: "start" }));
    await expect(fold).toHaveJSProperty("open", true);
    await pressAt(page, next);
    await expect(page.locator(".decision-reveal-backdrop")).toHaveCount(0, { timeout: TRANSITION_TIMEOUT_MS });
    expect((await readJsonStorage(page, TEST_STORAGE_KEYS.save)).nodeId).toBe(walk.onwardId);
  });
}

/**
 * 19-b (결정 Q19-2b (1), 2026-12-07): the briefing after a scene a bust skipped
 * opens on what went on without the analyst -- one sentence of a shared pool
 * (viewModels/sceneBridge.js), the same row in every language -- in place of
 * the echo of the card that bust. 사건 01's 「179.6%」: every card there leads
 * to the same scene, so whichever card is dealt first busts onto the same skip.
 * The line stays inside its panel on both phones, the portrait stays drawn,
 * and 판 열기 sits where it sat on the briefing before.
 */
const AWAY_FROM = "accounting";
const AWAY_SKIPPED = "c1_witness";
const AWAY_POOLS = { ko: koRunLines.bridge.away, en: enRunLines.bridge.away, ja: jaRunLines.bridge.away };
for (const size of [LAYOUT_VIEWPORTS.phone, LAYOUT_VIEWPORTS["small phone"]]) {
  for (const lang of ["ko", "en", "ja"]) {
    test(`the briefing after a skipped scene says what went on without the analyst at ${size.width}x${size.height} in ${lang} @once`, async ({ page }) => {
      test.setTimeout(120_000);
      expect(nodes[AWAY_FROM].choices.filter((choice) => choice.type !== "reframe").every((choice) => choice.next === AWAY_SKIPPED), "every card of the scene leads to the skipped one").toBe(true);
      // The static shell carries none of the pool: the line is the runtime's.
      const shell = await (await page.request.get("/")).text();
      for (const line of AWAY_POOLS[lang]) expect(shell).not.toContain(line);

      await page.addInitScript(([key, code]) => localStorage.setItem(key, code), [LOCALE_KEY, lang]);
      await page.setViewportSize(size);
      await startDebugNode(page, "case01", AWAY_FROM, { openTable: false });
      await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
      const open = page.getByTestId("open-table");
      await expect(open).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await expect(page.getByTestId("scene-bridge"), "a scene opened by a jump has no line").toHaveCount(0);
      await waitForEntrance(page.locator(".gx-comic-grid"));
      const boxOf = (locator) => locator.evaluate((element) => {
        const box = element.getBoundingClientRect();
        return [box.left, box.top, box.width, box.height].map(Math.round);
      });
      const openBefore = await boxOf(open);

      await dismissProtocolBreach(page);
      await page.locator(".choices .choice:not([aria-disabled='true'])").first().click();
      await expect(page.locator(".gx-card.selected")).toHaveCount(1);
      await bustStakedCard(page);
      await expect.poll(async () => (await readJsonStorage(page, TEST_STORAGE_KEYS.save)).log.at(-1).skippedNodeId, { timeout: TRANSITION_TIMEOUT_MS }).toBe(AWAY_SKIPPED);
      await clickElement(page.getByTestId("decision-next"), "next after the bust");
      await expect(page.locator(".decision-reveal-backdrop")).toHaveCount(0, { timeout: TRANSITION_TIMEOUT_MS });

      // The same row of the pool in every language, fixed by the skipped scene.
      const bridge = page.getByTestId("scene-bridge");
      // A draft or an act card may stand before the briefing; the briefing itself is left up.
      const gate = page.locator("[data-testid='act-card-continue'], [data-testid='relic-skip']").first();
      await expect(bridge.or(gate).first()).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
      for (let pass = 0; pass < 4 && !(await bridge.isVisible()) && (await gate.isVisible()); pass += 1) {
        await gate.click({ force: true });
        await expect(bridge.or(gate).first()).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
      }
      await expect(bridge).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
      const row = koRunLines.bridge.away.indexOf(getAwayBridge(AWAY_SKIPPED));
      expect(row).toBeGreaterThanOrEqual(0);
      await expect(bridge).toHaveText(AWAY_POOLS[lang][row]);
      await page.evaluate(() => document.fonts.ready);
      await waitForEntrance(page.locator(".gx-comic-grid"));

      const measure = () =>
        page.evaluate(() => {
          const line = document.querySelector("[data-testid='scene-bridge']");
          const panel = line.closest(".gx-panel").getBoundingClientRect();
          const box = line.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(line);
          const frame = document.querySelector(".gx-speaker-frame");
          const face = frame.querySelector("img") ?? frame;
          const faceBox = face.getBoundingClientRect();
          return {
            rows: new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size,
            clipped: line.scrollWidth > line.clientWidth + 1 || line.scrollHeight > line.clientHeight + 1,
            outside: box.left < panel.left - 1 || box.right > panel.right + 1,
            sideways: document.documentElement.scrollWidth > innerWidth + 1,
            face: getComputedStyle(frame).display !== "none" && getComputedStyle(frame).visibility !== "hidden" && faceBox.width >= 64 && faceBox.height >= 64 && faceBox.left >= 0 && faceBox.right <= innerWidth,
          };
        });
      // As drawn, and with each of the pool's eight sentences in the line's place: two rows at most, whole.
      const drawn = await measure();
      expect(drawn, JSON.stringify(drawn)).toMatchObject({ clipped: false, outside: false, sideways: false, face: true });
      for (const sentence of AWAY_POOLS[lang]) {
        await bridge.evaluate((element, text) => { element.textContent = text; }, sentence);
        const at = await measure();
        expect(at, `${sentence}: ${JSON.stringify(at)}`).toMatchObject({ clipped: false, outside: false, sideways: false, face: true });
        expect(at.rows, `${sentence}: rows`).toBeLessThanOrEqual(2);
      }
      await bridge.evaluate((element, text) => { element.textContent = text; }, AWAY_POOLS[lang][row]);

      // 판 열기 is where the briefing before had it.
      await page.evaluate(() => window.scrollTo(0, 0));
      const openAfter = await boxOf(open);
      for (const [index, value] of openBefore.entries()) expect(Math.abs(openAfter[index] - value), `판 열기 ${openBefore} -> ${openAfter}`).toBeLessThanOrEqual(1);

      // And the table still opens from it.
      await dismissProtocolBreach(page);
      await expect(page.getByTestId("gauntlet-stage")).toHaveAttribute("data-status", "live");
    });
  }
}

test("cashing without a single push seals the best card on the next board", async ({ page }) => {
  await openTable(page, "case01", "start");
  await page.locator(".choices .choice").first().click();
  await page.getByTestId("commit-confirm").click();
  await expect(page.getByTestId("next-mutations")).toContainText("COLD FEET");
  await expect(page.getByTestId("next-mutations")).toContainText("FRACTURE");
  await page.getByTestId("decision-next").click();
  await expect(page.getByTestId("active-mutations")).toContainText("COLD FEET");
  await expect(page.getByTestId("active-rule-objective")).toContainText("금고로 넘겨라");
  await expect(page.getByTestId("fracture-tax").first()).toContainText("×1.5");
  const sealed = page.locator(".gx-card.is-sealed");
  await expect(sealed).toHaveCount(1);
  await expect(page.getByTestId("sealed-card-lock")).toContainText("최고 칩 봉인");
  await expect(page.getByTestId("sealed-card-lock")).toContainText("30");
  await dismissProtocolBreach(page);
  await sealed.click();
  await expect(page.getByTestId("commit-confirm")).toBeDisabled();
  for (let press = 0; press < 6 && (await page.getByTestId("commit-confirm").isDisabled()); press += 1) {
    await page.getByTestId("commit-push").click();
  }
  await expect(page.getByTestId("commit-confirm")).toBeEnabled();
});

test("two hot cashouts trigger an overclock payout banner", async ({ page }) => {
  test.setTimeout(150_000);
  // G46 (RULES_MARK 12): a hot cash is one at heartbeat 110 or over; the wall is set near enough to race it, past any push.
  await openHotWall(page, "case01", "start");
  await page.locator(".choices .choice").first().click();
  await pushToHotCash(page);
  await expect(page.getByTestId("gauntlet-overdrive")).toContainText("점화");

  // The first hot cash taken: the chain stands at one when the next board opens.
  await openHotWall(page, "case01", "start", 1);
  await page.locator(".choices .choice").first().click();
  await pushToHotCash(page);
  await expect(page.getByTestId("gauntlet-overdrive")).toContainText("오버클럭 준비");
  await page.getByTestId("commit-confirm").click();
  await expect(page.locator(".decision-reveal")).toHaveClass(/is-overdrive/);
  await expect(page.getByTestId("overdrive-payout")).toContainText("오버클럭 발동");
  await expect(page.getByTestId("next-mutations")).toContainText("OVERCLOCK");
  await page.getByTestId("decision-next").click();
  await expect(page.getByTestId("active-mutations")).toContainText("OVERCLOCK");
  await expect(page.getByTestId("overclock-card-boost").first()).toContainText("×2");
});

/**
 * C-15 (2026-10-25, draft for after W47): a card shows less until it is staked.
 * A board rule's badge is folded on the cards not staked -- the chips and the
 * burn already print what the rule does to them -- and the staked card's
 * detail does not print its burn a second time (on a FRACTURE board the second
 * copy was the unbilled number). Display only: the burn and the chips are the
 * numbers they were.
 */
test("a board rule's badge waits for the staked card, whose detail does not repeat its burn", async ({ page }) => {
  await openBrokenBoard(page, "case02", "c2_start_people", { schema: OVERCLOCKED_BOARD });
  // The frame loop shakes the table near the wall, and a shaking card is never
  // "stable" for a click (seen on mobile-chromium, 2026-10-25); the shake is a
  // transform, so stilling it moves nothing (measureStakedTable does the same).
  await page.addStyleTag({ content: ".debug-overlay { display: none !important; } .gx-table { transform: none !important; }" });
  const billed = page.locator(".gx-card.is-fractured").first();
  const burn = billed.locator(".gx-card-burn");
  await expect(burn).toBeVisible();
  await expect(billed.getByTestId("fracture-tax")).toBeHidden();
  await expect(page.getByTestId("fracture-tax").first()).toContainText("×1.5");
  const burnLabel = (await burn.textContent()).replace(/\s*[+-]?\d.*$/, "").trim();
  expect(burnLabel.length).toBeGreaterThan(0);

  await billed.click();
  await expect(billed).toHaveAttribute("aria-pressed", "true");
  await expect(billed.getByTestId("fracture-tax")).toBeVisible();
  await expect(billed.getByTestId("fracture-tax")).toContainText("×1.5");
  const detail = billed.locator(".gx-card-preview i:not(.gx-card-crack)");
  await expect(detail.first()).toBeVisible();
  await expect(detail.filter({ hasText: burnLabel })).toHaveCount(0);
  // The cards not staked still fold theirs.
  for (const other of await page.locator(".gx-card.is-fractured:not(.selected)").all()) {
    await expect(other.getByTestId("fracture-tax")).toBeHidden();
  }
});

/**
 * The reveal's list of the next board's rules says the board is broken only
 * when it is. Its heading read 다음 판이 이렇게 부서진다 over every list -- over
 * an OVERCLOCK the player had earned and over the REBOOT of a closed case --
 * and every row was drawn as damage. The heading now follows the list, and a
 * row that is not a penalty is drawn as a rule the board carries (`gx-carry`).
 *
 * Which rules only cost the player is written out here and not read from the
 * engine (`isPenaltyMutation`), which is what the reveal itself asks.
 */
const PENALTY_RULES = new Set(["blackout", "aftershock", "silence", "heatDebt", "coldFeet", "fracture"]);

/** The list as the reveal draws it: its heading, and each row's rule with whether it is drawn as a carried rule. */
async function readNextRules(page) {
  await expect(page.getByTestId("decision-next")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  const list = page.getByTestId("next-mutations");
  await expect(list).toBeVisible();
  const heading = (await list.locator(":scope > span").textContent()).trim();
  const rows = await list.locator("li.gx-mutation").evaluateAll((items) =>
    items.map((item) => ({ id: [...item.classList].find((name) => name.startsWith("mut-"))?.slice(4) ?? "", carry: item.classList.contains("gx-carry") })),
  );
  return { heading, rows, ids: rows.map((row) => row.id) };
}

/** Every row is drawn for what its rule is: a penalty plain, anything else as a carried rule. */
function expectRowsDrawnByKind(rows) {
  expect(rows.length, "the list has rows").toBeGreaterThan(0);
  for (const row of rows) expect(row.carry, `${row.id} is ${PENALTY_RULES.has(row.id) ? "a penalty: not drawn as a carried rule" : "not a penalty: drawn as a carried rule"}`).toBe(!PENALTY_RULES.has(row.id));
}

/**
 * Two scenes of a case in a row that each deal a plain card costing less than
 * FRACTURE asks for (FRACTURE_MIN_BURN of one resource): cashed, neither breaks the next
 * board, so two hot cashes on them leave OVERCLOCK alone in the list.
 */
function findCoolWalk(caseId = "case01") {
  const results = new Set(Object.values(CASE_RESULT_NODES));
  const cool = (node) =>
    (node?.choices ?? []).find(
      (choice) =>
        choice.type !== "reframe" &&
        !choice.requiredAuthority &&
        !choice.branchCondition &&
        nodes[choice.next] &&
        // Neither card closes the case: a closed case deals REBOOT and nothing else.
        !results.has(choice.next) &&
        Object.entries(choice.effect ?? {}).every(([key, value]) => value === 0 || isResourceGain(key, value) || Math.abs(value) < FRACTURE_MIN_BURN),
    );
  for (const firstId of nodeOrders[caseId]) {
    const first = cool(nodes[firstId]);
    if (!first) continue;
    const second = cool(nodes[first.next]);
    if (second) return { caseId, firstId, first: first.label, secondId: first.next, second: second.label };
  }
  return null;
}

/**
 * Pushes the staked card to a hot cash (x4 is heat 22) and no further. From
 * under 24 one push adds 15 at most, so the heat stays under 40: short of the
 * nearest wall a board can draw (56) and of HEAT DEBT (60).
 */
async function pushToHotCash(page) {
  const stage = page.getByTestId("gauntlet-stage");
  const heat = async () => Number(await stage.getAttribute("data-gauge"));
  // One push (a cash with none deals COLD FEET) from HOT_WALL's 40 lands at 55 at most; the clock's creep
  // carries it on to HOT_HEAT, where the near wall races the heart past 110, and the cash is taken before 60, where it would deal HEAT DEBT.
  const before = await heat();
  await page.getByTestId("commit-push").click();
  await expect.poll(heat, { timeout: 5_000 }).toBeGreaterThan(before);
  await expect.poll(heat, { timeout: 30_000, intervals: [100] }).toBeGreaterThanOrEqual(HOT_HEAT);
  expect(await heat(), "the card is hot enough to build the chain, and under HEAT DEBT").toBeLessThan(60);
  await expect(stage).toHaveAttribute("data-status", "live");
}

/**
 * G46 (RULES_MARK 12): the OVERCLOCK chain asks for a cash at heartbeat 110 or
 * over (HOT_CASH_BPM). A board opened at heat 40 under a wall of 72 to 74, its
 * tell off by 1 at most: at 56 the heart reads 118 or more (at 40 under 85),
 * and one push and the creep never reach the wall before the cash at 60.
 * `streak` is the chain the run already holds.
 */
const HOT_HEAT = 56;
const HOT_WALL = Object.freeze({ wallMin: 72, wallMax: 74, startGauge: 40, tellError: 1 });
// The case opened in the middle third of 피로, 시간 and 정당성: no story tilt (G31) lays its own heartbeat error over HOT_WALL's.
const UNTILTED_OPEN = Object.freeze({ resources: Object.freeze({ fatigue: 18, time: 68, legitimacy: 52 }) });
async function openHotWall(page, caseId, nodeId, streak = 0) {
  // A season begun before 17: OVERCLOCK in 사건 01, and the board opens at HOT_WALL's 40 with no start heat (9-a).
  await openBrokenBoard(page, caseId, nodeId, { schema: HOT_WALL, streak, open: UNTILTED_OPEN, run: BEFORE_SEVENTEEN });
  await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
}

test("a bust's next rules are headed as a broken board, and no row is drawn as a carried rule", async ({ page }) => {
  // 사건 04 is where AFTERSHOCK opens (N18).
  await openTable(page, "case04", CASE_START_NODES.case04);
  await page.locator(".choices .choice").first().click();
  await pushUntilBust(page);
  await expect(page.locator(".decision-reveal h2")).toHaveText("BUST", { timeout: TRANSITION_TIMEOUT_MS });
  const list = await readNextRules(page);
  expect(list.ids, "a bust deals BLACKOUT and AFTERSHOCK").toEqual(expect.arrayContaining(["blackout", "aftershock"]));
  expect(list.ids.filter((id) => !PENALTY_RULES.has(id)), "a bust deals nothing but penalties").toEqual([]);
  expect(list.heading).toMatch(/부서진다/);
  expectRowsDrawnByKind(list.rows);
  expect(list.rows.some((row) => row.carry)).toBe(false);
});

test("an earned OVERCLOCK's next rules are not headed as a broken board, and its row is drawn as a carried rule", async ({ page }) => {
  test.setTimeout(120_000);
  const walk = findCoolWalk();
  expect(walk, "사건 01 still has two scenes in a row with a card that fractures nothing").not.toBeNull();
  // The first hot cash already taken (the chain at one), on a board whose near wall races the heart and no push meets (G46).
  await openHotWall(page, walk.caseId, walk.secondId, 1);
  await cardOf(page, walk.second).click();
  await pushToHotCash(page);
  await expect(page.getByTestId("gauntlet-overdrive")).toContainText("오버클럭 준비");
  await page.getByTestId("commit-confirm").click();
  await expect(page.getByTestId("overdrive-payout")).toContainText("오버클럭 발동", { timeout: TRANSITION_TIMEOUT_MS });
  const list = await readNextRules(page);
  expect(list.ids, "two hot cashes deal OVERCLOCK").toContain("overclock");
  expect(list.ids.filter((id) => PENALTY_RULES.has(id)), "nothing in this list costs the player").toEqual([]);
  expect(list.heading).toMatch(/규칙/);
  expect(list.heading).not.toMatch(/부서진다/);
  expectRowsDrawnByKind(list.rows);
  await expect(page.getByTestId("next-mutations").locator("li.mut-overclock")).toHaveClass(/(^|\s)gx-carry(\s|$)/);
});

test("a closed case's next rules are REBOOT, not headed as a broken board, and drawn as a carried rule", async ({ page }) => {
  await openTable(page, "case01", "c1_aftershock");
  await page.locator(".choices .choice:not([aria-disabled='true'])").first().click();
  await page.getByTestId("commit-push").click();
  await page.getByTestId("commit-confirm").click();
  const list = await readNextRules(page);
  await expect(page.getByTestId("decision-next")).toContainText("사건 결과");
  expect(list.ids, "a closed case deals REBOOT").toContain("reboot");
  expect(list.ids.filter((id) => PENALTY_RULES.has(id)), "a closed case deals no penalty").toEqual([]);
  expect(list.heading).toMatch(/규칙/);
  expect(list.heading).not.toMatch(/부서진다/);
  expectRowsDrawnByKind(list.rows);
  await expect(page.getByTestId("next-mutations").locator("li.mut-reboot")).toHaveClass(/(^|\s)gx-carry(\s|$)/);
});

test("a second tab asks before it busts a bet another tab is holding", async ({ page, context }) => {
  await openTable(page, "case01", "start");
  await page.locator(".choices .choice").first().click();
  await page.getByTestId("commit-push").click();

  // A tab that only looks: it is asked, leaves the bet alone, and the first tab
  // plays on without being locked.
  const looker = await context.newPage();
  await looker.goto("/?debug=1");
  await looker.waitForSelector(".game-shell");
  await expect(looker.getByTestId("table-held-elsewhere")).toBeVisible();
  await looker.getByTestId("leave-held-window").click();
  // 그 탭에 두기 answers the question: it goes, and what stands in its place
  // says the bet is in the other tab. The dialog used to stay up, drawn over
  // that notice, with both of its buttons still live.
  await expect(looker.getByTestId("table-held-elsewhere")).toHaveCount(0);
  await expect(looker.getByRole("alertdialog")).toHaveCount(0);
  await expect(looker.getByTestId("claim-held-window")).toHaveCount(0);
  await expect(looker.getByTestId("table-lost-to-tab")).toBeVisible();
  await looker.close();
  await expect(page.getByTestId("table-lost-to-tab")).toHaveCount(0);
  await page.getByTestId("commit-confirm").click();
  await page.getByTestId("decision-next").click();
  expect((await readJsonStorage(page, TEST_STORAGE_KEYS.save)).dynamics.busts).toBe(0);

  // A tab that takes over: the held bet settles as a bust and the first tab locks.
  // The next board opens on its briefing page, which may carry a breach panel.
  await dismissProtocolBreach(page);
  await page.locator(".choices .choice").first().click();
  const taker = await context.newPage();
  await taker.goto("/?debug=1");
  await taker.waitForSelector(".game-shell");
  await taker.getByTestId("claim-held-window").click();
  await expect(taker.getByTestId("decision-next")).toBeVisible();
  await expect(page.getByTestId("table-lost-to-tab")).toBeVisible();
  expect((await readJsonStorage(taker, TEST_STORAGE_KEYS.save)).dynamics.busts).toBe(1);
  await taker.close();
});

test("reduced motion keeps the bust and the heat, and loses only the shake", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openTable(page, "case01", "start");
  await page.locator(".choices .choice").first().click();
  // A push is a push: nothing rises off the button to say when it landed.
  await page.getByTestId("commit-push").click();
  await expect(page.locator(".gx-grade, .gx-beat-ring")).toHaveCount(0);
  // The streak's line is words, not movement, and is there as it always is.
  await expect(page.getByTestId("gauntlet-logic")).toBeVisible();
  for (let press = 0; press < 2; press += 1) await page.getByTestId("commit-push").click();
  await expect.poll(() => page.evaluate(() => Number(getComputedStyle(document.querySelector("[data-testid='gauntlet-stage']")).getPropertyValue("--gx-heat")))).toBeGreaterThan(0);
  const shake = await page.evaluate(() => getComputedStyle(document.querySelector("[data-testid='gauntlet-stage']")).getPropertyValue("--gx-shake-x").trim());
  // Registered as a length, so the computed value is the number, however it was written.
  expect(Math.abs(Number.parseFloat(shake) || 0)).toBe(0);
  await pushUntilBust(page);
  await expect(page.getByTestId("gauntlet-stage")).toHaveClass(/is-bust/);
  await expect(page.locator(".gx-slam-bust")).toBeVisible();
  await expect(page.locator(".gx-fx-bust")).toHaveCount(1);
});

test("the briefing page holds the clock, stakes a card from the page, and opens the table when it runs out", async ({ page }) => {
  // The page's own clock, driven from here. This test used to wait on the wall
  // clock -- up to twenty seconds for a reading time that was twelve to
  // thirty-five then, so a longer scene body would have failed it.
  //
  // Thirty seconds of the page's clock is about 1,800 frames, each one drawn:
  // that alone took 30 to 52 seconds here on 2026-10-08, and late in a run of
  // the whole file it passed the default sixty and the test died mid-wait on
  // whichever line it had reached (Chromium at one line, the phone at another).
  // The clock has been ten characters a second since 2026-10-13, so the page
  // run out below is 37 seconds where it was 26: about 42 seconds of the
  // page's clock in all, where it was 31.
  test.setTimeout(150_000);
  await page.clock.install();
  await startDebugNode(page, "case01", "start", { openTable: false });
  const briefing = page.getByTestId("scene-briefing");
  await expect(briefing).toBeVisible();
  await expect(briefing.getByRole("dialog")).toBeVisible();
  await expect(briefing.locator(".gx-balloon")).not.toBeEmpty();
  await expect(briefing.getByTestId("briefing-question")).toContainText("당신의 판단");
  // The case file's facts and trace, and G31's line: a season's first case opens rested and unhurried.
  await expect(briefing.locator(".gx-panel-file li")).toHaveCount(5);
  await expect(briefing.getByTestId("briefing-tilt")).toContainText("피로 10");
  const timer = page.getByTestId("reading-timer");
  const first = Number(await timer.locator("b").textContent());
  expect(first).toBeGreaterThanOrEqual(12);
  await page.clock.runFor(3_000);
  expect(Number(await timer.locator("b").textContent())).toBeLessThan(first);
  // The table's own clock has not moved while the page was up: 45, and G31 (RULES_MARK 9,
  // storyTilt.js) gives a case opened on 남은 시간 72 (the season's start) TILT_CLOCK more.
  await expect(page.locator(".gx-clock b")).toHaveText("47");

  // A card picked on the page opens the table with that card on it.
  const label = await briefing.getByTestId("briefing-card").nth(1).locator("span").first().textContent();
  await briefing.getByTestId("briefing-card").nth(1).click();
  await expect(briefing).toHaveCount(0);
  await expect(page.locator(".choices .choice.selected").getByTestId("card-label")).toHaveText(label);
  await expect(page.getByTestId("commit-push")).toBeEnabled();

  // Left alone, a page runs out. The first time the clock would open a table
  // it asks once whether to open them by hand from now on (ReadingClockAsk.jsx);
  // left to the clock, the table opens with nothing staked.
  await startDebugNode(page, "case01", "c1_branch_people", { openTable: false });
  await expect(page.getByTestId("scene-briefing")).toBeVisible();
  const reading = Number(await page.getByTestId("reading-timer").locator("b").textContent());
  expect(reading).toBeLessThanOrEqual(95);
  await page.clock.runFor((reading - 2) * 1000);
  await expect(page.getByTestId("scene-briefing")).toBeVisible();
  await page.clock.runFor(4_000);
  const ask = page.getByTestId("reading-clock-ask");
  await expect(ask).toContainText("다 읽고 직접 열기로 바꿀까요?");
  await expect(page.getByTestId("reading-timer")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("reading-clock-hold")).toBeFocused();
  // The table's clock has not moved while the page asked (45, and G31's TILT_CLOCK on a season's first case).
  await expect(page.locator(".gx-clock b")).toHaveText("47");
  await page.getByTestId("reading-clock-keep").click();
  await expect(page.getByTestId("scene-briefing")).toHaveCount(0);
  await expect(page.getByTestId("commit-push")).toBeEnabled();
  await expect(page.locator(".choices .choice.selected")).toHaveCount(0);
  const settings = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), ACCESSIBILITY_SETTINGS_KEY);
  expect(settings, "asked once, and the clock still opens tables").toMatchObject({ readingClockAsked: true, holdReadingClock: false });
});

test("프롤로그 01-02 open with the reading clock held until it has asked, and 03 on runs", async ({ page }) => {
  for (const [caseId, nodeId, held] of [["prologue01", "p1_start", true], ["prologue02", "p2_start", true], ["prologue03", "p3_start", false]]) {
    await startDebugNode(page, caseId, nodeId, { openTable: false });
    await expect(page.getByTestId("reading-timer"), `${caseId}`).toHaveAttribute("aria-checked", String(held));
  }
  // Answered once, the setting decides every page: asked and left to the clock, 01 runs too.
  // Seeded on every load, not written into this page: kept storage resumed the
  // run on 프롤로그 03 and the debug picker was never drawn.
  await page.addInitScript((key) => localStorage.setItem(key, JSON.stringify({ readingClockAsked: true })), ACCESSIBILITY_SETTINGS_KEY);
  await startDebugNode(page, "prologue01", "p1_start", { openTable: false });
  await expect(page.getByTestId("reading-timer")).toHaveAttribute("aria-checked", "false");
});

/**
 * 번쩍임·흔들림 줄이기, on a page. What the setting does to a frame is held
 * without a browser (tests/unit/table-motion.test.mjs), and what its rules say
 * is read from the sheet; neither shows that the two meet on a real table --
 * that the attribute is on <html>, the rules win the cascade against the
 * table's own, and the frame loop is the one writing the variables.
 */
/** What a LOCK press flashes (GauntletStage's `focus`): the one flash a press still makes. */
const LOCK_FLASH = 0.38;

/** Every element and pseudo-element on the stage that is animating, by name. */
function animatingOnStage(page) {
  return page.evaluate(() => {
    const found = [];
    for (const element of document.querySelectorAll(".gauntlet-stage *")) {
      for (const pseudo of [null, "::before", "::after"]) {
        const name = getComputedStyle(element, pseudo).animationName;
        if (name === "none") continue;
        found.push({ who: `${element.tagName.toLowerCase()}.${String(element.getAttribute("class") ?? "").split(/\s+/).join(".")}${pseudo ?? ""}`, name, exempt: !pseudo && (element.matches(".gx-equip-toast") || Boolean(element.closest(".gx-plate"))) });
      }
    }
    return found;
  });
}

test("calm effects still the stage on a real table: only the toast's fade animates, nothing shakes, and a flash is a third", async ({ page }) => {
  // The table as it is without the setting, so the checks below are known to
  // be able to fail: a bust animates the stage (the heat wash, the two flashes,
  // the slam), and those are among the rules the setting has to beat.
  await openTable(page, "case01", "start");
  await page.locator(".choices .choice").first().click();
  await expect(page.locator("html")).not.toHaveAttribute("data-calm-effects", "");
  await pushUntilBust(page);
  await expect(page.locator(".gx-slam-bust")).toBeVisible();
  await expect.poll(async () => (await animatingOnStage(page)).filter((entry) => !entry.exempt).length, { message: "an ordinary bust animates the stage" }).toBeGreaterThan(0);

  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: ACCESSIBILITY_SETTINGS_KEY, value: JSON.stringify({ calmEffects: true }) });
  await openTable(page, "case01", "start");
  await expect(page.locator("html")).toHaveAttribute("data-calm-effects", "");
  await page.locator(".choices .choice").first().click();
  await expect(page.locator(".gx-card.selected")).toBeVisible();
  await expect.poll(async () => (await animatingOnStage(page)).filter((entry) => !entry.exempt), { message: "nothing on a calm stage animates but the toast and the plate" }).toEqual([]);

  // The frame loop's variables, watched on the elements that read them for as
  // long as the table is played: the largest flash and the largest shake.
  await page.evaluate(() => {
    const seen = { flash: 0, shake: 0, frames: 0 };
    window.__fxSeen = seen;
    const number = (selector, name) => Math.abs(Number.parseFloat(getComputedStyle(document.querySelector(selector) ?? document.body).getPropertyValue(name)) || 0);
    const watch = () => {
      seen.frames += 1;
      seen.flash = Math.max(seen.flash, number(".gx-fx-flash", "--gx-flash"));
      seen.shake = Math.max(seen.shake, number(".gx-table", "--gx-shake-x"), number(".gx-table", "--gx-shake-y"));
      requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
  });

  // The streak's line and the cards' types are text: the setting leaves them as they are.
  const line = page.getByTestId("gauntlet-logic");
  await expect(line).toBeVisible();
  await expect(line).toContainText("콤보 0");
  expect(await line.evaluate((element) => ({ animation: getComputedStyle(element).animationName, opacity: Number(getComputedStyle(element).opacity) }))).toEqual({ animation: "none", opacity: 1 });
  await expect(page.locator(".choices .choice").first().getByTestId("card-type")).toBeVisible();
  // A LOCK press flashes, at a third of what it flashes without the setting.
  await page.getByTestId("commit-focus").click();
  await expect.poll(() => page.evaluate(() => window.__fxSeen.flash)).toBeGreaterThan(0);
  const afterPress = await page.evaluate(() => ({ ...window.__fxSeen }));
  expect(afterPress.flash, `a LOCK press flashes at a third of ${LOCK_FLASH}`).toBeLessThanOrEqual(LOCK_FLASH / 3 + 0.005);
  await expect(page.locator(".gx-grade")).toHaveCount(0);

  await pushUntilBust(page);
  await expect(page.getByTestId("gauntlet-stage")).toHaveClass(/is-bust/);
  await expect(page.locator(".gx-slam-bust")).toBeVisible();
  // The bust is the hardest hit the table has (an impact of 1). A few frames
  // on, so the frames that would have carried it have been drawn.
  const framesAtBust = await page.evaluate(() => window.__fxSeen.frames);
  await expect.poll(() => page.evaluate(() => window.__fxSeen.frames)).toBeGreaterThan(framesAtBust + 10);
  const seen = await page.evaluate(() => ({ ...window.__fxSeen }));
  expect(seen.shake, "the table never moved, through the bust").toBe(0);
  expect(seen.flash, "no flash passed a third of full").toBeLessThanOrEqual(1 / 3 + 0.005);
  // The stage is still: the bust's own animations are off too.
  expect((await animatingOnStage(page)).filter((entry) => !entry.exempt), "nothing animates on a calm bust").toEqual([]);
  expect(await page.locator(".gx-table").evaluate((table) => getComputedStyle(table).transform), "the table is not moved").toBe("none");
});

test("calm effects keep the equip toast, fading", async ({ page }) => {
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: ACCESSIBILITY_SETTINGS_KEY, value: JSON.stringify({ calmEffects: true }) });
  await closeCaseOneIntoDraft(page);
  await expect(page.locator("html")).toHaveAttribute("data-calm-effects", "");
  await page.keyboard.press("1");
  const toast = page.getByTestId("relic-equipped");
  await expect(toast).toBeVisible();
  const style = await toast.evaluate((element) => ({ animation: getComputedStyle(element).animationName, seconds: Number.parseFloat(getComputedStyle(element).animationDuration) }));
  // The other fade: it leaves by fading and for long enough to be read, where
  // the stage's blanket rule would have removed its exit altogether.
  expect(style.animation).toBe("gx-relic-fade");
  expect(style.seconds).toBeGreaterThanOrEqual(1);
});

/**
 * The short reveal. A season is some 300 decisions, and each one ended on the
 * whole sheet: the ledger, the pot's sum, the words of the choice. Once a case
 * has no rule left to introduce (`isTableTaught`: 사건 01 on, and a NEW GAME+
 * run from its first table) the sheet is the verdict, what was received and
 * paid, the next rules and the card's own line, and 자세히 opens the rest.
 */
async function cashFirstCard(page) {
  await dismissProtocolBreach(page);
  await clickElement(page.locator(".choices .choice:not([aria-disabled='true'])").first(), "stake a card");
  await page.getByTestId("commit-push").click();
  await cashStakedCard(page);
  await expect(page.getByTestId("decision-next")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
}

test("past the prologues the reveal is short; 자세히 opens the whole sheet from the keyboard and stays open for the visit", async ({ page }) => {
  await openTable(page, "case01", "start");
  await cashFirstCard(page);
  const sheet = page.locator(".decision-reveal");
  const details = page.getByTestId("reveal-details");
  const next = page.getByTestId("decision-next");
  const ledger = page.getByTestId("consequence-ledger");

  // Short: the verdict, the two columns and the way on; no ledger, no sum, no quote.
  await expect(sheet.locator("h2")).toHaveText(/^×/);
  await expect(details).toHaveText("자세히");
  await expect(details).toHaveAttribute("aria-expanded", "false");
  await expect(sheet.locator(".decision-reveal-stakes")).toBeVisible();
  await expect(ledger).toHaveCount(0);
  await expect(sheet.locator(".gx-reveal-pot, .decision-reveal-choice")).toHaveCount(0);
  // The story line is straight under the verdict, above the bill (D-1).
  const storyBox = await sheet.getByTestId("reveal-story").boundingBox();
  const stakesBox = await sheet.locator(".decision-reveal-stakes").boundingBox();
  expect(storyBox.y, "the story line is above the bill").toBeLessThan(stakesBox.y);
  await expect(sheet.getByTestId("reveal-story")).not.toBeEmpty();

  // Focus opens on the way on, as it always did; Tab stays inside, between the two buttons.
  await expect(next).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(details).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(next).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(details).toBeFocused();

  // Enter on the button opens the whole sheet; focus stays on it, and it stays on screen.
  await page.keyboard.press("Enter");
  await expect(details).toHaveAttribute("aria-expanded", "true");
  await expect(details).toBeFocused();
  await expect(details).toBeInViewport();
  await expect(ledger).toContainText("판정 원인");
  await expect(sheet.locator(".gx-reveal-gain")).toBeVisible();
  await expect(sheet.locator(".decision-reveal-choice")).toBeVisible();
  await expect(page.locator(".decision-reveal-backdrop"), "the key opened the sheet and did not close the reveal").toBeVisible();

  // Enter on the way on closes the reveal, as today.
  await page.keyboard.press("Tab");
  await expect(next).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator(".decision-reveal-backdrop")).toHaveCount(0, { timeout: TRANSITION_TIMEOUT_MS });

  // The next decision of the visit opens whole, and the button closes it again.
  await cashFirstCard(page);
  await expect(details).toHaveAttribute("aria-expanded", "true");
  await expect(ledger).toBeVisible();
  await clickElement(details, "close 자세히");
  await expect(details).toHaveAttribute("aria-expanded", "false");
  await expect(ledger).toHaveCount(0);

  // Nothing of it is saved: the save has neither the reveal nor the choice.
  const saved = await readJsonStorage(page, TEST_STORAGE_KEYS.save);
  expect(saved.decisionReveal).toBeUndefined();
  expect(JSON.stringify(saved)).not.toContain("detailsOpen");
});

test("a bust on the short sheet still says one sentence of the story, under the verdict", async ({ page }) => {
  // The card's own line is not what came of a bust (useChoiceCommit.js), and
  // the short sheet said nothing of the story at all until 2026-10-22 (D-1).
  await openTable(page, "case01", "start");
  await dismissProtocolBreach(page);
  await clickElement(page.locator(".choices .choice:not([aria-disabled='true'])").first(), "stake a card");
  await bustStakedCard(page);
  await expect(page.getByTestId("reveal-details")).toHaveAttribute("aria-expanded", "false");
  const story = page.locator(".decision-reveal").getByTestId("reveal-story");
  await expect(story).toBeVisible();
  await expect(story).not.toBeEmpty();
});

test("a prologue keeps the whole sheet and has no 자세히: it is still teaching", async ({ page }) => {
  await openTable(page, "prologue01", "p1_start");
  await cashFirstCard(page);
  await expect(page.getByTestId("reveal-details")).toHaveCount(0);
  await expect(page.getByTestId("consequence-ledger")).toContainText("판정 원인");
  await expect(page.locator(".decision-reveal .gx-reveal-pot")).toBeVisible();
  await expect(page.locator(".decision-reveal .decision-reveal-choice")).toBeVisible();
  await expect(page.getByTestId("decision-next")).toBeFocused();
});

// The whole sheet was taller than a 360x740 phone: its last line needed 86px
// of scroll. The short one is what the player meets 300 times, and it fits.
test("the short reveal fits a small phone without scrolling, and the whole sheet is the taller one", { tag: "@layout" }, async ({ page }) => {
  await page.setViewportSize(LAYOUT_VIEWPORTS["small phone"]);
  await openTable(page, "case01", "start");
  await cashFirstCard(page);
  const sheet = page.locator(".decision-reveal");
  await waitForEntrance(page.locator(".decision-reveal-backdrop"));
  const measure = () => sheet.evaluate((element) => ({ content: element.scrollHeight, box: element.clientHeight }));
  const short = await measure();
  expect(short.content - short.box, `the short sheet scrolls ${short.content - short.box}px at 360x740`).toBeLessThanOrEqual(1);
  await expect(page.getByTestId("decision-next")).toBeInViewport({ ratio: 1 });

  await clickElement(page.getByTestId("reveal-details"), "open 자세히");
  await expect(page.getByTestId("consequence-ledger")).toBeVisible();
  const whole = await measure();
  expect(whole.content, "the whole sheet is the taller one").toBeGreaterThan(short.content + 100);
  // The foot is stuck on a phone: the way on is still on screen over the longer sheet.
  await expect(page.getByTestId("decision-next")).toBeInViewport({ ratio: 1 });
  await expect(page.getByTestId("reveal-details")).toBeInViewport();
});

/**
 * The office's noise at the table's edge (개선 포인트 A5, EdgeNotice.jsx): a
 * third press brings a message from upstairs, at the edge, silent to a
 * screen reader, over no number and under no pointer; the comfort panel's
 * switch keeps it away.
 */
async function pushTimes(page, times) {
  const stage = page.getByTestId("gauntlet-stage");
  for (let press = 0; press < times; press += 1) {
    const gauge = await stage.getAttribute("data-gauge");
    await page.getByTestId("commit-push").click();
    await expect(stage).not.toHaveAttribute("data-gauge", gauge);
  }
}

test("a third push brings an edge notice that covers no number, and the switch turns it off", async ({ page }) => {
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: ACCESSIBILITY_SETTINGS_KEY, value: JSON.stringify({ tableTime: 2 }) });
  await openTable(page, "case01", "c1_aftershock");
  await page.locator(".choices .choice").first().click();
  await pushTimes(page, 2);
  const notice = page.getByTestId("edge-notice");
  await expect(notice).toHaveCount(0);
  await pushTimes(page, 1);
  await expect(notice).toBeVisible();
  await expect(notice).toContainText("메신저 · 한서윤");
  // A speech bubble with the sender's painted face (2026-11-30), read out politely and never focused.
  await expect(notice.locator("img.message-face")).toHaveAttribute("src", "/portrait-han-seoyun.webp");
  await expect(page.locator(".gx-edge-live")).toHaveAttribute("aria-live", "polite");
  expect(await notice.evaluate((element) => element.contains(document.activeElement))).toBe(false);
  expect(await notice.evaluate((element) => getComputedStyle(element).pointerEvents)).toBe("none");
  expect(await notice.innerText(), "a notice carries no number").not.toMatch(/\d/);
  // Measured where the notice comes to rest: it slides in over 240ms and is
  // placed over the action bar when the bar settles, and a box read mid-slide
  // lay over the PUSH button (gx-push) on a phone once (2026-10-23). Its own
  // four seconds are far longer than the wait.
  await notice.evaluate(async (element) => {
    await Promise.all(element.getAnimations().map((animation) => animation.finished.catch(() => {})));
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  const overlaps = await notice.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const numbers = "[data-testid='gauntlet-pot'], .gx-hud, .gx-gauge, .choices .choice, [data-testid='commit-confirm'], [data-testid='commit-push'], .status-bar > span, .top-actions button, .game-header h1";
    return [...document.querySelectorAll(numbers)]
      .filter((other) => {
        const b = other.getBoundingClientRect();
        return b.width > 0 && box.left < b.right && box.right > b.left && box.top < b.bottom && box.bottom > b.top;
      })
      .map((other) => other.className || other.dataset.testid);
  });
  expect(overlaps, "the notice covers none of the table's numbers").toEqual([]);
  await expect(page.getByTestId("table-voice")).not.toContainText("메신저");

  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: ACCESSIBILITY_SETTINGS_KEY, value: JSON.stringify({ tableTime: 2, edgeNotices: false }) });
  await openTable(page, "case01", "c1_aftershock");
  await page.locator(".choices .choice").first().click();
  await pushTimes(page, 3);
  await page.waitForTimeout(400);
  await expect(notice).toHaveCount(0);
});

/**
 * 받은 메시지 (PC 브라우저 테스트 4, 2026-11-30): a notice the bubble showed is
 * kept, the header's envelope counts it unread, and the list it opens is a
 * modal page -- focus in, Tab kept inside, Escape closes, focus back on the
 * envelope -- that holds the table's clock while it is open.
 */
test("a received message waits in the header's list, which opens as a dialog and gives focus back", async ({ page }) => {
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: ACCESSIBILITY_SETTINGS_KEY, value: JSON.stringify({ tableTime: 2 }) });
  await openTable(page, "case01", "c1_aftershock");
  const envelope = page.getByTestId("message-inbox-open");
  await expect(envelope).toBeVisible();
  await expect(page.getByTestId("message-inbox-badge")).toHaveCount(0);
  await page.locator(".choices .choice").first().click();
  await pushTimes(page, 3);
  await expect(page.getByTestId("edge-notice")).toBeVisible();
  await expect(page.getByTestId("message-inbox-badge")).toHaveText("1");
  await expect(envelope).toHaveAttribute("aria-label", /1/);

  // Clicked: Enter on a button the keyboard did not walk to is the table's 확정 (useTableKeys).
  await envelope.click();
  const dialog = page.getByTestId("message-inbox");
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute("role", "dialog");
  await expect(page.getByTestId("message-inbox-close")).toBeFocused();
  const items = dialog.getByTestId("message-inbox-item");
  await expect(items).toHaveCount(1);
  await expect(items.first()).toHaveAttribute("data-kind", "messenger");
  await expect(items.first()).toContainText("한서윤");
  await expect(items.first().locator("img.message-face")).toHaveAttribute("src", "/portrait-han-seoyun.webp");
  await expect(page.getByTestId("message-inbox-badge")).toHaveCount(0);
  // The table's clock stands still behind it.
  const clock = page.getByTestId("gauntlet-stage");
  const before = await clock.getAttribute("data-gauge");
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("message-inbox-close")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(envelope).toBeFocused();
  expect(await clock.getAttribute("data-gauge")).toBe(before);

  // Kept on the device beside the save, read, with the sender's Korean name as its portrait's key.
  const stored = JSON.parse(await page.evaluate((key) => localStorage.getItem(key), MESSAGE_INBOX_KEY)).list;
  expect(stored.map(({ caseId, kind, speaker, read }) => ({ caseId, kind, speaker, read }))).toEqual([{ caseId: "case01", kind: "messenger", speaker: "한서윤", read: true }]);
});

/**
 * 위기 가장자리 알림 (A5, gauntlet/edgeAlert.js): with the comfort switch on,
 * the screen's edge is framed exactly while the 현재 위험 line stands in reach
 * of the band or in it, on the overlay a pointer passes through. The line and
 * the frame are read in one task, as React draws them in one commit. 사건 01
 * is a quiet table, so the frame stands still there.
 */
test("the crisis edge frames the screen while the danger line is in reach of the band", async ({ page }) => {
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: ACCESSIBILITY_SETTINGS_KEY, value: JSON.stringify({ tableTime: 2, edgeNotices: false, crisisEdge: true }) });
  await openTable(page, "case01", "c1_aftershock");
  await page.locator(".choices .choice").first().click();
  const stage = page.getByTestId("gauntlet-stage");
  const read = () =>
    page.evaluate(() => {
      const edge = document.querySelector("[data-testid='crisis-edge']");
      return {
        status: document.querySelector("[data-testid='gauntlet-stage']")?.dataset.status,
        line: document.querySelector(".gx-situation-risk b")?.textContent ?? "",
        level: edge?.dataset.level ?? "",
        pointer: edge ? getComputedStyle(edge).pointerEvents : "",
        animation: edge ? getComputedStyle(edge).animationName : "",
      };
    });
  let seen = null;
  for (let press = 0; press < 20 && !seen; press += 1) {
    const now = await read();
    if (now.status !== "live") break;
    if (/사정권|구간 안/.test(now.line)) seen = now;
    else {
      expect(now.level, `no frame at "${now.line}"`).toBe("");
      const gauge = await stage.getAttribute("data-gauge");
      await page.getByTestId("commit-push").click({ timeout: 2_000 }).catch(() => {});
      await expect(stage).not.toHaveAttribute("data-gauge", gauge);
    }
  }
  expect(seen, "the line came within reach of the band before the table closed").not.toBeNull();
  expect(seen.level).toBe(seen.line.includes("사정권") ? "inReach" : "inBand");
  expect(seen.pointer).toBe("none");
  expect(seen.animation, "a quiet table holds the frame still").toBe("none");
});
