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

// 12-08 (E1 run 47764898495, Linux fonts): 사건 25's English title ran 7px past its row on a 360 phone and
// ended in an ellipsis; its row now reaches 12px into the room the music pills keep, still short of them.
test("English 사건 25 「Those Who Look Out the Window」 is whole beside the music pills on a 360 phone", async ({ page }) => {
  // Measured on the phone (Pixel 7: touch, no classic scrollbar), where the sweep found them.
  test.skip(test.info().project.name !== "mobile-chromium", "a phone layout");
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/?debug=1&lang=en");
  await startDebugNode(page, "case25", "c25_firstday", { navigate: false });
  await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
  const title = page.locator(".game-header h1");
  await expect(title).toHaveText("Those Who Look Out the Window");
  await page.evaluate(() => document.fonts.ready);
  const fits = await title.evaluate((h1) => {
    const own = h1.getBoundingClientRect();
    const pills = document.querySelector(".music-controls").getBoundingClientRect();
    const below = own.top >= pills.bottom || own.bottom <= pills.top;
    return { cut: h1.scrollWidth - h1.clientWidth, right: Math.round(own.right), pills: Math.round(pills.left), below };
  });
  expect(fits.cut, JSON.stringify(fits)).toBeLessThanOrEqual(1);
  if (!fits.below) expect(fits.right, JSON.stringify(fits)).toBeLessThanOrEqual(fits.pills - 4);
});

// 12-08 (E1 run 47764898495): on a phone held sideways 당신의 판단 was 179 to 226px tall, and scrolled to the
// middle of the page it sat 2 to 25px under the sticky 판 열기. The page's scroll padding keeps it above.
test("a phone on its side scrolls 사건 44's 「Your Call」 clear of the sticky Open the table", async ({ page }) => {
  // Measured on the phone (Pixel 7: touch, no classic scrollbar), where the sweep found them.
  test.skip(test.info().project.name !== "mobile-chromium", "a phone layout");
  await page.setViewportSize({ width: 740, height: 360 });
  await page.goto("/?debug=1&lang=en");
  await startDebugNode(page, "case44", "c44_court", { navigate: false, openTable: false });
  await page.addStyleTag({ content: "*, *::before, *::after { animation: none !important; transition: none !important; } .debug-overlay { display: none !important; }" });
  const question = page.getByTestId("briefing-question");
  const open = page.getByTestId("open-table");
  await expect(question).toBeVisible();
  await expect(open).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const clear = await question.evaluate((box) => {
    box.scrollIntoView({ block: "center" });
    const own = box.getBoundingClientRect();
    const button = document.querySelector("[data-testid='open-table']").getBoundingClientRect();
    return { top: Math.round(own.top), bottom: Math.round(own.bottom), button: Math.round(button.top) };
  });
  expect(clear.top, JSON.stringify(clear)).toBeGreaterThanOrEqual(0);
  expect(clear.bottom, JSON.stringify(clear)).toBeLessThanOrEqual(clear.button);
});

// 12-08 (phone-1208b probe, Linux fonts): 「Case 25 · 30/55」 ran 4 to 26px under the first tool button on a
// 360 phone in English (every case), and the prologues did in ko/ja and at 390. The count now goes under the case.
test("English 「Case N · n/55」 stays clear of the header's tools on a 360 phone", async ({ page }) => {
  // Measured on the phone (Pixel 7: touch, no classic scrollbar), where the sweep found them.
  test.skip(test.info().project.name !== "mobile-chromium", "a phone layout");
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/?debug=1&lang=en");
  await startDebugNode(page, "prologue01", "p1_start", { navigate: false, openTable: false });
  for (const [caseId, nodeId] of [["prologue01", "p1_start"], ["case25", "c25_start"], ["final", "f_start"]]) {
    if (caseId !== "prologue01") {
      await page.evaluate(([c, n]) => window.__cpDebugJump(c, n), [caseId, nodeId]);
      await expect(page.getByTestId("debug-overlay").locator(".debug-overlay-heading b")).toHaveText(`${caseId} / ${nodeId}`);
    }
    await page.evaluate(() => document.fonts.ready);
    const row = await page.locator(".game-header .status-bar > span").evaluate((span) => {
      const tools = [...document.querySelectorAll(".game-header .top-actions button")].map((b) => b.getBoundingClientRect());
      const runs = [...span.querySelectorAll(".status-case, .status-count")].map((part) => {
        const range = document.createRange();
        range.selectNodeContents(part);
        return range.getBoundingClientRect();
      });
      let over = 0;
      for (const run of runs) for (const tool of tools) {
        const dx = Math.min(run.right, tool.right) - Math.max(run.left, tool.left);
        const dy = Math.min(run.bottom, tool.bottom) - Math.max(run.top, tool.top);
        if (dx > 0.5 && dy > 0.5) over = Math.max(over, dx);
      }
      const box = span.getBoundingClientRect();
      return { text: span.textContent, over: Math.round(over), height: Math.round(box.height), tools: Math.round(tools[0].height) };
    });
    expect(row.over, `${caseId}: ${JSON.stringify(row)}`).toBe(0);
    expect(row.height, `${caseId}: no taller than the tools`).toBeLessThanOrEqual(row.tools);
  }
});

// 12-09 (E1 run 48234012775, Linux fonts): when the count went under the case its 「·」 stayed in the left
// margin (x≈4~16, up to 12px outside the column) at 360 and 390 -- the span reaches 1em left for it, so
// overflow:hidden kept it. A clip-path now cuts that 1em: a line-start dot is gone, a mid-line one stays.
// Hit-testing follows clip-path, so the elements under the dot's middle (all of them: a briefing's panel can lie
// over the header) say whether it is painted there.
test("the header's 「·」 never shows left of the column when the count starts a line (360/390, ko/en/ja)", async ({ page }) => {
  test.skip(test.info().project.name !== "mobile-chromium", "a phone layout");
  test.setTimeout(120_000);
  let wrapped = 0;
  for (const [width, height] of [[360, 740], [390, 844]]) {
    for (const lang of ["ko", "en", "ja"]) {
      await page.setViewportSize({ width, height });
      await page.goto(`/?debug=1&lang=${lang}`);
      await startDebugNode(page, "prologue01", "p1_start", { navigate: false, openTable: false });
      await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
      for (const [caseId, nodeId] of [["prologue01", "p1_start"], ["case08", "c8_start"], ["final", "f_start"]]) {
        if (caseId !== "prologue01") {
          await page.evaluate(([c, n]) => window.__cpDebugJump(c, n), [caseId, nodeId]);
          await expect(page.getByTestId("debug-overlay").locator(".debug-overlay-heading b")).toHaveText(`${caseId} / ${nodeId}`);
        }
        await page.evaluate(() => document.fonts.ready);
        const dot = await page.locator(".game-header .status-bar > span").evaluate((span) => {
          const column = span.parentElement.getBoundingClientRect().left;
          const count = span.querySelector(".status-count");
          const caseBox = span.querySelector(".status-case").getBoundingClientRect();
          const box = count.getBoundingClientRect();
          const em = parseFloat(getComputedStyle(count).fontSize);
          const x = box.left + em / 2;
          const y = box.top + box.height / 2;
          const hits = document.elementsFromPoint(x, y);
          const hit = hits.find((el) => span.contains(el));
          return {
            text: span.textContent.replace(/\s+/g, " ").trim(), column: Math.round(column), dotLeft: Math.round(box.left), dotRight: Math.round(box.left + em),
            startsLine: box.top >= caseBox.bottom - 1, shown: Boolean(hit), hit: hit ? hit.className || hit.tagName : null,
          };
        });
        const where = `${lang} ${width}x${height} ${caseId}: ${JSON.stringify(dot)}`;
        if (dot.startsLine) {
          wrapped += 1;
          expect(dot.dotLeft, `${where} -- the line-start dot sits in the 1em left of the column`).toBeLessThan(dot.column);
          expect(dot.shown, `${where} -- the line-start dot is clipped`).toBe(false);
        } else {
          expect(dot.dotLeft, `${where} -- a mid-line dot is inside the column`).toBeGreaterThanOrEqual(dot.column);
          expect(dot.shown, `${where} -- a mid-line dot is painted`).toBe(true);
        }
      }
    }
  }
  expect(wrapped, "some count went under its case (en at 360 does on every case)").toBeGreaterThan(0);
});
