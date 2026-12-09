import { expect, test } from "./helpers/network.js";
import { completeCurrentCase, dismissProtocolBreach, startDebugNode, TRANSITION_TIMEOUT_MS } from "./helpers/gameFlow.js";
import { measureStakedTable, measureTable, OVERCLOCKED_BOARD } from "./helpers/layout.js";
import { readJsonStorage, TEST_STORAGE_KEYS, writeJsonStorage } from "./helpers/storage.js";

/**
 * A desk, a mouse and a keyboard (PC audit 2026-11-30): keys pressed fast
 * through a modal, the page behind one, Enter in the name field, and the
 * laptop sizes Windows' scaling makes.
 */

async function closeCaseOneIntoDraft(page) {
  await startDebugNode(page, "case01", "c1_aftershock");
  await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
  await page.locator(".choices .choice:not([aria-disabled='true'])").first().click();
  await page.getByTestId("commit-push").click();
  await page.getByTestId("commit-confirm").click();
  // The reveal is up: the page behind it is still.
  await expect(page.getByTestId("decision-next")).toBeVisible();
  expect(await isInert(page, ".music-controls"), "the music pills under the reveal").toBe(true);
  if (await page.locator(".kd-account").count()) expect(await isInert(page, ".kd-account"), "the account strip under the reveal").toBe(true);
  await page.getByTestId("decision-next").click();
  await page.locator(".next-case-panel button").click();
  await expect(page.getByTestId("relic-draft")).toBeVisible();
}

const isInert = (page, selector) => page.locator(selector).first().evaluate((node) => Boolean(node.closest("[inert]")));

test("Escape pressed fast through to the draft passes nothing, and Escape then Enter passes", async ({ page }) => {
  await closeCaseOneIntoDraft(page);
  const draft = page.getByTestId("relic-draft");
  // Mashed as the draft comes up: neither a pass nor a spend.
  for (const key of ["Escape", "Escape", "r", "b", "Escape"]) await page.keyboard.press(key);
  await expect(draft).toBeVisible();
  const saved = await readJsonStorage(page, TEST_STORAGE_KEYS.save);
  expect(saved.dynamics.relicOffer.length, "the offer still stands").toBeGreaterThan(0);
  expect(saved.dynamics.relics).toEqual([]);

  // Settled: Escape walks to the pass button and leaves the pass to Enter.
  const skip = draft.getByTestId("relic-skip");
  await expect(async () => {
    await page.keyboard.press("Escape");
    await expect(skip).toBeFocused({ timeout: 200 });
  }).toPass();
  await expect(draft).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(draft).toHaveCount(0);
  const after = await readJsonStorage(page, TEST_STORAGE_KEYS.save);
  expect(after.dynamics.relics).toEqual([]);
  expect(after.dynamics.relicOffer).toEqual([]);
});

test("the page behind the draft is inert, Tab stays in it, and it all comes back after", async ({ page }) => {
  await closeCaseOneIntoDraft(page);
  for (const selector of [".music-controls", ".kd-account"]) {
    if (await page.locator(selector).count()) expect(await isInert(page, selector), selector).toBe(true);
  }
  for (let press = 0; press < 25; press += 1) {
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => Boolean(document.activeElement?.closest("[data-testid='relic-draft']"))), `Tab ${press + 1} stays in the draft`).toBe(true);
  }
  await draftPass(page);
  await dismissProtocolBreach(page);
  expect(await isInert(page, ".music-controls"), "the pills are back").toBe(false);
  expect(await page.locator("[inert]").count(), "nothing is left inert").toBe(0);
});

async function draftPass(page) {
  const skip = page.getByTestId("relic-skip");
  await skip.click();
  await expect(page.getByTestId("relic-draft")).toHaveCount(0);
}

test("Enter in the name field moves on to the next setting and starts nothing", async ({ page }) => {
  await page.goto("/");
  const name = page.locator("#playerName");
  await name.fill("PC 테스터");
  await name.press("Enter");
  await expect(name).not.toBeFocused();
  expect(await page.evaluate(() => document.activeElement?.closest("#case-access-setup, .intro") !== null), "focus stays on the start page").toBe(true);
  await page.waitForTimeout(600);
  await expect(page.locator(".intro")).toBeVisible();
  await expect(page.locator(".game-shell, [data-testid='cold-opening']")).toHaveCount(0);
});

// A 1366x768 laptop at Windows' 125% and 1536x864 at 125%, then the plain laptop sizes.
for (const [width, height] of [[1093, 614], [1229, 691], [1366, 768], [1280, 720]]) {
  test(`a ${width}x${height} desk window has the two-pane table and every card above the dock`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await startDebugNode(page, "case01", "start");
    await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
    const columns = await page.locator(".gx-table").evaluate((table) => getComputedStyle(table).gridTemplateColumns.split(" ").length);
    expect(columns, "two panes").toBe(2);
    const layout = await measureTable(page);
    expect(layout.lastCard, `the last card ends ${layout.lastCard - layout.actionsTop}px under the dock`).toBeLessThanOrEqual(layout.actionsTop);
    expect(layout.widest).toBeLessThanOrEqual(layout.innerWidth + 1);
  });
}

// The 게시판 and the 랭킹 are two panes from 1240px (styles/app/pc-wide.css), drawn with CSS alone: Tab keeps
// the page's own order -- the way back, the left pane from its top, then the right pane.
test("Tab walks the two-pane board and ranking in the page's own order", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const backend = "https://e2e.supabase.co";
  const answer = (rows) => (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(rows) });
  await page.route(`${backend}/**`, answer([]));
  await page.route(`${backend}/rest/v1/board_posts**`, answer([
    { id: 2, nickname: "나중에 온 사람", body: "두 번째 글입니다.", created_at: "2026-09-28T09:00:00Z" },
    { id: 1, nickname: "먼저 온 사람", body: "끝까지 가 보세요.", created_at: "2026-09-27T09:00:00Z" },
  ]));
  await page.route(`${backend}/rest/v1/public_rankings**`, answer([{
    run_tag: "TABRUN01", player_name: "익명 분석관", case_id: "season-final", case_title: "SEASON 01 COMPLETE", completed_at: "2026-11-20T09:00:00Z", score: 80,
    summary: { burstScore: 80, rank: "A", primary: ["curiosity", 90], seasonComplete: true, averageResponseTime: 14, reframeCount: 2 },
  }]));
  await page.addInitScript((url) => {
    localStorage.setItem("critical-point-telemetry-url", url);
    localStorage.setItem("critical-point-telemetry-key", "anon");
  }, backend);
  /** The stops Tab makes inside `root`, from the heading the screen focuses, as short names. */
  const tabStops = async (root, names) => {
    const stops = [];
    for (let press = 0; press < 14; press += 1) {
      await page.keyboard.press("Tab");
      const stop = await page.evaluate(({ root, names }) => {
        const node = document.activeElement;
        if (!node?.closest(root)) return null;
        return names.find(([selector]) => node.matches(selector))?.[1] ?? null;
      }, { root, names });
      if (stop && !stops.includes(stop)) stops.push(stop);
    }
    return stops;
  };

  await page.goto("/");
  await page.getByRole("button", { name: "게시판" }).first().click();
  await expect(page.locator(".board-post")).toHaveCount(2);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  expect(await page.locator(".board-composer").evaluate((node) => getComputedStyle(node).position), "the two panes are drawn").toBe("sticky");
  // From the heading on: the back button is before it in the page, as it always was.
  expect(await tabStops(".board-page", [
    [".board-field input", "name"],
    [".board-field textarea", "words"],
    [".board-composer-actions button", "post"],
    ["[data-testid=board-report-toggle]", "report"],
  ])).toEqual(["name", "words", "post", "report"]);
  await page.keyboard.press("Shift+Tab");
  await page.getByRole("button", { name: "첫 화면으로 돌아가기" }).click();

  await page.getByRole("button", { name: "랭킹" }).first().click();
  await expect(page.locator(".ranking-row")).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  expect(await page.locator(".ranking-status-bar").evaluate((node) => getComputedStyle(node).position), "the two panes are drawn").toBe("sticky");
  expect(await tabStops(".ranking-page", [[".ranking-status-bar button", "make a record"]])).toEqual(["make a record"]);
  // Shift+Tab from the heading is the way back, over the left pane.
  await page.getByRole("heading", { level: 1 }).focus();
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByRole("button", { name: "첫 화면으로 돌아가기" })).toBeFocused();
});

// A desk window from 1024px to 1079px with a mouse (Q-판1024, 2026-12-07; styles/app/tablet-dock.css). It was one
// 760px column, and at 1024x768 a hand of five ended under the action bar with a card staked and the page scrolled.
// It is two panes now, as from 1080px, with what the narrower window needs: a hand of five or six as two columns
// of three rows (a card as wide as it was in one column), rows that grow with a staked card's words, and the read
// pane never under 26rem. Held for hands of four and five, open and with each card staked, in the three languages,
// at 1024x768: every card above the bar, no scroll either way, no card's words out of its card, the
// portrait on the screen. A touch screen of this width keeps one column and is not read.
// 1024x700 is a low window's ledger column since pc-low (below); the two columns of three rows are held at 768px.
const DESK_1024 = [[1024, 768]];

async function openDeskHand(page, lang, nodeId, { sixth = false, schema = null } = {}) {
  const address = `/?debug=1${lang === "ko" ? "" : `&lang=${lang}`}`;
  await page.goto(address);
  await startDebugNode(page, "case01", nodeId, { navigate: false });
  if (sixth || schema) {
    // No written scene deals six: the sixth is the speaker's own card, dealt once the log holds two scenes of
    // theirs (GameRuntime's relationshipChoice). The save is written from a static page, as openBrokenBoard does.
    // `schema`: the board's rules, as a scene after a case's first has them (the rules line in the read pane).
    const save = await readJsonStorage(page, TEST_STORAGE_KEYS.save);
    await page.goto("/profile.jpg");
    const entry = { nodeId: "start", caseId: "case01", speaker: "한서윤", choiceId: "x", title: "", choice: "", spokenChoice: "" };
    if (sixth) save.log = [...(save.log ?? []), entry, { ...entry }];
    if (schema) save.dynamics = { ...(save.dynamics ?? {}), schema: { ...(save.dynamics?.schema ?? {}), ...schema }, relicOffer: [], openSeed: null };
    await writeJsonStorage(page, TEST_STORAGE_KEYS.save, save);
    await page.goto(address);
    await page.locator(".choices .choice").first().waitFor();
    await dismissProtocolBreach(page);
  }
  await page.addStyleTag({ content: ".debug-overlay { display: none !important; } .gx-table { transform: none !important; }" });
}

/** The table's boxes at this moment: where the hand ends, what scrolls, what leaves its card, where the portrait is. */
const measureDeskTable = (page) =>
  page.evaluate(async () => {
    const hand = document.querySelector(".gx-hand");
    await Promise.all(hand.getAnimations({ subtree: true }).filter((animation) => Number.isFinite(animation.effect?.getComputedTiming().endTime)).map((animation) => animation.finished.catch(() => {})));
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const box = (node) => node.getBoundingClientRect();
    const cards = [...document.querySelectorAll(".choices .choice")];
    const bar = box(document.querySelector(".gx-actions"));
    const portrait = box(document.querySelector(".gx-portrait"));
    // A card's own parts against its bottom edge. Its type and its key sit on the edge by design and are not read.
    const spill = Math.max(...cards.map((card) => Math.max(...[...card.children].filter((part) => !part.matches(".gx-card-type, .gx-card-key") && box(part).width > 0).map((part) => box(part).bottom)) - box(card).bottom));
    return {
      cards: cards.length,
      panes: getComputedStyle(document.querySelector(".gx-table")).gridTemplateColumns.split(" ").length,
      handColumns: getComputedStyle(hand).gridTemplateColumns.split(" ").length,
      cardWidth: Math.round(box(cards[0]).width),
      lastCard: Math.round(Math.max(...cards.map((card) => box(card).bottom))),
      bar: Math.round(bar.top),
      scrollY: document.documentElement.scrollHeight - innerHeight,
      scrollX: document.documentElement.scrollWidth - innerWidth,
      widest: Math.round(Math.max(...[...document.querySelectorAll(".game-shell *")].filter((node) => !node.ownerSVGElement && !node.parentElement.closest(".sr-only")).map((node) => box(node).right))) - innerWidth,
      spill: Math.round(spill),
      portrait: Math.round(portrait.width),
      portraitOnScreen: portrait.width > 0 && portrait.top >= 0 && portrait.left >= 0 && portrait.bottom <= bar.top && portrait.right <= innerWidth,
      headLines: [...document.querySelector(".gx-hand-head").children].slice(0, 2).map((part) => Math.round(box(part).height / (parseFloat(getComputedStyle(part).fontSize) * 1.45))),
    };
  });

function expectDeskTable(table, where) {
  expect(table.panes, `${where}: two panes`).toBe(2);
  expect(table.lastCard, `${where}: the last card ends ${table.lastCard - table.bar}px under the bar`).toBeLessThanOrEqual(table.bar);
  expect(table.scrollY, `${where}: the page scrolls`).toBeLessThanOrEqual(0);
  expect(table.scrollX, `${where}: the page scrolls sideways`).toBeLessThanOrEqual(0);
  expect(table.widest, `${where}: wider than the screen`).toBeLessThanOrEqual(1);
  expect(table.spill, `${where}: a card's words end ${table.spill}px under its own edge`).toBeLessThanOrEqual(0);
  expect(table.portrait, `${where}: the portrait is no smaller`).toBeGreaterThanOrEqual(56);
  expect(table.portraitOnScreen, `${where}: the portrait is on the screen`).toBe(true);
  expect(Math.max(...table.headLines), `${where}: HAND and the count of cards are a line each`).toBe(1);
}

/** Every size open, then every card staked in turn and every size again. */
async function expectDeskHandAtEverySize(page, name, dealt, columns) {
  const everySize = async (state) => {
    for (const [width, height] of DESK_1024) {
      await page.setViewportSize({ width, height });
      const table = await measureDeskTable(page);
      expect(table.cards, `${name}: the hand dealt`).toBe(dealt);
      expect(table.handColumns, `${name}: the hand's columns`).toBe(columns);
      expectDeskTable(table, `${name} ${state} @ ${width}x${height}`);
      // Five and six keep the width a card had in one column (247px), not a third of the pane (159px).
      if (dealt > 4) expect(table.cardWidth, `${name}: a card's width`).toBeGreaterThanOrEqual(230);
    }
  };
  await everySize("open");
  const cards = page.locator(".choices .choice:not(.gx-card-wild):not([aria-disabled='true'])");
  const count = await cards.count();
  expect(count, `${name}: cards to stake`).toBeGreaterThanOrEqual(dealt - 1);
  for (let index = 0; index < count; index += 1) {
    await page.setViewportSize({ width: DESK_1024[0][0], height: DESK_1024[0][1] });
    const card = cards.nth(index);
    await card.click();
    await card.locator(".gx-card-preview").waitFor();
    await everySize(`card ${index + 1} staked`);
  }
}

for (const lang of ["ko", "en", "ja"]) {
  test(`a 1024px desk window has the two-pane table with hands of four and five above the bar, staked too, and no scroll (${lang})`, async ({ page, hasTouch }) => {
    test.skip(hasTouch, "a mouse's rules (pointer: fine): a touch screen of this width keeps one column");
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 1024, height: 768 });
    for (const [nodeId, dealt, columns] of [["start", 4, 2], ["c1_start_hold", 5, 2]]) {
      await openDeskHand(page, lang, nodeId);
      await expectDeskHandAtEverySize(page, `${nodeId} (${lang})`, dealt, columns);
    }
  });
}

test("a 1024x768 window keeps a hand of six above the bar as two columns of three rows, and a staked and pushed hand too", async ({ page, hasTouch }) => {
  test.skip(hasTouch, "a mouse's rules (pointer: fine)");
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1024, height: 768 });
  await openDeskHand(page, "ko", "c1_start_hold", { sixth: true });
  await expectDeskHandAtEverySize(page, "six cards", 6, 2);
  // Staked and pushed: the gauge moves and the hand is still above the bar.
  await page.setViewportSize({ width: 1024, height: 768 });
  const stage = page.getByTestId("gauntlet-stage");
  const gauge = await stage.getAttribute("data-gauge");
  await page.getByTestId("commit-push").click();
  await expect.poll(() => stage.getAttribute("data-gauge"), { message: "the push moved the gauge" }).not.toBe(gauge);
  await expect(stage, "the push did not end the hand").toHaveAttribute("data-status", "live");
  expectDeskTable(await measureDeskTable(page), "staked and pushed");
});

// The two panes are drawn with CSS alone, so Tab still walks the page's own order: the read pane's controls, the
// cards from the first to the last, then the bar. No step goes back in the document.
test("Tab walks the 1024px two-pane table in the page's own order", async ({ page, hasTouch }) => {
  test.skip(hasTouch, "a mouse's rules (pointer: fine)");
  await page.setViewportSize({ width: 1024, height: 768 });
  await openDeskHand(page, "ko", "c1_start_hold");
  const cards = page.locator(".choices .choice");
  const dealt = await cards.count();
  await page.locator(".gauntlet-stage button:not([disabled])").first().focus();
  let onCards = 0;
  for (let press = 0; press < 40; press += 1) {
    const step = await page.evaluate(async () => {
      const before = document.activeElement;
      return { before: before.className.toString(), inStage: Boolean(before.closest(".gauntlet-stage")), card: before.matches(".choices .choice") ? [...document.querySelectorAll(".choices .choice")].indexOf(before) : -1 };
    });
    if (!step.inStage) break;
    if (step.card >= 0) {
      expect(step.card, "the cards are walked from the first to the last").toBe(onCards);
      onCards += 1;
    }
    const before = await page.evaluateHandle(() => document.activeElement);
    await page.keyboard.press("Tab");
    const forward = await before.evaluate((node) => {
      const now = document.activeElement;
      return !now.closest(".gauntlet-stage") || Boolean(node.compareDocumentPosition(now) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    expect(forward, `Tab ${press + 1} from .${step.before.split(" ")[0]} goes on in the document`).toBe(true);
  }
  expect(onCards, "every card took the focus").toBe(dealt);
});

// One pixel under the two panes of a mouse, the first two-pane width of every pointer, and a touch screen of a desk
// window's width: one column, as before.
test("860px keeps one column, 861px to 1079px with a mouse and 1080px are two panes, and a touch screen of 1023px or 1024px one column", async ({ page, hasTouch }) => {
  await openDeskHand(page, "ko", "c1_start_hold");
  const shape = async (width, height) => {
    await page.setViewportSize({ width, height });
    return page.evaluate(() => ({
      panes: getComputedStyle(document.querySelector(".gx-table")).gridTemplateColumns.split(" ").length,
      handColumns: getComputedStyle(document.querySelector(".gx-hand")).gridTemplateColumns.split(" ").length,
      table: Math.round(document.querySelector(".gx-table").getBoundingClientRect().width),
    }));
  };
  expect(await shape(860, 768), "860x768").toEqual({ panes: 1, handColumns: 3, table: 760 });
  expect(await shape(1080, 768), "1080x768").toEqual({ panes: 2, handColumns: 2, table: 1024 });
  expect(await shape(1080, 700), "1080x700").toEqual({ panes: 2, handColumns: 1, table: 1024 });
  const touch = { panes: 1, handColumns: 3, table: 760 };
  expect(await shape(861, 768), "861x768").toEqual(hasTouch ? touch : { panes: 2, handColumns: 1, table: 805 });
  expect(await shape(1023, 768), "1023x768").toEqual(hasTouch ? touch : { panes: 2, handColumns: 1, table: 967 });
  expect(await shape(1024, 768), "1024x768").toEqual(hasTouch ? touch : { panes: 2, handColumns: 2, table: 968 });
});

// A desk window from 861px to 1023px with a mouse (Q-판중간, 2026-12-08; styles/app/pc-mid.css). It was one 760px
// column at any width, the read pane over the hand, and the page scrolled in every window 600px to 768px tall (by
// 124px to 354px; cards 4 to 6 under the bar at 768px). It is two panes now, as from 1024px: a hand of four as two
// columns, a hand of five or six as a ledger's column (one card a line), and up to 820px tall the header on one line
// and the read pane's heights a step each. Held from 700px tall, at the first and the last width, for hands of four
// and five open and with each card staked and a hand of six open, in the three languages: every card above the bar,
// no scroll either way, no card's words out of its card, the portrait on the screen, no smaller type.
const DESK_MID = [[861, 700], [1023, 700], [960, 768]];
for (const lang of ["ko", "en", "ja"]) {
  test(`from 861px to 1023px with a mouse the table is two panes with every hand above the bar, staked too, and no scroll (${lang})`, async ({ page, hasTouch }) => {
    test.skip(hasTouch, "a mouse's rules (pointer: fine): a touch screen of this width keeps one column");
    test.setTimeout(300_000);
    await page.setViewportSize({ width: 1023, height: 768 });
    const everySize = async (name, dealt, columns, state) => {
      for (const [width, height] of DESK_MID) {
        await page.setViewportSize({ width, height });
        const table = await measureDeskTable(page);
        const where = `${name} ${state} @ ${width}x${height}`;
        expect(table.cards, `${where}: the hand dealt`).toBe(dealt);
        expect(table.handColumns, `${where}: the hand's columns`).toBe(columns);
        expectDeskTable(table, where);
        // A ledger's line is the hand pane's width, and the words keep the 15px they had in one column.
        if (dealt > 4) expect(table.cardWidth, `${where}: a line's width`).toBeGreaterThanOrEqual(400);
        expect(await page.locator(".gx-card-label").first().evaluate((node) => parseFloat(getComputedStyle(node).fontSize)), `${where}: the card's words`).toBeGreaterThanOrEqual(15);
      }
    };
    for (const [nodeId, dealt, columns] of [["start", 4, 2], ["c1_start_hold", 5, 1]]) {
      await openDeskHand(page, lang, nodeId);
      const name = `${nodeId} (${lang})`;
      await everySize(name, dealt, columns, "open");
      const cards = page.locator(".choices .choice:not(.gx-card-wild):not([aria-disabled='true'])");
      const count = await cards.count();
      expect(count, `${name}: cards to stake`).toBeGreaterThanOrEqual(dealt - 1);
      for (let index = 0; index < count; index += 1) {
        await page.setViewportSize({ width: 1023, height: 768 });
        const card = cards.nth(index);
        await card.click();
        await card.locator(".gx-card-preview").waitFor();
        await everySize(name, dealt, columns, `card ${index + 1} staked`);
      }
    }
    await openDeskHand(page, lang, "c1_start_hold", { sixth: true });
    await everySize(`six cards (${lang})`, 6, 1, "open");
  });
}

// The two panes from 1080px to 1239px, any pointer, in a window 760px tall or taller (Q-판1080, 2026-12-07;
// styles/app/tablet-dock.css). A hand of five was three columns of 169px to 197px cards in two fixed rows, and a
// staked card's detail ran out under its card's edge (at 1080x768 by 69px in Korean and Japanese, 109px in English;
// English at every width under 1240px). It is two columns of three rows here, and a row of any hand grows with a
// staked card's words. Held at the first and the last width: the detail inside its card, every card above the bar,
// no scroll either way. A hand of four keeps its two columns and its rows.
const PANES_1080 = [[1080, 768], [1239, 768]];
for (const lang of ["ko", "en", "ja"]) {
  test(`from 1080px to 1239px a hand of five is two columns of three rows with a staked card's detail inside its card (${lang})`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 1080, height: 768 });
    for (const [nodeId, dealt] of [["start", 4], ["c1_start_hold", 5]]) {
      await openDeskHand(page, lang, nodeId);
      const everyWidth = async (state) => {
        for (const [width, height] of PANES_1080) {
          await page.setViewportSize({ width, height });
          const table = await measureDeskTable(page);
          const where = `${nodeId} (${lang}) ${state} @ ${width}x${height}`;
          expect(table.cards, `${where}: the hand dealt`).toBe(dealt);
          expect(table.panes, `${where}: two panes`).toBe(2);
          expect(table.handColumns, `${where}: the hand's columns`).toBe(2);
          expect(table.lastCard, `${where}: the last card ends ${table.lastCard - table.bar}px under the bar`).toBeLessThanOrEqual(table.bar);
          expect(table.scrollY, `${where}: the page scrolls`).toBeLessThanOrEqual(0);
          expect(table.scrollX, `${where}: the page scrolls sideways`).toBeLessThanOrEqual(0);
          expect(table.widest, `${where}: wider than the screen`).toBeLessThanOrEqual(1);
          expect(table.spill, `${where}: a card's words end ${table.spill}px under its own edge`).toBeLessThanOrEqual(0);
          expect(table.portraitOnScreen, `${where}: the portrait is on the screen`).toBe(true);
          // A hand of four, open, is what it was: two rows cut from the screen's height (219px at 768px).
          if (dealt === 4 && state === "open") {
            const rows = await page.locator(".choices .choice").evaluateAll((cards) => cards.map((card) => Math.round(card.getBoundingClientRect().height)));
            expect(rows, `${where}: the rows of a hand of four`).toEqual([219, 219, 219, 219]);
          }
        }
      };
      await everyWidth("open");
      const cards = page.locator(".choices .choice:not(.gx-card-wild):not([aria-disabled='true'])");
      const count = await cards.count();
      for (let index = 0; index < count; index += 1) {
        await page.setViewportSize({ width: 1080, height: 768 });
        const card = cards.nth(index);
        await card.click();
        await card.locator(".gx-card-preview").waitFor();
        await everyWidth(`card ${index + 1} staked`);
      }
    }
  });
}

// One pixel past either edge: at 1240px wide the hand of five keeps its three columns, and under 760px tall (three
// rows of English cards ended under the bar at 1080x700) it is a low window's ledger column (styles/app/pc-low.css).
test("a hand of five keeps three columns at 1240px wide, and under 760px tall it is a low window's", async ({ page }) => {
  await page.setViewportSize({ width: 1080, height: 768 });
  await openDeskHand(page, "ko", "c1_start_hold");
  const columns = async (width, height) => {
    await page.setViewportSize({ width, height });
    return page.locator(".gx-hand").evaluate((hand) => getComputedStyle(hand).gridTemplateColumns.split(" ").length);
  };
  expect(await columns(1080, 768), "1080x768").toBe(2);
  expect(await columns(1239, 760), "1239x760").toBe(2);
  expect(await columns(1240, 768), "1240x768").toBe(3);
  expect(await columns(1080, 759), "1080x759 (a low window: the ledger's column)").toBe(1);
  expect(await columns(1093, 614), "1093x614 (a low window: the ledger's column)").toBe(1);
});

// A low desk window (Q-판낮은창, 2026-12-07; styles/app/pc-low.css): under 760px tall, from 1080px to 1239px wide and
// from 1024px with a mouse. At 1093x614 (a 1366x768 laptop at 125%) a hand of five was three columns of 172px cards
// in two fixed rows: a card's words ran up to 182px out under its edge, the read pane was taller than its room and
// the stances' row lay under the action bar while the page scrolled. A hand of five or six is a ledger's column
// here (one card a line), a smaller hand keeps its columns with rows that grow, and the read pane's heights are a
// step each. Held for hands of four and five, open and with each card staked, in the three languages.
const LOW_WINDOWS = [[1093, 614], [1080, 700], [1050, 700], [1024, 700], [1239, 759]];

async function expectLowHandAtEverySize(page, name, dealt, sizes) {
  const everySize = async (state) => {
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      const table = await measureDeskTable(page);
      const where = `${name} ${state} @ ${width}x${height}`;
      expect(table.cards, `${where}: the hand dealt`).toBe(dealt);
      expect(table.panes, `${where}: two panes`).toBe(2);
      expect(table.handColumns, `${where}: the hand's columns`).toBe(dealt > 4 ? 1 : 2);
      expect(table.lastCard, `${where}: the last card ends ${table.lastCard - table.bar}px under the bar`).toBeLessThanOrEqual(table.bar);
      expect(table.scrollY, `${where}: the page scrolls`).toBeLessThanOrEqual(0);
      expect(table.scrollX, `${where}: the page scrolls sideways`).toBeLessThanOrEqual(0);
      expect(table.widest, `${where}: wider than the screen`).toBeLessThanOrEqual(1);
      expect(table.spill, `${where}: a card's words end ${table.spill}px under its own edge`).toBeLessThanOrEqual(0);
      expect(table.portrait, `${where}: the portrait is no smaller`).toBeGreaterThanOrEqual(56);
      expect(table.portraitOnScreen, `${where}: the portrait is on the screen`).toBe(true);
      const stances = await page.evaluate(() => Math.round(document.querySelector(".gx-focus-modes").getBoundingClientRect().bottom - document.querySelector(".gx-actions").getBoundingClientRect().top));
      expect(stances, `${where}: the stances' row ends ${stances}px under the bar's top`).toBeLessThanOrEqual(0);
    }
  };
  await everySize("open");
  const cards = page.locator(".choices .choice:not(.gx-card-wild):not([aria-disabled='true'])");
  const count = await cards.count();
  expect(count, `${name}: cards to stake`).toBeGreaterThanOrEqual(dealt - 1);
  for (let index = 0; index < count; index += 1) {
    await page.setViewportSize({ width: sizes[0][0], height: sizes[0][1] });
    const card = cards.nth(index);
    await card.click();
    await card.locator(".gx-card-preview").waitFor();
    await everySize(`card ${index + 1} staked`);
  }
}

for (const lang of ["ko", "en", "ja"]) {
  test(`a low desk window keeps hands of four and five above the bar with a staked card's detail inside its card, the stances above the bar and no scroll (${lang})`, async ({ page, hasTouch }) => {
    test.skip(hasTouch, "1050px is two panes with a mouse only (pointer: fine)");
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 1093, height: 614 });
    for (const [nodeId, dealt] of [["start", 4], ["c1_start_hold", 5]]) {
      await openDeskHand(page, lang, nodeId);
      await expectLowHandAtEverySize(page, `${nodeId} (${lang})`, dealt, LOW_WINDOWS);
    }
  });
}

// A board with a rules line in its read pane (.gx-active-rules, every scene after a case's first; Q-규칙줄판 (1),
// 2026-12-08): the line was 74px to 95px and put the stances' row up to 73px under the bar at 1093x614. In a low
// window it is a phone's line (the way out and the heat bar), and the scene's place and speaker are one line. Held
// with one rule and with three, hands of four and five, open and each card staked, in the three languages.
const RULE_BOARDS = [["one rule", { mutations: ["overclock"] }], ["three rules", OVERCLOCKED_BOARD]];
for (const lang of ["ko", "en", "ja"]) {
  test(`a low desk window keeps a board with its rules line in one screen: hands above the bar, the stances above the bar, no scroll (${lang})`, async ({ page, hasTouch }) => {
    test.skip(hasTouch, "1050px is two panes with a mouse only (pointer: fine)");
    test.setTimeout(360_000);
    for (const [board, schema] of RULE_BOARDS) {
      for (const [nodeId, dealt] of [["start", 4], ["c1_start_hold", 5]]) {
        await page.setViewportSize({ width: 1093, height: 614 });
        await openDeskHand(page, lang, nodeId, { schema });
        await expect(page.getByTestId("active-mutations"), `${nodeId} (${lang}) ${board}: the rules line is on the table`).toBeVisible();
        const line = await page.getByTestId("active-mutations").evaluate((node) => Math.round(node.getBoundingClientRect().height));
        expect(line, `${nodeId} (${lang}) ${board}: the rules line is one line`).toBeLessThanOrEqual(32);
        await expectLowHandAtEverySize(page, `${nodeId} (${lang}) ${board}`, dealt, [[1093, 614], [1080, 700], [1239, 759]]);
      }
    }
  });
}

// HAND and the count of cards are a line each beside the keys from 1080px to 1239px at any height (they broke a
// letter at a time, H A / N D, at 1080x768 to 1239x759 until 2026-12-08; styles/app/tablet-dock.css).
test("from 1080px to 1239px the hand's heading keeps HAND and the count on a line each", async ({ page, hasTouch }) => {
  test.skip(hasTouch, "the heading's keys are a mouse's");
  await page.setViewportSize({ width: 1080, height: 768 });
  await openDeskHand(page, "en", "c1_start_hold");
  for (const [width, height] of [[1080, 768], [1160, 700], [1239, 759], [1093, 614]]) {
    await page.setViewportSize({ width, height });
    const table = await measureDeskTable(page);
    expect(Math.max(...table.headLines), `${width}x${height}: HAND and the count are a line each`).toBe(1);
  }
});

// No written scene deals six (the sixth is the speaker's own card). At 1093x614 six lines of two-line English cards,
// the sixth card's locked line and a staked card's two lines of detail ended 20px under the bar (Q-6장en (1),
// 2026-12-08): a hand of six has its lines touching, no keys over it and 3px over the bar. Held in the three
// languages, with each card staked, at 1093x614 and from 700px tall.
for (const lang of ["ko", "en", "ja"]) {
  test(`a low desk window keeps a hand of six as a ledger's column above the bar (${lang})`, async ({ page, hasTouch }) => {
    test.skip(hasTouch, "1050px is two panes with a mouse only (pointer: fine)");
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 1093, height: 614 });
    await openDeskHand(page, lang, "c1_start_hold", { sixth: true });
    await expectLowHandAtEverySize(page, `six cards (${lang})`, 6, [[1093, 614], [1080, 700], [1239, 759]]);
  });
}

// One pixel past each edge: 760px tall has its two columns of three rows, 1240px wide its three columns, and a
// touch screen under 1080px wide its one column.
test("a hand of five is a ledger's column only in a low window: not at 1093x760, 1240x700 or on a touch screen of 1050px", async ({ page, hasTouch }) => {
  await page.setViewportSize({ width: 1093, height: 614 });
  await openDeskHand(page, "ko", "c1_start_hold");
  const shape = async (width, height) => {
    await page.setViewportSize({ width, height });
    return page.evaluate(() => ({
      panes: getComputedStyle(document.querySelector(".gx-table")).gridTemplateColumns.split(" ").length,
      handColumns: getComputedStyle(document.querySelector(".gx-hand")).gridTemplateColumns.split(" ").length,
    }));
  };
  expect(await shape(1093, 614), "1093x614").toEqual({ panes: 2, handColumns: 1 });
  expect(await shape(1239, 759), "1239x759").toEqual({ panes: 2, handColumns: 1 });
  expect(await shape(1093, 760), "1093x760").toEqual({ panes: 2, handColumns: 2 });
  expect(await shape(1240, 700), "1240x700").toEqual({ panes: 2, handColumns: 3 });
  expect(await shape(1050, 700), "1050x700").toEqual(hasTouch ? { panes: 1, handColumns: 3 } : { panes: 2, handColumns: 1 });
  expect(await shape(1024, 614), "1024x614").toEqual(hasTouch ? { panes: 1, handColumns: 3 } : { panes: 2, handColumns: 1 });
  expect(await shape(1023, 700), "1023x700").toEqual(hasTouch ? { panes: 1, handColumns: 3 } : { panes: 2, handColumns: 1 }); // pc-mid (#879): two panes from 861px with a mouse
});

// A wide, tall monitor (PC 테스트 12-03, 1873x1066; styles/app/pc-wide-3.css): from 1600px by 900px the table is
// 1440px wide, a hand of four or fewer takes more of the height, and the read pane is a step larger. The table's
// rules are held, not eyeballed: one decision on one screen (no scroll), every card above the action bar with
// each card staked in turn, the clock and the wall's band on the screen, and the hand's heading unbroken (HAND and
// the count a line each; a mouse's key line of nine keys is 760px and still takes a second line of the 748px pane).
const WIDE_SCENES = [
  ["prologue01", "p1_ledger", 3],
  ["case01", "start", 4],
  ["case01", "c1_start_hold", 5],
];
for (const [width, height] of [[1873, 1066], [1600, 900]]) {
  test(`a ${width}x${height} monitor has the 1440px table with every hand above the dock, staked too, and no scroll`, async ({ page }) => {
    test.setTimeout(300_000);
    await page.setViewportSize({ width, height });
    for (const [caseId, nodeId, dealt] of WIDE_SCENES) {
      const where = `${nodeId} @ ${width}x${height}`;
      await startDebugNode(page, caseId, nodeId);
      await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
      const table = await page.evaluate(() => {
        const box = (selector) => document.querySelector(selector).getBoundingClientRect();
        const dock = box(".gx-actions");
        const onScreen = (rect) => rect.width > 0 && rect.top >= 0 && rect.bottom <= dock.top && rect.left >= 0 && rect.right <= window.innerWidth;
        return {
          width: Math.round(box(".gx-table").width),
          columns: getComputedStyle(document.querySelector(".gx-table")).gridTemplateColumns.split(" ").length,
          // Each part of the heading against its own type: its line height is `normal`, about 1.2 to 1.5 of the font size.
          headLines: [...document.querySelector(".gx-hand-head").children].map((part) => Math.round(part.getBoundingClientRect().height / (parseFloat(getComputedStyle(part).fontSize) * 1.45))),
          clock: Math.round(box(".gx-clock").width),
          clockOnScreen: onScreen(box(".gx-clock")),
          wallOnScreen: onScreen(box(".gx-gauge-band")),
          label: parseFloat(getComputedStyle(document.querySelector(".gx-card-label")).fontSize),
          scroll: document.documentElement.scrollHeight - window.innerHeight,
        };
      });
      expect(table.width, `${where}: the table's width`).toBe(Math.min(1440, width - 56));
      expect(table.columns, `${where}: two panes`).toBe(2);
      expect(Math.max(...table.headLines.slice(0, 2)), `${where}: HAND and the count of cards are a line each, unbroken`).toBe(1);
      expect(Math.max(...table.headLines), `${where}: the key line is two lines at most`).toBeLessThanOrEqual(2);
      expect(table.clock, `${where}: the clock is no smaller`).toBeGreaterThanOrEqual(72);
      expect(table.clockOnScreen, `${where}: the clock is on the screen`).toBe(true);
      expect(table.wallOnScreen, `${where}: the wall's band is on the screen`).toBe(true);
      expect(table.label, `${where}: the card's words are a step larger`).toBeGreaterThan(18);
      expect(table.scroll, `${where}: the page does not scroll`).toBeLessThanOrEqual(0);
      const open = await measureTable(page);
      expect(open.cards, `${where}: the hand dealt`).toBeGreaterThanOrEqual(dealt);
      expect(open.lastCard, `${where}: the last card ends ${open.lastCard - open.actionsTop}px under the dock`).toBeLessThanOrEqual(open.actionsTop);
      expect(open.widest, `${where}: wider than the screen`).toBeLessThanOrEqual(open.innerWidth + 1);
      for (const row of await measureStakedTable(page)) {
        expect(row.lastCard, `${where}, card ${row.staked} staked: ${row.lastCard - row.actionsTop}px under the dock`).toBeLessThanOrEqual(row.actionsTop);
        expect(row.widest, `${where}, card ${row.staked} staked: wider than the screen`).toBeLessThanOrEqual(row.innerWidth + 1);
      }
      expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight), `${where}: no scroll with a card staked`).toBeLessThanOrEqual(0);
    }
  });
}

// One pixel under either edge, and the laptops: the table they had.
test("under 1600px wide or 900px high the table keeps its 1240px and its type", async ({ page }) => {
  test.setTimeout(180_000);
  for (const [width, height] of [[1599, 900], [1600, 899], [1440, 900], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    await startDebugNode(page, "case01", "start");
    const table = await page.evaluate(() => ({
      width: Math.round(document.querySelector(".gx-table").getBoundingClientRect().width),
      label: parseFloat(getComputedStyle(document.querySelector(".gx-card-label")).fontSize),
      portrait: Math.round(document.querySelector(".gx-portrait").getBoundingClientRect().width),
    }));
    expect(table.width, `${width}x${height}: the table's width`).toBe(Math.min(1240, width - 56));
    expect(table.label, `${width}x${height}: the card's words`).toBe(18);
    expect(table.portrait, `${width}x${height}: the portrait`).toBeLessThanOrEqual(74);
  }
});

// A case's report from 1240px (styles/app/pc-result.css, 2026-12-07, 3안 중 3안): 1560px wide, the way on drawn over the
// interlude in the right half, the header as one band, the score beside the three whys. CSS alone: the markup's order
// and Tab's are the page's own. Under 1240px, and on the season's last report (no way on), nothing of it applies.
const measureReport = () => {
  scrollTo(0, 0);
  const page = document.querySelector(".result-page");
  const box = (selector) => {
    const b = page.querySelector(selector).getBoundingClientRect();
    return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width };
  };
  const kids = [...page.children].filter((node) => node.getBoundingClientRect().height > 0);
  const overlaps = [];
  for (let i = 0; i < kids.length; i += 1) {
    for (let j = i + 1; j < kids.length; j += 1) {
      const a = kids[i].getBoundingClientRect();
      const b = kids[j].getBoundingClientRect();
      if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) overlaps.push(`${kids[i].className} x ${kids[j].className}`);
    }
  }
  const after = (first, second) => Boolean(page.querySelector(first).compareDocumentPosition(page.querySelector(second)) & Node.DOCUMENT_POSITION_FOLLOWING);
  const pageBox = page.getBoundingClientRect();
  return {
    view: { width: document.documentElement.clientWidth, height: innerHeight },
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    page: { left: pageBox.left, right: pageBox.right, width: pageBox.width },
    outcome: box(":scope > .outcome-panel"), interlude: box(":scope > .interlude-panel"), next: box(":scope > .next-case-panel"),
    button: box("[data-testid=next-case-button]"), hero: box(".result-hero"), headline: box(".result-hero h1"), profile: box(".judgment-profile-panel"),
    medal: box(".rank-mark"), score: box(":scope > .rank-panel"), why: box(":scope > .result-why"),
    whys: [...page.querySelectorAll(".result-why-grid article")].map((node) => { const b = node.getBoundingClientRect(); return { left: b.left, top: b.top, bottom: b.bottom }; }),
    overlaps,
    markupOrder: after(":scope > .outcome-panel", ":scope > .interlude-panel") && after(":scope > .interlude-panel", ":scope > .next-case-panel") && after(":scope > .next-case-panel", ".result-hero") && after(":scope > .rank-panel", ":scope > .result-why"),
  };
};
const near = (a, b, what) => expect(Math.abs(a - b), what).toBeLessThanOrEqual(1.5);

function expectWideReport(m, label) {
  expect(m.overflowX, `${label}: no sideways scroll`).toBeLessThanOrEqual(0);
  expect(m.overlaps, `${label}: no panel over another`).toEqual([]);
  expect(m.markupOrder, `${label}: the markup's order is the page's own`).toBe(true);
  near(m.page.width, Math.min(1560, m.view.width - 2 * m.page.left), `${label}: the page is 1560px or the window`);
  // The way on is on the first screen, whole.
  expect(m.button.top, `${label}: the way on's button is on the first screen`).toBeGreaterThanOrEqual(0);
  expect(m.button.bottom, `${label}: the way on's button is on the first screen`).toBeLessThanOrEqual(m.view.height);
  // Two equal halves: the consequence | the way on over the interlude.
  near(m.outcome.left, m.page.left, `${label}: the consequence at the page's left edge`);
  near(m.next.right, m.page.right, `${label}: the way on at the page's right edge`);
  near(m.interlude.left, m.next.left, `${label}: the right half's left edges`);
  near(m.interlude.right, m.next.right, `${label}: the right half's right edges`);
  near(m.outcome.width, m.next.width, `${label}: two equal halves`);
  expect(m.next.left, `${label}: the way on beside the consequence`).toBeGreaterThan(m.outcome.right);
  near(m.outcome.top, m.next.top, `${label}: the halves start together`);
  near(m.outcome.bottom, m.interlude.bottom, `${label}: the halves end together`);
  expect(m.interlude.top, `${label}: the interlude under the way on`).toBeGreaterThan(m.next.bottom);
  // The header is one band: the headline, the profile, the medal.
  expect(m.hero.top, `${label}: the header under the lead row`).toBeGreaterThan(m.outcome.bottom);
  expect(m.profile.left, `${label}: the profile beside the headline`).toBeGreaterThanOrEqual(m.headline.right - 1);
  expect(m.medal.left, `${label}: the medal after the profile`).toBeGreaterThanOrEqual(m.profile.right - 1);
  expect(m.medal.right, `${label}: the medal inside the header`).toBeLessThanOrEqual(m.hero.right);
  // The score beside the three whys, which stack.
  near(m.score.left, m.page.left, `${label}: the score at the page's left edge`);
  near(m.why.right, m.page.right, `${label}: the whys at the page's right edge`);
  near(m.score.top, m.why.top, `${label}: the score and the whys start together`);
  expect(m.why.left, `${label}: the whys beside the score`).toBeGreaterThan(m.score.right);
  expect(m.whys).toHaveLength(3);
  near(m.whys[0].left, m.whys[2].left, `${label}: the whys in one column`);
  expect(m.whys[1].top, `${label}: the whys stack`).toBeGreaterThanOrEqual(m.whys[0].bottom);
  expect(m.whys[2].top, `${label}: the whys stack`).toBeGreaterThanOrEqual(m.whys[1].bottom);
}

/** The report as it is under 1240px and on the season's last page: one 1240px column at most, every row in the markup's order. */
function expectPlainReport(m, label, { stacked }) {
  expect(m.overflowX, `${label}: no sideways scroll`).toBeLessThanOrEqual(0);
  expect(m.overlaps, `${label}: no panel over another`).toEqual([]);
  expect(m.page.width, `${label}: the page keeps its 1240px`).toBeLessThanOrEqual(1240.5);
  if (stacked) {
    expect(m.interlude.top, `${label}: the interlude under the consequence`).toBeGreaterThanOrEqual(m.outcome.bottom);
    expect(m.next.top, `${label}: the way on under the interlude`).toBeGreaterThanOrEqual(m.interlude.bottom);
  }
  expect(m.profile.top, `${label}: the profile under the headline`).toBeGreaterThanOrEqual(m.headline.bottom);
  expect(m.why.top, `${label}: the whys under the score`).toBeGreaterThanOrEqual(m.score.bottom);
  near(m.why.width, m.score.width, `${label}: the whys as wide as the score`);
}

async function openCaseOneReport(page, lang) {
  if (lang !== "ko") await page.goto(`/?debug=1&lang=${lang}`);
  await startDebugNode(page, "case01", "c1_aftershock", { navigate: lang === "ko" });
  await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
  await completeCurrentCase(page);
  await expect(page.locator(".result-page > .interlude-panel")).toBeVisible();
  await expect(page.getByTestId("next-case-button")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

test("a desk's case report has the way on on the first screen, even columns, and the phone's and tablet's are as they were", async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openCaseOneReport(page, "ko");
  for (const [width, height] of [[1280, 720], [1440, 900], [1873, 1066]]) {
    await page.setViewportSize({ width, height });
    expectWideReport(await page.evaluate(measureReport), `${width}x${height}`);
  }
  // Tab stops in the markup's order: `order` moves the drawing of the lead row, not the page.
  await page.setViewportSize({ width: 1440, height: 900 });
  const stops = await page.evaluate(() => {
    const all = [...document.querySelectorAll(".result-page :is(button, summary, a[href], input, select, textarea)")].filter((node) => node.getClientRects().length > 0 && node.tabIndex >= 0 && !node.disabled);
    all.forEach((node, index) => node.setAttribute("data-tab-stop", String(index)));
    all[0].focus();
    return all.length;
  });
  expect(stops).toBeGreaterThanOrEqual(8);
  const walked = ["0"];
  for (let press = 1; press < stops; press += 1) {
    await page.keyboard.press("Tab");
    walked.push(await page.evaluate(() => document.activeElement?.getAttribute("data-tab-stop") ?? "outside"));
  }
  expect(walked, "Tab walks the report in the markup's order").toEqual(Array.from({ length: stops }, (_, index) => String(index)));
  const nextStop = await page.getByTestId("next-case-button").getAttribute("data-tab-stop");
  const retryStop = await page.locator(".result-why-doors button").getAttribute("data-tab-stop");
  expect(Number(nextStop), "the way on before the whys' retry").toBeLessThan(Number(retryStop));
  // A tablet and a phone: one column, the consequence, the interlude, the way on, as before.
  for (const [width, height] of [[1024, 768], [390, 844]]) {
    await page.setViewportSize({ width, height });
    expectPlainReport(await page.evaluate(measureReport), `${width}x${height}`, { stacked: true });
    expect(await page.locator(".result-page > .result-hero").evaluate((node) => getComputedStyle(node).order), `${width}x${height}: nothing is reordered`).toBe("0");
  }
});

for (const lang of ["en", "ja"]) {
  test(`a desk's case report keeps the way on on the first screen in ${lang} (1440x900)`, async ({ page }) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await openCaseOneReport(page, lang);
    expectWideReport(await page.evaluate(measureReport), `${lang} 1440x900`);
  });
}

test("the season's last report, which has no way on, is the one 1240px column it was on a desk", async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1873, height: 1066 });
  await startDebugNode(page, "final", "f_aftershock");
  await page.addStyleTag({ content: ".debug-overlay { display: none !important; }" });
  await completeCurrentCase(page);
  const ending = page.locator(".ending-sequence");
  await expect(ending).toBeVisible({ timeout: TRANSITION_TIMEOUT_MS });
  for (let twist = 0; twist < 3; twist += 1) {
    await expect(ending).toHaveClass(/ending-step-0/);
    await ending.locator("button").click();
  }
  await expect(page.locator(".ending-step-1")).toBeVisible();
  await page.getByTestId("ending-next").click();
  await page.locator(".ending-step-2 textarea").fill("다음 사람에게.");
  await page.locator(".ending-step-2 button").click();
  await expect(page.locator(".ending-step-3")).toBeVisible();
  await expect(page.locator(".result-page")).not.toHaveClass(/final-report-locked/);
  await expect(page.locator(".result-page > .next-case-panel")).toHaveCount(0);
  const m = await page.evaluate(() => {
    const page = document.querySelector(".result-page");
    const box = (selector) => page.querySelector(selector).getBoundingClientRect();
    const [score, why, headline, profile] = [":scope > .rank-panel", ":scope > .result-why", ".result-hero h1", ".judgment-profile-panel"].map(box);
    const whys = [...page.querySelectorAll(".result-why-grid article")].map((node) => node.getBoundingClientRect().top);
    return {
      width: page.getBoundingClientRect().width, overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      whyUnderScore: why.top >= score.bottom, whyAsWide: Math.abs(why.width - score.width) <= 1.5, profileUnderHeadline: profile.top >= headline.bottom,
      whysInARow: whys.length === 3 && Math.abs(whys[0] - whys[2]) <= 1.5,
      orders: [...page.children].map((node) => getComputedStyle(node).order).filter((order) => order !== "0"),
    };
  });
  expect(m).toEqual({ width: 1240, overflowX: 0, whyUnderScore: true, whyAsWide: true, profileUnderHeadline: true, whysInARow: true, orders: [] });
});
