import { BACKEND_ORIGIN, expect, test } from "./helpers/network.js";

// 17-a: the week this spec plays (WEEKLY_RULES[0], 2026-W46) is before the wall rules' second edition, so its seasons keep the first wall.
import { NEAR_WALL_SHIFT_FIRST as NEAR_WALL_SHIFT, weekStartMs, WEEKLY_RULES } from "../src/gauntlet/weeklyRules.js";
import { LAST_VISIT_KEY, NEW_GAME_PLUS_KEY } from "../src/appConfig.js";
import { WEEK_RULE_OFF_STORAGE_KEY, WEEK_RULE_ON_STORAGE_KEY } from "../src/state/weeklyRuleChoice.js";
import { clickElement, dismissProtocolBreach, TRANSITION_TIMEOUT_MS } from "./helpers/gameFlow.js";
import { readJsonStorage, TEST_STORAGE_KEYS } from "./helpers/storage.js";
import AxeBuilder from "@axe-core/playwright";
import { savedRunAt, seedSave } from "./helpers/seededSave.js";
import { CASE_START_NODES } from "../src/gameData.js";
import { RULES_MARK } from "../src/gauntlet/gauntletEngine.js";
import { SIGN_ENDING_WEIGHT, SIGN_HALF_COUNT, SIGN_HALF_WEIGHT, SIGN_NAME_ENDING, SIGN_TERMS_ENDING } from "../src/gauntlet/nextTableRules.js";
import edgeCopy from "../src/copy/edge.js";
import enScreens from "../src/locales/en/screens/index.js";
import jaScreens from "../src/locales/ja/screens/index.js";

/**
 * 이번 주의 규칙 in an event week. Every other test plays on a weekly clock
 * held on a week without a rule (src/state/weeklyClock.js), so this is the one
 * place the start screen's line, the briefing's panel, the near wall at the
 * table and the ranking's two boards are seen. The clock is moved the way the
 * pinned build allows: `__weeklyRuleClock`, set before the page's scripts run.
 * Only the week's rule reads it; the table's own clock is the page's.
 */

const EVENT = WEEKLY_RULES[0];
const DAY = 24 * 60 * 60 * 1000;
/** Tuesday noon of the event week, and of the week before it (the notice). */
const IN_EVENT_WEEK = weekStartMs(EVENT.week) + DAY + 3 * 60 * 60 * 1000;
const WEEK_BEFORE = IN_EVENT_WEEK - 7 * DAY;

async function setWeeklyClock(page, ms) {
  await page.addInitScript((at) => {
    globalThis.__weeklyRuleClock = at;
  }, ms);
}

/**
 * A device that has finished a season (NEW GAME+ open): the week's rule is on
 * by default there. A fresh device's first season starts without it (E-8).
 */
async function markReturning(page) {
  await page.addInitScript((key) => {
    localStorage.setItem(key, "true");
  }, NEW_GAME_PLUS_KEY);
}

/** From the intro to the first case's briefing page, and what it says about the week. */
async function openFirstBriefing(page) {
  await clickElement(page.getByTestId("start-first-case"), "start first case");
  await expect(page.locator(".game-shell")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  await expect(page.getByTestId("open-table")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
}

/**
 * 저장 후 나가기: the season is written with its table (`dynamics`) and the
 * intro comes back. Opening "/" over a save would walk straight back into it.
 */
async function saveAndLeave(page) {
  await page.getByRole("button", { name: "저장 후 나가기" }).click();
  await expect(page.getByTestId("start-first-case").or(page.getByTestId("resume-save")).first()).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  return (await readJsonStorage(page, TEST_STORAGE_KEYS.save))?.dynamics ?? null;
}

/** The wall band the first table prints under 현재 위험 ("벽 56–92 · 심박 …"). */
async function readFirstBand(page) {
  await dismissProtocolBreach(page);
  const risk = page.locator(".gx-situation-risk small");
  await expect(risk).toContainText("벽 ");
  const [, low, high] = /벽 (\d+)–(\d+)/.exec(await risk.innerText()) ?? [];
  return [Number(low), Number(high)];
}

test("weekly rule: the start line, the briefing panel and the near wall, against an ordinary week", async ({ page }) => {
  test.setTimeout(120_000);
  // An ordinary week first: no line, no panel, and the board's own wall.
  await page.goto("/");
  await expect(page.getByTestId("start-first-case")).toBeVisible();
  await expect(page.getByTestId("weekly-rule-line")).toHaveCount(0);
  await openFirstBriefing(page);
  await expect(page.getByTestId("week-rule-panel")).toHaveCount(0);
  const ordinary = await readFirstBand(page);
  const plain = await saveAndLeave(page);
  expect(plain, "the season was saved with its table").not.toBeNull();
  expect(plain.weekRule).toBeNull();

  // The event week, on a device that finished a season: the save is gone, so "/" is the intro.
  await setWeeklyClock(page, IN_EVENT_WEEK);
  await markReturning(page);
  await page.evaluate(() => localStorage.clear());
  await page.goto("/");
  const line = page.getByTestId("weekly-rule-line");
  await expect(line).toBeVisible();
  await expect(line).toContainText("이번 주의 규칙");
  await expect(line).toContainText("NEAR WALL");
  const off = page.getByTestId("weekly-rule-off");
  await expect(off).not.toBeChecked();
  await expect(page.getByLabel("이번 주의 규칙 없이 시작(평소 순위로)")).toBeVisible();
  await openFirstBriefing(page);
  const panel = page.getByTestId("week-rule-panel");
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("이번 주의 규칙 · 이 시즌이 끝날 때까지");
  await expect(panel).toContainText("NEAR WALL");
  const near = await readFirstBand(page);
  expect(near, `the wall stands ${NEAR_WALL_SHIFT} nearer under the week's rule`).toEqual([ordinary[0] - NEAR_WALL_SHIFT, ordinary[1] - NEAR_WALL_SHIFT]);
  expect((await saveAndLeave(page))?.weekRule, "the season is stamped with the week's rule").toBe(EVENT.id);
});

test("weekly rule turned down on the start screen: an ordinary season in an event week", async ({ page }) => {
  test.setTimeout(90_000);
  await setWeeklyClock(page, IN_EVENT_WEEK);
  await markReturning(page);
  await page.goto("/");
  const off = page.getByTestId("weekly-rule-off");
  await off.check();
  await expect(off).toBeChecked();
  expect(await page.evaluate((key) => localStorage.getItem(key), WEEK_RULE_OFF_STORAGE_KEY)).toBe("1");
  await openFirstBriefing(page);
  await expect(page.getByTestId("week-rule-panel")).toHaveCount(0);
  await dismissProtocolBreach(page);
  expect((await saveAndLeave(page))?.weekRule).toBeNull();

  // The box is a preference of the device: the intro drawn again still has it ticked.
  await expect(page.getByTestId("weekly-rule-off")).toBeChecked();
});

test("weekly rule on a first season (E-8): off by default in the near-wall week, taken up by the box", async ({ page }) => {
  test.setTimeout(120_000);
  // A fresh device in W46: the line says whom the week is for, the box is the other one, and the season is ordinary.
  await setWeeklyClock(page, IN_EVENT_WEEK);
  await page.goto("/");
  const line = page.getByTestId("weekly-rule-line");
  await expect(line).toContainText("돌아온 분석관을 위한 이번 주의 규칙");
  await expect(line).toContainText("NEAR WALL");
  await expect(page.getByTestId("weekly-rule-off")).toHaveCount(0);
  const on = page.getByTestId("weekly-rule-on");
  await expect(on).not.toBeChecked();
  await expect(page.getByLabel("이번 주의 규칙으로 시작(이번 주 순위로)")).toBeVisible();
  await openFirstBriefing(page);
  await expect(page.getByTestId("week-rule-panel")).toHaveCount(0);
  await dismissProtocolBreach(page);
  expect((await saveAndLeave(page))?.weekRule, "a first season starts without the week's rule").toBeNull();

  // The same week on a fresh device again, with the box ticked: the season takes the rule.
  await page.evaluate(() => localStorage.clear());
  await page.goto("/");
  await page.getByTestId("weekly-rule-on").check();
  expect(await page.evaluate((key) => localStorage.getItem(key), WEEK_RULE_ON_STORAGE_KEY)).toBe("1");
  await openFirstBriefing(page);
  await expect(page.getByTestId("week-rule-panel")).toContainText("NEAR WALL");
  await dismissProtocolBreach(page);
  expect((await saveAndLeave(page))?.weekRule, "taken up, the season is stamped").toBe(EVENT.id);
  await expect(page.getByTestId("weekly-rule-on")).toBeChecked();
});

test("weekly rule notice: the week before says what is coming, and deals nothing yet", async ({ page }) => {
  test.setTimeout(90_000);
  await setWeeklyClock(page, WEEK_BEFORE);
  await page.goto("/");
  const line = page.getByTestId("weekly-rule-line");
  await expect(line).toContainText("다음 주의 규칙");
  await expect(line).toContainText("월요일 0시부터");
  await expect(page.getByTestId("weekly-rule-off")).toHaveCount(0);
  await openFirstBriefing(page);
  await expect(page.getByTestId("week-rule-panel")).toHaveCount(0);
  await dismissProtocolBreach(page);
  expect((await saveAndLeave(page))?.weekRule).toBeNull();
});

test("weekly rule moved (10-22): W44 is an ordinary week, and W46 tells of W47 on its own line", async ({ page }) => {
  test.setTimeout(60_000);
  // Wednesday of W44 (2026-10-28): no rule, and no notice either (W45 has none).
  await setWeeklyClock(page, weekStartMs("2026-W44") + 2 * DAY + 3 * 60 * 60 * 1000);
  await page.goto("/");
  await expect(page.getByTestId("start-first-case")).toBeVisible();
  await expect(page.getByTestId("weekly-rule-line")).toHaveCount(0);
  await expect(page.getByTestId("weekly-rule-off")).toHaveCount(0);

  // The event week, W46: its own rule, and the test week after it.
  await page.evaluate(() => localStorage.clear());
  await setWeeklyClock(page, IN_EVENT_WEEK);
  await page.goto("/");
  const line = page.getByTestId("weekly-rule-line");
  await expect(line).toContainText("NEAR WALL");
  await expect(line).toContainText("다음 주는 시험 주: 감사·연쇄는 이제 상시 규칙이고");
});

test("weekly rule ranking: two boards in an event week, each asked of the server by its week", async ({ page }) => {
  const asked = [];
  const row = (tag, score, week) => ({
    run_tag: tag,
    player_name: tag,
    case_id: "season-final",
    case_title: "SEASON 01 COMPLETE",
    completed_at: "2026-11-10T09:00:00Z",
    score,
    week,
    summary: { burstScore: score, rank: "B", primary: ["curiosity", 90], seasonComplete: true, averageResponseTime: 14, reframeCount: 2 },
  });
  await page.route(`${BACKEND_ORIGIN}/**`, (route) => route.fulfill({ status: 200, contentType: "application/json", body: "[]" }));
  await page.route(`${BACKEND_ORIGIN}/rest/v1/public_rankings**`, (route) => {
    const week = new URL(route.request().url()).searchParams.get("week");
    asked.push(week);
    const rows = week === "is.null" ? [row("PLAIN001", 71, null)] : [row("WEEKLY01", 66, EVENT.week), row("WEEKLY02", 60, EVENT.week)];
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(rows) });
  });
  await page.addInitScript((url) => {
    localStorage.setItem("critical-point-telemetry-url", url);
    localStorage.setItem("critical-point-telemetry-key", "anon");
  }, BACKEND_ORIGIN);
  await setWeeklyClock(page, IN_EVENT_WEEK);
  await page.goto("/");
  await page.getByRole("button", { name: "랭킹" }).first().click();
  await expect(page.locator(".ranking-page")).toBeVisible();

  const tabs = page.getByTestId("ranking-week-tabs");
  await expect(tabs).toBeVisible();
  const ordinary = tabs.getByRole("button", { name: "평소 순위" });
  const weekly = tabs.getByRole("button", { name: /이번 주의 규칙 · NEAR WALL/ });
  await expect(ordinary).toHaveAttribute("aria-pressed", "true");
  await expect(weekly).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator(".ranking-row")).toHaveCount(1);
  await expect(page.locator(".ranking-row").first()).toContainText("PLAIN001");
  expect(asked.at(-1), "the ordinary board asks for the rows with no week").toBe("is.null");

  await weekly.click();
  await expect(weekly).toHaveAttribute("aria-pressed", "true");
  await expect(ordinary).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator(".ranking-row")).toHaveCount(2);
  await expect(page.locator(".ranking-row").first()).toContainText("WEEKLY01");
  expect(asked.at(-1), "the week's board asks for that week's rows").toBe(`eq.${EVENT.week}`);

  await ordinary.click();
  await expect(page.locator(".ranking-row")).toHaveCount(1);
  expect(asked.at(-1)).toBe("is.null");
});

test("weekly rule ranking after the week: last week's board stays a week, after this week's", async ({ page }) => {
  const asked = [];
  const row = (tag, score, week) => ({
    run_tag: tag,
    player_name: tag,
    case_id: "season-final",
    case_title: "SEASON 01 COMPLETE",
    completed_at: "2026-11-23T03:00:00Z",
    score,
    week,
    summary: { burstScore: score, rank: "B", primary: ["curiosity", 90], seasonComplete: true, averageResponseTime: 14, reframeCount: 2 },
  });
  await page.route(`${BACKEND_ORIGIN}/**`, (route) => route.fulfill({ status: 200, contentType: "application/json", body: "[]" }));
  await page.route(`${BACKEND_ORIGIN}/rest/v1/public_rankings**`, (route) => {
    const week = new URL(route.request().url()).searchParams.get("week");
    asked.push(week);
    const rows = week === "eq.2026-W47" ? [row("TESTWK01", 64, "2026-W47"), row("TESTWK02", 58, "2026-W47"), row("TESTWK03", 52, "2026-W47")] : [row("OTHER001", 70, null)];
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(rows) });
  });
  await page.addInitScript((url) => {
    localStorage.setItem("critical-point-telemetry-url", url);
    localStorage.setItem("critical-point-telemetry-key", "anon");
  }, BACKEND_ORIGIN);
  // Monday 2026-11-23 noon KST: W48 (HEAVY FRACTURE) has begun, W47 (the test week) has ended.
  await setWeeklyClock(page, weekStartMs("2026-W48") + 12 * 60 * 60 * 1000);
  await page.goto("/");
  await page.getByRole("button", { name: "랭킹" }).first().click();
  await expect(page.locator(".ranking-page")).toBeVisible();

  const tabs = page.getByTestId("ranking-week-tabs");
  await expect(tabs.getByRole("button")).toHaveText(["평소 순위", "이번 주의 규칙 · HEAVY FRACTURE", "지난주의 규칙 · AUDIT & CASCADE"]);
  const last = tabs.getByRole("button", { name: "지난주의 규칙 · AUDIT & CASCADE" });
  await last.click();
  await expect(last).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".ranking-row")).toHaveCount(3);
  await expect(page.locator(".ranking-row").first()).toContainText("TESTWK01");
  expect(asked.at(-1), "last week's board asks the server for that week's rows").toBe("eq.2026-W47");
});

/**
 * N24 「지난번 이후」: a device back after three days or more reads one card on
 * the start screen -- here this week's rule (the crisis week) -- that closes
 * with one press, and its visit stamp is renewed. A device without a stamp
 * (every other test here) reads no card.
 */
test("since last time: a return after four days reads this week's rule on one card, and it closes", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("start-first-case")).toBeVisible();
  await expect(page.getByTestId("since-last-card"), "a first visit is not a return").toHaveCount(0);
  const stamped = JSON.parse(await page.evaluate((key) => localStorage.getItem(key), LAST_VISIT_KEY));
  expect(stamped.at).toBeGreaterThan(Date.now() - 60_000);

  const crisis = weekStartMs("2026-W49") + 27 * 60 * 60 * 1000;
  await page.evaluate(({ key, at }) => localStorage.setItem(key, JSON.stringify({ at, sides: [] })), { key: LAST_VISIT_KEY, at: Date.now() - 4 * 24 * 60 * 60 * 1000 - 60_000 });
  await page.addInitScript((ms) => {
    globalThis.__weeklyRuleClock = ms;
  }, crisis);
  await page.reload();
  const card = page.getByTestId("since-last-card");
  await expect(card).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  await expect(card).toContainText("지난번 이후 · 4일 만입니다");
  await expect(page.getByTestId("since-last-rule")).toHaveText("이번 주 규칙: 위기 주간");
  await page.getByTestId("since-last-close").click();
  await expect(card).toHaveCount(0);
  const renewed = JSON.parse(await page.evaluate((key) => localStorage.getItem(key), LAST_VISIT_KEY));
  expect(renewed.at).toBeGreaterThan(Date.now() - 60_000);

  await page.reload();
  await expect(page.getByTestId("start-first-case")).toBeVisible();
  await expect(card, "the visit just now is the last one").toHaveCount(0);
});

/**
 * 18-a: a season begun under a rule of the week from 2026-W51 on (`weekEdition` 3) is asked 8막's signature -- its weight on
 * the ending only. The briefing of 사건 48 prints the week's panel, the signature panel under it says the board stays the
 * week's (where an ordinary season reads the wall 「이름만」 moves), and the choice is written on the case. A week's season
 * begun before it (no stamp, or a wall rule's 2) is asked nothing, as before.
 */
const SIGN_WORDS = { ko: edgeCopy, en: enScreens.edge, ja: jaScreens.edge };
const fillBlanks = (line, values) => Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), line);
// Left two hours ago, as a returning player's save is: the start screen (the static shell, then the app) opens on 이어하기.
const weekSeasonAt48 = (stamp) => savedRunAt("case48", CASE_START_NODES.case48, { started: true, paused: false, savedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(), dynamics: { windowIndex: 300, rulesMark: RULES_MARK, ...stamp, open: { caseId: "case48", windowIndex: 300 } } });

for (const { lang, viewport } of [
  { lang: "ko", viewport: { width: 360, height: 740 } },
  { lang: "en", viewport: { width: 360, height: 740 } },
  { lang: "ja", viewport: { width: 740, height: 360 } },
  { lang: "ko", viewport: { width: 1366, height: 768 } },
]) {
  test(`weekly rule 18-a: a week's season of the third edition is asked 8막's signature, the board the week's (${lang}, ${viewport.width}x${viewport.height})`, { tag: "@once" }, async ({ page }) => {
    await page.setViewportSize(viewport);
    await seedSave(page, weekSeasonAt48({ weekRule: "short-clock", weekEdition: 3 }));
    await page.goto(lang === "ko" ? "/" : `/?lang=${lang}`);
    // The start screen is as it was (the static shell, then the app): 이어하기 whole on the first screen of an upright phone and a desktop
    // (return-flow.spec.js holds the same at 360x740; a phone on its side scrolls to it, as before).
    const resume = page.getByTestId("resume-save");
    await expect(resume).toBeVisible();
    if (viewport.height >= 700) await expect(resume).toBeInViewport({ ratio: 1 });
    await clickElement(resume, "resume onto 사건 48's first page");
    const ask = page.getByTestId("sign-ask");
    await expect(ask).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
    // The week's panel, not the case's own rule (whose line says the chips and the wall the signature moves).
    const panel = page.getByTestId("week-rule-panel");
    await expect(panel).toHaveCount(1);
    await expect(panel).toContainText("SHORT CLOCK");
    await expect(panel).not.toContainText("SIGNED BY NAME");
    const words = SIGN_WORDS[lang];
    await expect(page.getByTestId("sign-week-board")).toHaveText(words.signWeek);
    await expect(page.getByTestId("sign-name-wall")).toHaveCount(0);
    // Q-가 + 18-b (RULES_MARK 36): the season signs by choice -- neither way pressed, the case not counted yet -- and reads the half of three.
    const numbers = { nameNeed: SIGN_NAME_ENDING, termsNeed: SIGN_TERMS_ENDING, k: SIGN_ENDING_WEIGHT, half: SIGN_HALF_COUNT, h: SIGN_HALF_WEIGHT };
    await expect(page.getByTestId("sign-ending")).toHaveText(`${fillBlanks(words.sign.ruleFull, numbers)} · ${fillBlanks(words.sign.ruleHalf, numbers)} · ${words.sign.ruleNone}`);
    await expect(page.getByTestId("sign-terms")).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByTestId("sign-name")).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByTestId("open-note")).toHaveText(words.sign.must);
    await expect(page.getByTestId("sign-tally")).toContainText(fillBlanks(words.sign.meterName, { name: 0, ...numbers }));
    await expect(page.getByTestId("sign-tally")).toContainText(fillBlanks(words.sign.meterTerms, { terms: 0, ...numbers }));
    // Both buttons whole on the screen with the panel's top at the top, 44px or taller, nothing wider than the screen.
    await ask.evaluate((element) => element.scrollIntoView({ block: "start" }));
    const spill = await page.evaluate(() => {
      const box = document.querySelector("[data-testid='sign-ask']").getBoundingClientRect();
      return { page: document.documentElement.scrollWidth - document.documentElement.clientWidth, right: box.right - document.documentElement.clientWidth, left: box.left };
    });
    expect(spill.page, "the page is no wider than the screen").toBeLessThanOrEqual(1);
    expect(spill.right, "the panel ends inside the screen").toBeLessThanOrEqual(1);
    expect(spill.left).toBeGreaterThanOrEqual(0);
    await expect.poll(async () => (await page.getByTestId("sign-name").boundingBox()).height).toBeGreaterThanOrEqual(44);
    await expect(page.getByTestId("sign-name")).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId("sign-terms")).toBeInViewport({ ratio: 1 });
    const audit = await new AxeBuilder({ page }).include("[data-testid='sign-ask']").analyze();
    expect(audit.violations).toEqual([]);
    // The choice is the case's, counted at once and saved with the season's stamp.
    await page.getByTestId("sign-name").click();
    await expect(page.getByTestId("sign-name")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("sign-tally")).toContainText(fillBlanks(words.sign.meterName, { name: 1, ...numbers }));
    await expect(page.getByTestId("open-note")).toHaveCount(0);
    await expect.poll(async () => (await readJsonStorage(page, TEST_STORAGE_KEYS.save))?.dynamics?.open?.signed).toBe("name");
    const saved = (await readJsonStorage(page, TEST_STORAGE_KEYS.save)).dynamics;
    expect(saved.weekRule).toBe("short-clock");
    expect(saved.weekEdition).toBe(3);
  });
}

for (const [name, stamp] of [["no stamp (begun in 2026-W50 or before)", { weekRule: "short-clock" }], ["a wall rule's second edition", { weekRule: "near-wall", weekEdition: 2 }]]) {
  test(`weekly rule 18-a: a week's season begun before the third edition is asked no signature: ${name}`, { tag: "@once" }, async ({ page }) => {
    await seedSave(page, weekSeasonAt48(stamp));
    await page.goto("/");
    await clickElement(page.getByTestId("resume-save"), "resume onto 사건 48's first page");
    await expect(page.getByTestId("week-rule-panel")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
    await expect(page.getByTestId("open-table")).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
    await expect(page.getByTestId("sign-ask")).toHaveCount(0);
    const saved = (await readJsonStorage(page, TEST_STORAGE_KEYS.save)).dynamics;
    expect(saved.weekRule).toBe(stamp.weekRule);
    expect(saved.weekEdition ?? null).toBe(stamp.weekEdition ?? null);
  });
}