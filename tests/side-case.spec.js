import { expect, test } from "./helpers/network.js";
import { cashStakedCard, clickElement, collectRuntimeErrors, completeCurrentCase, dismissProtocolBreach, resumeSavedRun, startDebugNode, TRANSITION_TIMEOUT_MS } from "./helpers/gameFlow.js";
import { savedRunAt } from "./helpers/seededSave.js";
import { readStorage, TEST_STORAGE_KEYS } from "./helpers/storage.js";
import { NEW_GAME_PLUS_KEY, SIDE_CASES_KEY } from "../src/appConfig.js";

/**
 * The stories between the season's cases (E-11 side cases, 「번외 사건」 until
 * 2026-12-01; plan Q1-Q4 all (1)): the report of the case one follows leads
 * into it with the next case's own button, its ending leads on to the next
 * case, the start screen has no 번외 slot any more, and the season's keys are
 * never touched in between.
 *
 * The placeholder, side00, opens from the address in a debug build (the dev
 * server these specs run against is one): `?side-fixture=1`; each release
 * story the same way with `?side=sideNN` (IntroScreen.jsx), played below to
 * its ending.
 */

const SEASON_SAVE = savedRunAt("case12", "c12_start", {
  caseResults: {},
  log: [{ nodeId: "c12_start", caseId: "case12", choiceId: "c12_start_seed" }],
});
const RANKING_ROWS = [{ local: true, run_id: "e2e-seeded-run", case_id: "case11", case_title: "사건 11", summary: { score: 300 } }];

/** A season paused at 사건 12 on a device that has (or has not) closed a finale. */
async function seedDevice(page, { finaleClosed }) {
  await page.addInitScript(
    ({ saveKey, save, rankingKey, rows, newGamePlusKey, finale }) => {
      if (sessionStorage.getItem("e2e-side-seeded")) return;
      sessionStorage.setItem("e2e-side-seeded", "1");
      localStorage.clear();
      localStorage.setItem(saveKey, JSON.stringify(save));
      localStorage.setItem(rankingKey, JSON.stringify(rows));
      if (finale) localStorage.setItem(newGamePlusKey, "true");
    },
    {
      saveKey: TEST_STORAGE_KEYS.save,
      save: SEASON_SAVE,
      rankingKey: TEST_STORAGE_KEYS.localRanking,
      rows: RANKING_ROWS,
      newGamePlusKey: NEW_GAME_PLUS_KEY,
      finale: finaleClosed,
    },
  );
}

async function readSeasonKeys(page) {
  return {
    save: await readStorage(page, TEST_STORAGE_KEYS.save),
    ranking: await readStorage(page, TEST_STORAGE_KEYS.localRanking),
    windows: await readStorage(page, TEST_STORAGE_KEYS.settledWindows),
    newGamePlus: await readStorage(page, NEW_GAME_PLUS_KEY),
  };
}

/** The first card each scene deals, cashed, scene after scene, to the ending; the scene ids seen. */
async function playToEnding(page, prefix, most) {
  const screen = page.getByTestId("side-case-screen");
  await expect(screen).toHaveAttribute("data-side-node", `${prefix}_start`, { timeout: TRANSITION_TIMEOUT_MS });
  const seen = [];
  while (!(await page.getByTestId("side-case-ending").isVisible())) {
    const nodeId = await screen.getAttribute("data-side-node");
    expect(nodeId.startsWith(`${prefix}_`)).toBe(true);
    seen.push(nodeId);
    expect(seen.length).toBeLessThanOrEqual(most);
    await dismissProtocolBreach(page);
    await page.locator(".choices .choice:not([aria-disabled='true'])").first().click();
    await cashStakedCard(page);
    await expect
      .poll(async () => ((await page.getByTestId("side-case-ending").isVisible()) ? "ending" : await screen.getAttribute("data-side-node")), { timeout: TRANSITION_TIMEOUT_MS })
      .not.toBe(nodeId);
  }
  return seen;
}

test("the placeholder opens from the address, plays to an ending, and finds the season as it left it; the start screen has no 번외 slot @once", async ({ page }) => {
  test.setTimeout(150_000);
  const errors = [];
  collectRuntimeErrors(page, errors);
  await seedDevice(page, { finaleClosed: true });
  await page.goto("/?side-fixture=1");
  const screen = page.getByTestId("side-case-screen");
  await expect(screen).toHaveAttribute("data-side-node", "s0_start", { timeout: TRANSITION_TIMEOUT_MS });
  const before = await readSeasonKeys(page);
  await expect(page.locator(".status-bar")).not.toContainText("랭킹 밖");

  for (const nodeId of ["s0_start", "s0_desk", "s0_aftershock"]) {
    await expect(screen).toHaveAttribute("data-side-node", nodeId, { timeout: TRANSITION_TIMEOUT_MS });
    await dismissProtocolBreach(page);
    await page.locator(".choices .choice:not([aria-disabled='true'])").first().click();
    await cashStakedCard(page);
    // A step is written before the next scene is drawn.
    if (nodeId !== "s0_aftershock") {
      await expect.poll(async () => JSON.parse((await readStorage(page, SIDE_CASES_KEY)) ?? "{}").side00?.inProgress?.nodeId ?? null).not.toBe(nodeId);
    }
  }

  await expect(page.getByTestId("side-case-ending")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  // The placeholder follows no case: no door on to a next one.
  await expect(page.getByTestId("side-case-continue")).toHaveCount(0);
  const record = JSON.parse(await readStorage(page, SIDE_CASES_KEY));
  expect(record.side00.closedAt).toBeTruthy();
  expect(record.side00.outcomeChoiceId).toMatch(/^s0_after_/);
  expect(record.side00.inProgress).toBeNull();
  // Not a key of the season moved: save, ranking, window log, NEW GAME+.
  expect(await readSeasonKeys(page)).toEqual(before);

  await clickElement(page.getByTestId("side-case-close"), "back to the start screen");
  await expect(page.getByTestId("resume-save")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  await expect(page.getByTestId("side-case-slot")).toHaveCount(0);
  // 이어하기 opens the season where it was paused.
  await resumeSavedRun(page);
  expect(JSON.parse(await readStorage(page, TEST_STORAGE_KEYS.save)).currentCase).toBe("case12");
  expect(errors).toEqual([]);
});

// 12-01: closing 사건 14 leads into 사건 14-1 by the next case's own button, a
// story left mid-way is picked up from the same report, and its ending leads
// on to 사건 15.
test("closing 사건 14 leads into 사건 14-1, which picks up where it was left and leads on to 사건 15 @once", async ({ page }) => {
  test.setTimeout(240_000);
  const errors = [];
  collectRuntimeErrors(page, errors);
  await startDebugNode(page, "case14", "c14_aftershock");
  await completeCurrentCase(page);
  const link = page.getByTestId("story-link");
  await expect(link).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  await expect(link).toContainText("사건 14-1");
  await expect(link).toContainText("보통의 밤");
  await expect(link).toContainText("강태민");
  // One door on: the story's, in the next case's place.
  await expect(page.getByTestId("next-case-button")).toHaveCount(1);
  await expect(page.locator("[data-testid='side-opened']")).toHaveCount(0);
  const overflow = await page.evaluate(() => ({ clientWidth: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth }));
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);

  // 12-03: the story's KD은행 계좌 is the season's, as 사건 14 left it (a Galaxy A32 showed $0).
  const seasonRun = () => readStorage(page, TEST_STORAGE_KEYS.save).then((raw) => JSON.parse(raw ?? "{}").dynamics ?? {});
  const vaultBefore = (await seasonRun()).vault;
  expect(vaultBefore).toBeGreaterThan(0);
  await clickElement(page.getByTestId("next-case-button"), "into 사건 14-1");
  const screen = page.getByTestId("side-case-screen");
  await expect(screen).toHaveAttribute("data-side-node", "s3_start", { timeout: TRANSITION_TIMEOUT_MS });
  // Left mid-way by the header button, once the briefing has opened the table.
  await dismissProtocolBreach(page);
  await expect(page.getByTestId("gauntlet-purse-total")).toHaveText(`$${vaultBefore.toLocaleString("en-US")}`);
  await clickElement(page.getByTestId("side-case-leave"), "back to the start screen");
  await expect(page.getByTestId("side-case-slot")).toHaveCount(0);
  // Left mid-way: nothing moved in the season.
  expect((await seasonRun()).vault).toBe(vaultBefore);
  // 이어하기 finds the report again (not the table: no .game-shell), whose door still leads into the story.
  await clickElement(page.getByTestId("resume-save"), "resume saved run");
  await expect(page.getByTestId("story-link")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  await clickElement(page.getByTestId("next-case-button"), "back into 사건 14-1");

  await playToEnding(page, "s3", 10);
  await expect(page.getByTestId("side-case-link-after")).toContainText("귤");
  // 10-a (A11): the ending is drawn, its last scene's room (ScenePlate), not a silhouette.
  await expect(page.getByTestId("side-case-ending-plate").locator("svg.gx-plate-result")).toHaveCount(1);
  const record = JSON.parse(await readStorage(page, SIDE_CASES_KEY));
  expect(record.side03.closedAt).toBeTruthy();
  // The close moved what the story won or lost into the season's vault, once, and the ending says how much.
  const carried = await seasonRun();
  expect(carried.side).toMatchObject({ caseId: "side03", after: "case14" });
  expect(carried.vault).toBe(vaultBefore + carried.side.amount);
  await expect(page.getByTestId("side-case-banked")).toContainText("KD은행 계좌");
  const continueButton = page.getByTestId("side-case-continue");
  await expect(continueButton).toContainText("사건 15");
  await clickElement(continueButton, "on to 사건 15");
  await expect.poll(async () => JSON.parse((await readStorage(page, TEST_STORAGE_KEYS.save)) ?? "{}").currentCase, { timeout: TRANSITION_TIMEOUT_MS }).toBe("case15");
  // 사건 15's opening snapshot carries it for the server's chain recheck, and the run no longer does.
  await expect.poll(async () => (await seasonRun()).open?.side ?? null, { timeout: TRANSITION_TIMEOUT_MS }).toEqual(carried.side);
  expect((await seasonRun()).side).toBeUndefined();
  // 10-a: 사건 15 opens on its draft (the briefing waits behind it, GauntletStage
  // briefingOpen), whose tool names the story's person; past it, the first
  // briefing says in one line how 사건 14-1 ended.
  const skip = page.getByTestId("relic-skip");
  await expect(page.locator("[data-testid='relic-skip'], [data-testid='briefing-side-echo']").first()).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  if (await skip.isVisible()) {
    await expect(page.getByText("강태민이 건넨 것")).toBeVisible();
    await clickElement(skip, "past 사건 15's draft");
  }
  await expect(page.getByTestId("briefing-side-echo")).toContainText("사건 14-1에서:", { timeout: TRANSITION_TIMEOUT_MS });
  expect(errors).toEqual([]);
});

// The release's stories: the first card each scene deals, scene after scene, to
// the close -- 17-1 in seven to ten decisions, 18-1 in eight to eleven, 14-1 in
// seven to ten, 16-1 in nine or ten, 21-1 and 27-1 in eight or nine, 31-1, 34-1
// and 40-1 in seven to ten, 05-1 and 42-1 in at most nine.
const RELEASE_CASES = [
  { id: "side01", prefix: "s1", next: "사건 18", most: 10 },
  { id: "side02", prefix: "s2", next: "사건 19", most: 11 },
  { id: "side03", prefix: "s3", next: "사건 15", most: 10 },
  { id: "side04", prefix: "s4", next: "사건 17", most: 10 },
  { id: "side05", prefix: "s5", next: "사건 22", most: 9 },
  { id: "side06", prefix: "s6", next: "사건 28", most: 9 },
  { id: "side07", prefix: "s7", next: "사건 32", most: 10 },
  { id: "side08", prefix: "s8", next: "사건 35", most: 10 },
  { id: "side09", prefix: "s9", next: "사건 41", most: 10 },
  { id: "side10", prefix: "s10", next: "사건 06", most: 9 },
  { id: "side11", prefix: "s11", next: "사건 43", most: 9 },
];

for (const { id, prefix, next, most } of RELEASE_CASES) {
  test(`${id} plays to an ending, sews on to ${next} and leaves the season's keys as they were @once`, async ({ page }) => {
    // Each decision is a table played to its cash-out: side02's eleven take longer than the default 60 seconds.
    test.setTimeout(150_000);
    const errors = [];
    collectRuntimeErrors(page, errors);
    await seedDevice(page, { finaleClosed: true });
    await page.goto(`/?side=${id}`);
    await expect(page.getByTestId("side-case-screen")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
    const before = await readSeasonKeys(page);
    const seen = await playToEnding(page, prefix, most);
    expect(seen[0]).toBe(`${prefix}_start`);
    expect(seen.at(-1)).toBe(`${prefix}_aftershock`);
    await expect(page.getByTestId("side-case-link-after")).not.toBeEmpty();
    await expect(page.getByTestId("side-case-continue")).toContainText(next);
    const record = JSON.parse(await readStorage(page, SIDE_CASES_KEY));
    expect(record[id].outcomeChoiceId.startsWith(`${prefix}_after_`)).toBe(true);
    expect(record[id].inProgress).toBeNull();
    expect(await readSeasonKeys(page)).toEqual(before);

    await clickElement(page.getByTestId("side-case-close"), "back to the start screen");
    await expect(page.getByTestId("side-case-slot")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}
