import path from "node:path";
import { BACKEND_ORIGIN, expect, test } from "./helpers/network.js";
import { cashStakedCard, completeCurrentCase, startDebugNode } from "./helpers/gameFlow.js";

/**
 * 10-c 「지난번 당신의 손」 and 10-e 사건 도장 (게임성 10차, both 1안, picked
 * 2026-12-01), at a phone's 390 width.
 *
 * 10-c: the runs before this one closed 사건 05's c5_voice table at heat 71
 * (a cash) and 48 (a BUST). Both marks rise from the heat bar's lower edge
 * and their words hang in a row above it, inside the bar's ends, while 9-f's
 * flag keeps its own row under it. Cashing the table notes this run's hand.
 *
 * 10-e: a case closed shows its three stamps on the result screen, and the
 * roadmap card of a case with a stamp names it.
 *
 * It sets its own viewport, so it is @once. SHOT_DIR, when set, keeps the
 * pictures where a person can look at them.
 */

const PINNED_RUN_UUID = "00000000-0000-4000-8000-000000000000";
const SELF_TRACE_KEY = "critical-point-self-trace-v1";
const CASE_STAMPS_KEY = "critical-point-case-stamps-v1";

const shotPath = (testInfo, name) => (process.env.SHOT_DIR ? path.join(process.env.SHOT_DIR, name) : testInfo.outputPath(name));

const box = (locator) => locator.evaluate((element) => {
  const { left, right } = element.getBoundingClientRect();
  return { left, right };
});

test("the heat bar shows where the runs before cashed and BUST, apart from the next threshold", { tag: "@once" }, async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  await page.addInitScript((uuid) => {
    Object.defineProperty(globalThis.crypto, "randomUUID", { configurable: true, value: () => uuid });
  }, PINNED_RUN_UUID);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?debug=1");
  await page.evaluate(({ key }) => {
    localStorage.clear();
    localStorage.setItem(key, JSON.stringify({ v: 1, runs: [{ id: "run-older", at: { c5_voice: [48, "b"] } }, { id: "run-before", at: { c5_voice: [71, "c"] } }] }));
  }, { key: SELF_TRACE_KEY });
  await page.reload();
  await startDebugNode(page, "case05", "c5_voice", { navigate: false, resetStorage: false });
  await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
  await page.locator(".choices .choice:not([aria-disabled='true'])").first().click();

  const flag = page.getByTestId("self-trace-flag");
  await expect(flag).toHaveText("지난번 71에서 확정 · 그전 48에서 BUST");
  await expect(page.getByTestId("self-trace-tick")).toHaveCount(2);
  await expect(page.locator("[data-testid='self-trace-tick'][data-kind='bust']")).toHaveClass(/is-older/);
  await expect(page.getByTestId("threshold-flag")).toBeVisible();
  const track = await box(page.locator(".gx-gauge-track"));
  const hung = await box(flag);
  expect(hung.left).toBeGreaterThanOrEqual(track.left - 1);
  expect(hung.right).toBeLessThanOrEqual(track.right + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  await page.locator(".gx-gauge").screenshot({ path: shotPath(testInfo, "10c-heat-bar-390.png") });
  await page.screenshot({ path: shotPath(testInfo, "10c-table-390.png") });

  await cashStakedCard(page);
  await expect.poll(() => page.evaluate((key) => JSON.parse(localStorage.getItem(key)).runs.at(-1), SELF_TRACE_KEY)).toMatchObject({
    id: PINNED_RUN_UUID,
    at: { c5_voice: [expect.any(Number), "c"] },
  });
});

// D3 3안 (12-02, the user's pick): the other players' BUST rate the briefing
// already asked for, a line of its own at the foot of the reading row under
// the heat bar, inside the bar's ends, with no sideways scroll and no new
// request. 10-c's row above the bar keeps its own words.
test("the other players' BUST rate is a line of its own under the heat bar, in words only", { tag: "@once" }, async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  const asked = [];
  await page.route(`${BACKEND_ORIGIN}/**`, (route) => route.fulfill({ status: 200, contentType: "application/json", body: route.request().method() === "GET" ? "[]" : "null" }));
  await page.route(`${BACKEND_ORIGIN}/rest/v1/rpc/scene_bust_rates`, (route) => {
    asked.push(route.request().url());
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ case05: { c5_voice: [1340, 12] } }) });
  });
  await page.addInitScript((url) => {
    localStorage.setItem("critical-point-telemetry-url", url);
    localStorage.setItem("critical-point-telemetry-key", "anon");
  }, BACKEND_ORIGIN);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?debug=1");
  await page.evaluate(({ key }) => {
    localStorage.setItem(key, JSON.stringify({ v: 1, runs: [{ id: "run-older", at: { c5_voice: [48, "b"] } }, { id: "run-before", at: { c5_voice: [71, "c"] } }] }));
  }, { key: SELF_TRACE_KEY });
  await page.reload();
  await startDebugNode(page, "case05", "c5_voice", { navigate: false, resetStorage: false });
  await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
  await page.locator(".choices .choice:not([aria-disabled='true'])").first().click();

  await expect(page.getByTestId("self-trace-flag")).toHaveText("지난번 71에서 확정 · 그전 48에서 BUST");
  const others = page.locator(".gx-gauge-read").getByTestId("others-trace");
  await expect(others.locator("[aria-hidden='true']")).toHaveText("다른 분석관 12% BUST (판단 1,340번)");
  await expect(others.locator(".sr-only")).toHaveText("이 판에서 다른 분석관의 12%가 BUST였습니다. 판단 1,340번 기준입니다.");
  // A line of its own: nothing else of the reading row sits on it.
  expect(await others.evaluate((line) => [...line.parentElement.children].filter((item) => item !== line && item.getClientRects().length && Math.abs(item.getBoundingClientRect().top - line.getBoundingClientRect().top) < 4).length)).toBe(0);
  const track = await box(page.locator(".gx-gauge-track"));
  const read = await box(others);
  expect(read.left).toBeGreaterThanOrEqual(track.left - 1);
  expect(read.right).toBeLessThanOrEqual(track.right + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  expect(asked, "the briefing's one ask, none of the table's own").toHaveLength(1);
  await page.locator(".gx-gauge").screenshot({ path: shotPath(testInfo, "d3-heat-bar-390.png") });
});

test("a closed case shows its three stamps, and the roadmap card names the ones it holds", { tag: "@once" }, async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?debug=1");
  await page.evaluate((key) => {
    localStorage.clear();
    // A stamp from an earlier play of the case: a close only adds to it.
    localStorage.setItem(key, JSON.stringify({ v: 1, cases: { case01: "x" } }));
  }, CASE_STAMPS_KEY);
  await page.reload();
  await startDebugNode(page, "case01", "c1_aftershock", { navigate: false, resetStorage: false });
  await completeCurrentCase(page);

  const row = page.getByTestId("result-case-stamps");
  await expect(row).toBeVisible();
  await expect(row.locator("li")).toHaveCount(3);
  await expect(row.locator("li[data-stamp='bold']")).toHaveAttribute("data-earned", "true");
  await expect(row).toContainText("점수와 랭킹에는 들어가지 않습니다");
  await row.scrollIntoViewIfNeeded();
  await row.screenshot({ path: shotPath(testInfo, "10e-result-stamps-390.png") });
  await page.screenshot({ path: shotPath(testInfo, "10e-result-390.png") });

  await page.locator(".result-page .top-actions button", { hasText: /로드맵|사건 목록|시즌/ }).first().click();
  const card = page.locator(".case-card", { has: page.getByTestId("case-stamps") }).first();
  await expect(card).toBeVisible({ timeout: 15_000 });
  await expect(card.getByTestId("case-stamps")).toContainText("×32 이상");
  await card.scrollIntoViewIfNeeded();
  await card.screenshot({ path: shotPath(testInfo, "10e-roadmap-card-390.png") });
});
