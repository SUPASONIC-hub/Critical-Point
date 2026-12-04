import { BACKEND_ORIGIN, expect, test } from "./helpers/network.js";

import { ACCESSIBILITY_SETTINGS_KEY, BOARD_POST_MAX_LENGTH, BOARD_WRITER_ID_KEY, PLAYER_NAME_MAX_LENGTH } from "../src/appConfig.js";
import { TEST_STORAGE_KEYS } from "./helpers/storage.js";
import { completeCurrentCase, startDebugNode } from "./helpers/gameFlow.js";

/**
 * The two screens that show what other players sent: the 참가자 게시판 and the
 * ranking. Neither had a browser test of its own -- the board none at all.
 */

const SUPABASE = BACKEND_ORIGIN;

async function useMockSupabase(page) {
  await page.addInitScript((url) => {
    localStorage.setItem("critical-point-telemetry-url", url);
    localStorage.setItem("critical-point-telemetry-key", "anon");
  }, SUPABASE);
}

const json = (body, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });

/**
 * The board counts seconds -- three before a first post, thirty between two.
 * The page's clock is moved past each wait by hand and never held still: the
 * screens do not mount on a stopped clock, and a wait that is only ever
 * lengthened cannot be lost to a busy machine.
 */
async function openBoard(page) {
  await page.goto("/");
  await page.getByRole("button", { name: "게시판" }).first().click();
  await expect(page.locator(".board-page")).toBeVisible();
}

/**
 * 글 남기기 while a press cannot do anything: blocked, not disabled. It stays in
 * the tab order and is described by the line that says why, where a `disabled`
 * button was skipped by Tab with the reason left unsaid.
 */
async function expectBlockedAndExplained(page, reason) {
  const submit = page.getByRole("button", { name: "글 남기기" });
  await expect(submit).toHaveAttribute("aria-disabled", "true");
  await expect(submit).toHaveJSProperty("disabled", false);
  await expect(submit).toHaveAttribute("aria-describedby", "board-post-status");
  await submit.focus();
  await expect(submit, "a keyboard can still reach it").toBeFocused();
  await expect(page.locator("#board-post-status")).toContainText(reason);
}

test("the board takes a post, says so aloud, and files it under its own id", async ({ page }) => {
  const posts = [{ id: 1, nickname: "먼저 온 사람", body: "끝까지 가 보세요.", created_at: "2026-09-27T09:00:00Z" }];
  const written = [];
  // Playwright tries the most recently added route first, so the catch-all goes in first.
  await page.route(`${SUPABASE}/**`, (route) => route.fulfill(json([])));
  await page.route(`${SUPABASE}/rest/v1/board_posts**`, async (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON();
      written.push(body);
      posts.unshift({ id: posts.length + 1, nickname: body.nickname, body: body.body, created_at: new Date().toISOString() });
      await route.fulfill({ status: 201, body: "" });
      return;
    }
    await route.fulfill(json(posts));
  });
  await useMockSupabase(page);
  await page.clock.install();
  await openBoard(page);

  await expect(page.getByRole("heading", { level: 1, name: "남겨두고 가는 말" })).toBeFocused();
  await expect(page.locator(".board-post")).toHaveCount(1);
  const status = page.getByTestId("board-post-status");
  await expect(status).toHaveAttribute("role", "status");

  await page.getByPlaceholder("게시판에 보일 이름").fill("분석관 김");
  await page.getByPlaceholder(/사건을 지나며/).fill("310억이 아직도 생각납니다.");
  await page.clock.runFor(4_000);
  await page.getByRole("button", { name: "글 남기기" }).click();
  await expect(status).toHaveText("글을 올렸습니다.");
  await expect(page.locator(".board-post")).toHaveCount(2);
  expect(written).toHaveLength(1);
  expect(written[0].body).toBe("310억이 아직도 생각납니다.");

  // The board publishes a name, so it is filed under the board's own id and
  // not the one telemetry and the ranking use.
  const boardWriter = await page.evaluate((key) => localStorage.getItem(key), BOARD_WRITER_ID_KEY);
  expect(boardWriter).toMatch(/^.{8,128}$/);
  expect(written[0].session_id).toBe(boardWriter);

  // A link is refused before it reaches the network, particle attached or not.
  await page.clock.runFor(31_000);
  await page.getByPlaceholder(/사건을 지나며/).fill("후기는 spam.com으로 오세요");
  await page.getByRole("button", { name: "글 남기기" }).click();
  await expect(status).toContainText("링크가 들어간 글은 올릴 수 없습니다");
  expect(written).toHaveLength(1);
});

// The server takes the same words from the same device again for six hours and
// stores nothing. The page remembered its posts only until it was reloaded.
test("the same words posted again after a reload are not sent, and the person is told", async ({ page }) => {
  const written = [];
  await page.route(`${SUPABASE}/**`, (route) => route.fulfill(json([])));
  await page.route(`${SUPABASE}/rest/v1/board_posts**`, async (route) => {
    if (route.request().method() !== "POST") return route.fulfill(json([]));
    written.push(route.request().postDataJSON());
    return route.fulfill({ status: 201, body: "" });
  });
  await useMockSupabase(page);
  await page.clock.install();
  await openBoard(page);
  const status = page.getByTestId("board-post-status");
  await page.getByPlaceholder("게시판에 보일 이름").fill("분석관 김");
  await page.getByPlaceholder(/사건을 지나며/).fill("끝까지 왔습니다.");
  await page.clock.runFor(4_000);
  await page.getByRole("button", { name: "글 남기기" }).click();
  await expect(status).toHaveText("글을 올렸습니다.");
  expect(written).toHaveLength(1);

  await page.reload();
  await page.getByRole("button", { name: "게시판" }).first().click();
  await expect(page.locator(".board-page")).toBeVisible();
  await expect(page.getByPlaceholder("게시판에 보일 이름")).toHaveValue("분석관 김");
  await page.getByPlaceholder(/사건을 지나며/).fill("끝까지 왔습니다.");
  await page.clock.runFor(4_000);
  await page.getByRole("button", { name: "글 남기기" }).click();
  await expect(page.getByTestId("board-post-status")).toContainText("같은 글을 이미 올렸습니다");
  await expect(page.getByPlaceholder(/사건을 지나며/), "the words are still in the box").toHaveValue("끝까지 왔습니다.");
  expect(written, "nothing was sent to be dropped").toHaveLength(1);

  // Other words from the same device go up.
  await page.getByPlaceholder(/사건을 지나며/).fill("다른 말도 남깁니다.");
  await page.clock.runFor(31_000);
  await page.getByRole("button", { name: "글 남기기" }).click();
  await expect(page.getByTestId("board-post-status")).toHaveText("글을 올렸습니다.");
  expect(written).toHaveLength(2);
});

// Every post has a report button (store UGC rules). It names the post it is
// about, asks for one of four reasons, sends the post id, the reason and the
// board's own writer id -- nothing typed -- and stays reachable afterwards,
// saying the report is in. A refusal the server raises is told in Korean.
test("a post can be reported with a reason, once, and the answer is said aloud", async ({ page }) => {
  const posts = [
    { id: 7, nickname: "먼저 온 사람", body: "끝까지 가 보세요.", created_at: "2026-09-27T09:00:00Z" },
    { id: 6, nickname: "내려간 사람", body: "이미 내려간 글입니다.", created_at: "2026-09-26T09:00:00Z" },
  ];
  const reports = [];
  await page.route(`${SUPABASE}/**`, (route) => route.fulfill(json([])));
  await page.route(`${SUPABASE}/rest/v1/board_posts**`, (route) => route.fulfill(json(posts)));
  await page.route(`${SUPABASE}/rest/v1/board_reports**`, async (route) => {
    const body = route.request().postDataJSON();
    reports.push(body);
    if (body.post_id === 6) return route.fulfill(json({ code: "P0001", message: "board report names no visible post" }, 400));
    return route.fulfill({ status: 201, body: "" });
  });
  await useMockSupabase(page);
  await openBoard(page);
  await expect(page.locator(".board-post")).toHaveCount(2);

  const toggle = page.getByRole("button", { name: "먼저 온 사람님의 글 신고" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  const form = page.getByTestId("board-report-form");
  await expect(form).toBeVisible();
  await expect(page.getByRole("group", { name: "이 글을 신고하는 이유" })).toHaveAttribute("data-testid", "board-report-form");
  // A press with no reason is answered, not sent.
  await form.getByRole("button", { name: "신고 보내기" }).click();
  await expect(page.getByTestId("board-report-status")).toHaveText("신고 사유를 하나 골라 주세요.");
  expect(reports).toHaveLength(0);

  await form.getByRole("radio", { name: "광고·도배" }).check();
  await form.getByRole("button", { name: "신고 보내기" }).click();
  await expect(page.getByTestId("board-report-status")).toContainText("신고를 받았습니다");
  await expect(form).toHaveCount(0);
  expect(reports).toHaveLength(1);
  const writerId = await page.evaluate((key) => localStorage.getItem(key), BOARD_WRITER_ID_KEY);
  expect(Object.keys(reports[0]).sort()).toEqual(["event_id", "post_id", "reason", "session_id"]);
  expect(reports[0]).toMatchObject({ post_id: 7, reason: "spam", session_id: writerId });

  // Reported: still reachable, blocked, and saying so. A second press sends nothing.
  const done = page.getByRole("button", { name: "먼저 온 사람님의 글을 신고했습니다" });
  await expect(done).toHaveAttribute("aria-disabled", "true");
  await done.focus();
  await expect(done).toBeFocused();
  // Playwright will not click an aria-disabled button; the press is the event.
  await done.dispatchEvent("click");
  await expect(page.getByTestId("board-report-form")).toHaveCount(0);
  expect(reports).toHaveLength(1);

  // A post the server says is already down is told so, in Korean.
  await page.getByRole("button", { name: "내려간 사람님의 글 신고" }).click();
  await page.getByTestId("board-report-form").getByRole("radio", { name: "그 밖의 문제" }).check();
  await page.getByTestId("board-report-form").getByRole("button", { name: "신고 보내기" }).click();
  await expect(page.getByTestId("board-report-status")).toHaveText("이미 내려간 글입니다. 신고하지 않아도 됩니다.");

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, "the report form does not widen the page").toBeLessThanOrEqual(1);
});

/** A board that takes every post and keeps what it was sent. */
async function boardThatTakesPosts(page) {
  const written = [];
  await page.route(`${SUPABASE}/**`, (route) => route.fulfill(json([])));
  await page.route(`${SUPABASE}/rest/v1/board_posts**`, async (route) => {
    if (route.request().method() !== "POST") return route.fulfill(json([]));
    written.push(route.request().postDataJSON());
    return route.fulfill({ status: 201, body: "" });
  });
  await useMockSupabase(page);
  return written;
}

// The server takes one post per thirty seconds from a device. A second post
// inside them is stopped on the page, with the seconds left, and keeps its words.
test("a second post inside thirty seconds is refused with the wait, and goes up after it", async ({ page }) => {
  const written = await boardThatTakesPosts(page);
  await page.clock.install();
  await openBoard(page);
  const status = page.getByTestId("board-post-status");
  const body = page.getByPlaceholder(/사건을 지나며/);
  const submit = page.getByRole("button", { name: "글 남기기" });
  await page.getByPlaceholder("게시판에 보일 이름").fill("분석관 김");
  await body.fill("첫 번째 글입니다.");
  await page.clock.runFor(4_000);
  await submit.click();
  await expect(status).toHaveText("글을 올렸습니다.");
  expect(written).toHaveLength(1);

  await body.fill("두 번째 글입니다.");
  await page.clock.runFor(10_000);
  await submit.click();
  await expect(status).toContainText("글은 30초에 한 번만 올릴 수 있습니다");
  // Ten of the thirty seconds have gone, so about twenty are named.
  const waitSeconds = Number((await status.textContent()).match(/(\d+)초 뒤에/)?.[1]);
  expect(waitSeconds).toBeGreaterThanOrEqual(15);
  expect(waitSeconds).toBeLessThanOrEqual(20);
  await expect(body, "the refused words stay in the box").toHaveValue("두 번째 글입니다.");
  expect(written, "nothing was sent inside the wait").toHaveLength(1);

  await page.clock.runFor(21_000);
  await submit.click();
  await expect(status).toHaveText("글을 올렸습니다.");
  expect(written).toHaveLength(2);
  expect(written[1].body).toBe("두 번째 글입니다.");
});

// The limits the trigger holds: a name of 24, a post of 300. The fields stop
// there, the counters say so, and what is sent is inside both.
test("the name stops at 24 characters and the post at 300, and that is what is sent", async ({ page }) => {
  const written = await boardThatTakesPosts(page);
  await page.clock.install();
  await openBoard(page);
  const name = page.getByPlaceholder("게시판에 보일 이름");
  const body = page.getByPlaceholder(/사건을 지나며/);
  await expect(name).toHaveAttribute("maxlength", String(PLAYER_NAME_MAX_LENGTH));
  await expect(body).toHaveAttribute("maxlength", String(BOARD_POST_MAX_LENGTH));

  // fill() sets the value without the browser's own maxlength, which only
  // stops typing: what holds a pasted or scripted value is the page's code.
  await name.fill("가".repeat(PLAYER_NAME_MAX_LENGTH + 10));
  await body.fill("나".repeat(BOARD_POST_MAX_LENGTH + 50));
  await expect(name).toHaveValue("가".repeat(PLAYER_NAME_MAX_LENGTH));
  await expect(body).toHaveValue("나".repeat(BOARD_POST_MAX_LENGTH));
  await expect(page.locator("#board-nickname-count")).toContainText(`${PLAYER_NAME_MAX_LENGTH}/${PLAYER_NAME_MAX_LENGTH}자`);
  await expect(page.locator("#board-body-count")).toHaveText(`${BOARD_POST_MAX_LENGTH}/${BOARD_POST_MAX_LENGTH}자`);

  await page.clock.runFor(4_000);
  await page.getByRole("button", { name: "글 남기기" }).click();
  await expect(page.getByTestId("board-post-status")).toHaveText("글을 올렸습니다.");
  expect(written).toHaveLength(1);
  expect(written[0].nickname).toHaveLength(PLAYER_NAME_MAX_LENGTH);
  expect(written[0].body).toHaveLength(BOARD_POST_MAX_LENGTH);
});

test("a second person's identical post is told it did not go up", async ({ page }) => {
  await page.route(`${SUPABASE}/**`, (route) => route.fulfill(json([])));
  await page.route(`${SUPABASE}/rest/v1/board_posts**`, async (route) => {
    if (route.request().method() !== "POST") return route.fulfill(json([]));
    return route.fulfill(json({ code: "P0001", message: "board post repeats a recent post", details: null, hint: null }, 400));
  });
  await useMockSupabase(page);
  await page.clock.install();
  await openBoard(page);
  await page.getByPlaceholder("게시판에 보일 이름").fill("교실 둘");
  await page.getByPlaceholder(/사건을 지나며/).fill("재밌어요");
  await page.clock.runFor(4_000);
  await page.getByRole("button", { name: "글 남기기" }).click();
  await expect(page.getByTestId("board-post-status")).toContainText("같은 글이 조금 전에 올라와 있습니다");
  await expect(page.getByPlaceholder(/사건을 지나며/)).toHaveValue("재밌어요");
});

test("a board that cannot be reached says so, closes the composer, and can be tried again", async ({ page }) => {
  let reachable = false;
  await page.route(`${SUPABASE}/**`, (route) => route.fulfill(json([])));
  await page.route(`${SUPABASE}/rest/v1/board_posts**`, (route) =>
    reachable
      ? route.fulfill(json([{ id: 7, nickname: "돌아온 사람", body: "다시 열렸네요.", created_at: "2026-09-27T09:00:00Z" }]))
      : route.fulfill(json({ message: "upstream unavailable" }, 503)),
  );
  await useMockSupabase(page);
  await openBoard(page);

  await expect(page.locator(".board-status-bar")).toContainText("BOARD OFFLINE");
  await expect(page.getByTestId("board-list-state")).toHaveText("글을 불러오지 못했습니다.");
  await expect(page.getByTestId("board-list-state")).not.toContainText("첫 글을 남겨보세요");
  await expect(page.getByPlaceholder("게시판에 보일 이름")).toBeDisabled();
  await expect(page.getByPlaceholder(/사건을 지나며/)).toBeDisabled();
  await expectBlockedAndExplained(page, "연결된 뒤에");
  // Pressed anyway, it sends nothing and says nothing new.
  await page.getByRole("button", { name: "글 남기기" }).click({ force: true });
  await expect(page.getByTestId("board-post-status")).toContainText("연결된 뒤에");

  reachable = true;
  await page.getByTestId("board-retry").click();
  await expect(page.locator(".board-post")).toHaveCount(1);
  await expect(page.locator(".board-status-bar")).toContainText("REMOTE BOARD");
  await expect(page.getByPlaceholder(/사건을 지나며/)).toBeEnabled();
  await expect(page.getByRole("button", { name: "글 남기기" }), "a board that answered takes a press").not.toHaveAttribute("aria-disabled");
  await expect(page.getByTestId("board-retry")).toHaveCount(0);
});

test("a deployment with no server says the board is not connected", async ({ page }) => {
  await openBoard(page);
  await expect(page.getByTestId("board-list-state")).toHaveText("지금은 게시판에 연결되어 있지 않습니다.");
  await expectBlockedAndExplained(page, "연결된 뒤에");
});

/**
 * N33: 「이번 주 질문」 is pinned over the composer in a week that has one
 * (src/boardQuestions.js), on the week's rule's clock; the pinned test week
 * (January) has none, which every other test here already plays.
 */
test("a week with a question pins ours over the composer, and the test week has none", async ({ page }) => {
  await openBoard(page);
  await expect(page.locator(".board-composer")).toBeVisible();
  await expect(page.getByTestId("board-week-question")).toHaveCount(0);

  await page.addInitScript((ms) => {
    globalThis.__weeklyRuleClock = ms;
  }, Date.parse("2026-11-24T12:00:00+09:00"));
  await openBoard(page);
  const question = page.getByTestId("board-week-question");
  await expect(question).toBeVisible();
  await expect(question).toContainText("이번 주 질문 · 우리가 묻습니다");
  await expect(question).toContainText("벽 바로 앞에서 손을 멈춘 적이 있나요?");
  const order = await page.evaluate(() => {
    const pinned = document.querySelector("[data-testid=board-week-question]");
    const composer = document.querySelector(".board-composer");
    return Boolean(pinned.compareDocumentPosition(composer) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  expect(order, "the question sits above the composer").toBe(true);
});

/**
 * 「만든 사람 공지」: the makers' one notice (board_notice, written only by
 * the two makers' admin RPCs; check:grants holds that a stranger is refused).
 * It is pinned over the week's question and the composer, outside the posts,
 * in the page's language or else Korean, and no notice draws nothing.
 */
const NOTICE = {
  body_ko: "우리가 알립니다.\n이번 주에는 새 사건이 열립니다.",
  body_en: "A word from us: a new case opens this week.",
  body_ja: null,
  posted_at: "2026-11-26T01:00:00Z",
  expires_at: null,
};

async function openBoardIn(page, lang) {
  await page.goto(lang === "ko" ? "/" : `/?lang=${lang}`);
  await page.locator(".intro-board-button").first().click();
  await expect(page.locator(".board-page")).toBeVisible();
}

test("the makers' notice is pinned over the board in the page's language, Korean where it has none", async ({ page }) => {
  // Three page loads, two of them with a language's dictionary: a cold dev server needs the time.
  test.setTimeout(120_000);
  // A 360px phone: the notice wraps and the page never scrolls sideways.
  await page.setViewportSize({ width: 360, height: 740 });
  const asked = [];
  await page.route(`${SUPABASE}/**`, (route) => route.fulfill(json([])));
  await page.route(`${SUPABASE}/rest/v1/board_posts**`, (route) =>
    route.fulfill(json([{ id: 1, nickname: "만든 사람 공지", body: "공지처럼 보이고 싶은 글", created_at: "2026-11-25T09:00:00Z" }])),
  );
  await page.route(`${SUPABASE}/rest/v1/board_notice**`, (route) => {
    asked.push(new URL(route.request().url()).searchParams.get("select"));
    return route.fulfill(json([NOTICE]));
  });
  await useMockSupabase(page);

  for (const [lang, label, text, textLang] of [
    ["ko", "만든 사람 공지", "이번 주에는 새 사건이 열립니다.", "ko"],
    ["en", "From the makers", "A word from us: a new case opens this week.", "en"],
    ["ja", "制作者からのお知らせ", "이번 주에는 새 사건이 열립니다.", "ko"],
  ]) {
    await openBoardIn(page, lang);
    const notice = page.getByRole("region", { name: label });
    await expect(notice, `${lang}: the notice is a named region`).toBeVisible();
    await expect(notice).toHaveAttribute("data-testid", "board-makers-notice");
    await expect(notice).toContainText("FROM THE MAKERS");
    await expect(page.getByTestId("board-makers-notice-text")).toContainText(text);
    await expect(page.getByTestId("board-makers-notice-text")).toHaveAttribute("lang", textLang);
    // Pinned: over the composer and the posts, and not one of them.
    const placed = await page.evaluate(() => {
      const pinned = document.querySelector("[data-testid=board-makers-notice]");
      const composer = document.querySelector(".board-composer");
      return {
        above: Boolean(pinned.compareDocumentPosition(composer) & Node.DOCUMENT_POSITION_FOLLOWING),
        inList: Boolean(pinned.closest(".board-list-panel")),
        reportable: pinned.querySelectorAll("[data-testid=board-report-toggle]").length,
        wide: document.documentElement.scrollWidth <= window.innerWidth,
      };
    });
    expect(placed, `${lang}: pinned above the composer, outside the posts, no report button, no sideways scroll`).toEqual({ above: true, inList: false, reportable: 0, wide: true });
    // The post that calls itself 「만든 사람 공지」 stays a post.
    await expect(page.locator(".board-post").first()).toContainText("공지처럼 보이고 싶은 글");
  }
  expect(asked.every((select) => select === "body_ko,body_en,body_ja,posted_at,expires_at"), `the board asks for the words and times only: ${asked.join(" | ")}`).toBe(true);
});

test("no notice, or one the board cannot reach, draws nothing", async ({ page }) => {
  // Three page loads.
  test.setTimeout(120_000);
  await page.route(`${SUPABASE}/**`, (route) => route.fulfill(json([])));
  await useMockSupabase(page);
  // Each time, the answer has come and been read before "nothing" is believed.
  const openAndAnswer = async () => {
    const answered = page.waitForResponse((response) => response.url().includes("/rest/v1/board_notice"));
    await openBoard(page);
    await answered;
    await expect(page.locator(".board-composer")).toBeVisible();
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect(page.getByTestId("board-makers-notice")).toHaveCount(0);
  };
  await openAndAnswer();

  await page.route(`${SUPABASE}/rest/v1/board_notice**`, (route) => route.fulfill(json({ message: "boom" }, 500)));
  await openAndAnswer();

  // An ended notice the page still receives is none as well.
  await page.route(`${SUPABASE}/rest/v1/board_notice**`, (route) => route.fulfill(json([{ ...NOTICE, expires_at: "2000-01-01T00:00:00Z" }])));
  await openAndAnswer();
});

test("no ranking row can take the ranking screen down", async ({ page }) => {
  const honest = {
    run_tag: "HONEST01",
    player_name: "익명 분석관",
    case_id: "season-final",
    case_title: "SEASON 01 COMPLETE",
    completed_at: "2026-09-27T09:00:00Z",
    score: 71,
    summary: { burstScore: 71, rank: "B", primary: ["curiosity", 90], seasonComplete: true, averageResponseTime: 14, reframeCount: 2 },
  };
  const rows = [
    honest,
    // Each of these put an object where the screen prints text.
    { ...honest, run_tag: "FORGED01", score: 99, summary: { ...honest.summary, burstScore: 99, primary: [{ nested: true }, 1] } },
    { ...honest, run_tag: "FORGED02", score: 98, case_title: { a: 1 }, completed_at: { b: 2 } },
    { ...honest, run_tag: "FORGED03", score: 97, summary: { ...honest.summary, burstScore: 97, averageResponseTime: { c: 3 }, reframeCount: [4], rank: { S: 1 } } },
    { ...honest, run_tag: "FORGED04", score: 96, summary: "[1,2,3]" },
  ];
  await page.route(`${SUPABASE}/**`, (route) => route.fulfill(json([])));
  await page.route(`${SUPABASE}/rest/v1/public_rankings**`, (route) => route.fulfill(json(rows)));
  await useMockSupabase(page);
  await page.goto("/");
  await page.getByRole("button", { name: "랭킹" }).first().click();
  await expect(page.locator(".ranking-page")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await expect(page.locator(".ranking-row")).toHaveCount(rows.length);
  // The rows are a list, and each says its place in words: the drawn "01" is
  // hidden from a screen reader, which used to hear a bare number or nothing.
  const list = page.getByRole("list").filter({ has: page.locator(".ranking-row") });
  await expect(list.getByRole("listitem")).toHaveCount(rows.length);
  for (const [index, row] of (await page.locator(".ranking-row").all()).entries()) {
    await expect(row).toHaveAttribute("role", "listitem");
    // Each row says its place once, in its own sr-only line (ranking-place);
    // a season-complete badge says its record's name in another (2026-11-03).
    const place = row.getByTestId("ranking-place");
    await expect(place).toHaveCount(1);
    await expect(place).toHaveClass("sr-only");
    await expect(place).toHaveText(`${index + 1}위`);
    await expect(row.locator(".ranking-position")).toHaveAttribute("aria-hidden", "true");
  }
  await expect(page.locator(".ranking-row").first()).toContainText("주요 압박 책임");
  await expect(page.locator(".ranking-row").last()).toContainText("주요 압박 호기심");
  await expect(page.locator(".error-screen")).toHaveCount(0);
  await expect(page.locator(".ranking-page")).not.toContainText("[object Object]");
});

test("a ranking row the server has not checked yet says 「확인 중」, and a checked one does not", async ({ page }) => {
  // public_rankings.rechecked (*_ranking_recheck_seen.sql, 보안 점검 M2): false until the nightly checker reads the run.
  const row = (run_tag, score, rechecked) => ({
    run_tag,
    player_name: "익명 분석관",
    case_id: "season-final",
    case_title: "SEASON 01 COMPLETE",
    completed_at: "2026-11-16T09:00:00Z",
    score,
    summary: { burstScore: score, rank: "A", primary: ["curiosity", 90], seasonComplete: true, averageResponseTime: 12, reframeCount: 1 },
    week: null,
    rechecked,
  });
  const rows = [row("NEWRUN01", 92, false), row("READRUN1", 88, true)];
  await page.route(`${SUPABASE}/**`, (route) => route.fulfill(json([])));
  await page.route(`${SUPABASE}/rest/v1/public_rankings**`, (route) => {
    expect(new URL(route.request().url()).searchParams.get("select")?.split(",")).toContain("rechecked");
    return route.fulfill(json(rows));
  });
  await useMockSupabase(page);
  await page.goto("/");
  await page.getByRole("button", { name: "랭킹" }).first().click();
  await expect(page.locator(".ranking-row")).toHaveCount(2);
  const [unread, read] = await page.locator(".ranking-row").all();
  await expect(unread.getByTestId("ranking-pending-check")).toHaveText("확인 중");
  await expect(unread.getByTestId("ranking-pending-check")).toHaveAttribute("title", /하루에 한 번/);
  await expect(read.getByTestId("ranking-pending-check")).toHaveCount(0);
});

// D2, the hall of fame's 2nd stage: a completed season that stands in it
// carries its place on its row, by run tag, and no other row does.
test("a season in the hall of fame carries its place on the ranking, by run tag", async ({ page }) => {
  const season = (runTag, score) => ({
    run_tag: runTag,
    player_name: "익명 분석관",
    case_id: "season-final",
    case_title: "SEASON 01 COMPLETE",
    completed_at: "2026-11-20T09:00:00Z",
    score,
    summary: { burstScore: score, rank: "A", primary: ["curiosity", 90], seasonComplete: true, averageResponseTime: 14, reframeCount: 2 },
  });
  const asked = [];
  await page.route(`${SUPABASE}/**`, (route) => route.fulfill(json([])));
  await page.route(`${SUPABASE}/rest/v1/public_rankings**`, (route) => route.fulfill(json([season("HALLRUN1", 91), season("HALLRUN2", 85), season("PLAINRUN", 80)])));
  await page.route(`${SUPABASE}/rest/v1/public_hall_of_fame**`, (route) => {
    asked.push(new URL(route.request().url()).search);
    return route.fulfill(json([
      { board: "table-3", place: 1, run_tag: "HALLRUN1", settled_on: null },
      { board: "2026-W47", place: 2, run_tag: "HALLRUN1", settled_on: "2026-12-14" },
      { board: "table-3", place: 2, run_tag: "HALLRUN2", settled_on: null },
      { board: "table-3", place: 3, run_tag: "NOTSHOWN", settled_on: null },
    ]));
  });
  await useMockSupabase(page);
  await page.goto("/");
  await page.getByRole("button", { name: "랭킹" }).first().click();
  await expect(page.locator(".ranking-row")).toHaveCount(3);
  const row = (runTag) => page.locator(".ranking-row", { hasText: `RUN ${runTag}` });
  await expect(row("HALLRUN1").locator(".ranking-hall-badge")).toHaveText(["명예의 전당 · 본 판 1위 (잠정)", "명예의 전당 · 2026-W47 2위"]);
  await expect(row("HALLRUN2").locator(".ranking-hall-badge")).toHaveText(["명예의 전당 · 본 판 2위 (잠정)"]);
  await expect(row("PLAINRUN").locator(".ranking-hall-badge")).toHaveCount(0);
  // The read asks for every board, with its count (N46), and no progress line
  // while every board here has its places.
  expect(asked.length).toBeGreaterThan(0);
  expect(decodeURIComponent(asked[0])).toContain("select=board,place,run_tag,settled_on,checked_seasons");
  expect(decodeURIComponent(asked[0])).not.toContain("place=");
  await expect(page.getByTestId("ranking-hall-progress")).toHaveCount(0);
  // The badge sits inside its row, on a phone too.
  await page.setViewportSize({ width: 360, height: 780 });
  const badge = row("HALLRUN1").locator(".ranking-hall-badge").first();
  const [badgeBox, rowBox] = [await badge.boundingBox(), await row("HALLRUN1").boundingBox()];
  expect(badgeBox.x).toBeGreaterThanOrEqual(rowBox.x);
  expect(badgeBox.x + badgeBox.width).toBeLessThanOrEqual(rowBox.x + rowBox.width + 0.5);
});

// N46: while a board keeps no place yet, the ranking says how far it is from
// its first three, one line a board: the table's own and this week's (the
// e2e build's weekly clock is pinned to 2026-W02); a past week's says nothing.
test("a board with no place yet says how far it is from its first three (N46)", async ({ page }) => {
  await page.route(`${SUPABASE}/**`, (route) => route.fulfill(json([])));
  await page.route(`${SUPABASE}/rest/v1/public_hall_of_fame**`, (route) => route.fulfill(json([
    { board: "table-4", place: null, run_tag: null, settled_on: null, checked_seasons: 3 },
    { board: "2026-W02", place: null, run_tag: null, settled_on: null, checked_seasons: 4 },
    { board: "2026-W01", place: null, run_tag: null, settled_on: null, checked_seasons: 2 },
  ])));
  await useMockSupabase(page);
  await page.goto("/");
  await page.getByRole("button", { name: "랭킹" }).first().click();
  const lines = page.getByTestId("ranking-hall-progress");
  await expect(lines).toHaveText([
    "명예의 전당 · 본 판: 첫 세 자리는 5시즌이 모이면 열립니다 (지금 3/5)",
    "명예의 전당 · 2026-W02: 첫 세 자리는 5시즌이 모이면 열립니다 (지금 4/5)",
  ]);
  // On a phone the line wraps inside the panel.
  await page.setViewportSize({ width: 360, height: 740 });
  const [lineBox, panelBox] = [await lines.first().boundingBox(), await page.locator(".ranking-table-panel").boundingBox()];
  expect(lineBox.x).toBeGreaterThanOrEqual(panelBox.x);
  expect(lineBox.x + lineBox.width).toBeLessThanOrEqual(panelBox.x + panelBox.width + 0.5);
});

/* ------------------------------------------------------------- story mode */

/** A season this device finished, as its own ranking holds it (useChoiceCommit's season row). */
const localSeasonRow = (runId, score, summary = {}) => ({
  local: true,
  run_id: runId,
  session_code: "LOCAL001",
  player_name: runId,
  case_id: "season-final",
  case_title: "SEASON 01 COMPLETE",
  completed_at: "2026-10-10T09:00:00Z",
  score,
  summary: { burstScore: score, rank: "A", primary: ["curiosity", 90], seasonComplete: true, averageResponseTime: 14, reframeCount: 2, ...summary },
});

// A story season is kept on this device's ranking, and says what it was: its
// wall stood far off, so its score is not one to read against the others.
test("this device's story season is on its ranking with the mark, and no other row has it", async ({ page }) => {
  const rows = [
    localSeasonRow("STORYRUN", 88, { assistStory: true, assistTime: 2 }),
    localSeasonRow("SLOWRUN", 77, { assistTime: 1.5 }),
    localSeasonRow("PLAINRUN", 66),
  ];
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: TEST_STORAGE_KEYS.localRanking, value: JSON.stringify(rows) });
  // The device's setting is on, and marks nothing: the mark is the row's.
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: ACCESSIBILITY_SETTINGS_KEY, value: JSON.stringify({ storyMode: true }) });
  await page.goto("/");
  await page.getByRole("button", { name: "랭킹" }).first().click();
  await expect(page.locator(".ranking-row")).toHaveCount(rows.length);
  const row = (name) => page.locator(".ranking-row", { hasText: name });
  await expect(row("STORYRUN").locator(".ranking-assist")).toHaveText(["테이블 시간 ×2", "스토리 모드"]);
  await expect(row("SLOWRUN").locator(".ranking-assist")).toHaveText(["테이블 시간 ×1.5"]);
  await expect(row("PLAINRUN").locator(".ranking-assist")).toHaveCount(0);
  await expect(page.locator(".ranking-page").getByText("스토리 모드", { exact: true })).toHaveCount(1);
  // The mark is on the screen, inside its row, on a desktop and on a phone.
  const mark = row("STORYRUN").locator(".ranking-assist").last();
  await mark.scrollIntoViewIfNeeded();
  await expect(mark).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

/**
 * Closes the finale of a season from its last scene, with the backend on and
 * the consent box as it starts (ticked), and returns the rows the page posted.
 * The debug jump to the finale counts every case before it as closed, so this
 * close is the season's.
 */
async function closeSeasonAndCollectRows(page) {
  const posted = [];
  await page.route(`${SUPABASE}/**`, (route) => route.fulfill(json([])));
  await page.route(`${SUPABASE}/rest/v1/playtest_sessions**`, async (route) => {
    if (route.request().method() === "POST") posted.push(...[route.request().postDataJSON()].flat());
    await route.fulfill({ status: 201, contentType: "application/json", body: "" });
  });
  await useMockSupabase(page);
  await startDebugNode(page, "final", "f_aftershock");
  await completeCurrentCase(page);
  await expect(page.locator(".ending-sequence")).toBeVisible();
  return posted;
}

// D2 1안 (12-02): the season's last report says how far the hall of fame's
// board is from its first three, read off the public view, and how many of
// the season's case stamps this device holds.
test("the season's last report carries the hall of fame's line and this device's stamp total", async ({ page }) => {
  test.setTimeout(120_000);
  await page.route(`${SUPABASE}/**`, (route) => route.fulfill(json([])));
  await page.route(`${SUPABASE}/rest/v1/public_hall_of_fame**`, (route) => route.fulfill(json([{ board: "table-19", place: null, run_tag: null, settled_on: null, checked_seasons: 3 }])));
  await useMockSupabase(page);
  await startDebugNode(page, "final", "f_aftershock");
  await completeCurrentCase(page);
  await expect(page.getByTestId("season-hall-line")).toHaveText("명예의 전당 · 본 판: 첫 세 자리는 5시즌이 모이면 열립니다 (지금 3/5)");
  await expect(page.getByTestId("season-stamp-total")).toHaveText(/^이 기기의 사건 도장 \d+ \/ 165$/);
});

const readLocalRanking = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "[]"), TEST_STORAGE_KEYS.localRanking);
const readQueue = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "null")?.pendingTelemetry ?? [], TEST_STORAGE_KEYS.save);

test("a season closed at the table is sent to the public ranking", async ({ page }) => {
  test.setTimeout(120_000);
  const posted = await closeSeasonAndCollectRows(page);
  await expect.poll(() => posted.map((row) => row.case_id), { timeout: 20_000 }).toEqual(expect.arrayContaining(["final", "season-final"]));
  expect(posted.find((row) => row.case_id === "season-final").summary.assistStory).toBeUndefined();
  const local = await readLocalRanking(page);
  expect(local.find((row) => row.case_id === "season-final").summary.assistStory).toBeUndefined();
});

// The client is what withholds the row until the server refuses it too (the
// migration that follows): a story season is never queued and never posted.
test("a season with a story case is not sent to the public ranking, and this device keeps it with the mark", async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: ACCESSIBILITY_SETTINGS_KEY, value: JSON.stringify({ storyMode: true }) });
  const posted = await closeSeasonAndCollectRows(page);
  // The finale's own row goes out, marked: the queue has nothing left to send.
  await expect.poll(() => posted.map((row) => row.case_id), { timeout: 20_000 }).toContain("final");
  await expect.poll(() => readQueue(page), { timeout: 20_000 }).toEqual([]);
  expect(posted.find((row) => row.case_id === "final").summary.assistStory).toBe(true);
  expect(posted.map((row) => row.case_id), "no ranking row was posted").not.toContain("season-final");

  // This device's ranking has the season, marked.
  const local = await readLocalRanking(page);
  const season = local.find((row) => row.case_id === "season-final");
  expect(season, "the season is on this device's ranking").toBeTruthy();
  expect(season.summary.assistStory).toBe(true);

  expect(season.summary.assistTime).toBe(2);
  // (How that row is drawn is the test of the seeded ranking above: a page
  // loaded on this save opens on its ending, not on the intro's 랭킹 button.)
});

// n37 (11-19): the button said 「브리핑으로 돌아가기」 on every way in, and the
// result page's 랭킹 ended the run first, so it closed onto the first screen.
// Each screen now names the place it goes back to, and goes there.
test("랭킹 and 게시판 opened from the first screen go back to it, and say so", async ({ page }) => {
  await page.route(`${SUPABASE}/**`, (route) => route.fulfill(json([])));
  await useMockSupabase(page);
  await page.goto("/");
  await page.waitForSelector(".intro");
  for (const [opener, screen] of [["랭킹", ".ranking-page"], ["게시판", ".board-page"]]) {
    await page.getByRole("button", { name: opener }).first().click();
    await expect(page.locator(screen)).toBeVisible();
    await expect(page.getByRole("button", { name: "브리핑으로 돌아가기" })).toHaveCount(0);
    await page.getByRole("button", { name: "첫 화면으로 돌아가기" }).click();
    await expect(page.locator(".intro")).toBeVisible();
    await expect(page.locator(screen)).toHaveCount(0);
  }
});

test("랭킹 opened from a case's result page goes back to that page", async ({ page }) => {
  test.setTimeout(90_000);
  await page.route(`${SUPABASE}/**`, (route) => route.fulfill(json([])));
  await useMockSupabase(page);
  await startDebugNode(page, "case01", "c1_aftershock");
  await completeCurrentCase(page);
  const result = page.locator(".result-page");
  await expect(result).toBeVisible();
  await result.locator(".top-actions").getByRole("button", { name: "랭킹" }).click();
  await expect(page.locator(".ranking-page")).toBeVisible();
  await expect(page.getByRole("button", { name: "첫 화면으로 돌아가기" })).toHaveCount(0);
  // R is the result page's retry; it is hidden, so the key is not its.
  await page.keyboard.press("r");
  await expect(page.locator(".ranking-page")).toBeVisible();
  await page.getByRole("button", { name: "결과로 돌아가기" }).click();
  await expect(result).toBeVisible();
  await expect(page.locator(".intro")).toHaveCount(0);
});

/* ------------------------------------------------- two panes from 1240px */

/**
 * PC 테스트 12-03 (1873x1066): both screens were one narrow column with no post
 * on the first screen. From 1240px each is two panes (styles/app/pc-wide.css):
 * the heading, the pinned cards and the composer on the left, the makers'
 * notice and the posts on the right; the ranking's heading and status card on
 * the left, its table on the right. It is drawn with CSS alone, so the page's
 * own order -- a screen reader's and Tab's -- is the one it always had.
 */
const WIDE_POSTS = Array.from({ length: 12 }, (_, index) => ({
  id: 12 - index,
  nickname: `분석관 ${12 - index}`,
  body: "벽 바로 앞에서 손을 뗐는데, 다음 판에서 결국 터졌습니다.",
  created_at: "2026-12-01T09:00:00Z",
}));
const wideRankRow = (index) => ({
  run_tag: `WIDERUN${String(index).padStart(2, "0")}`,
  player_name: "익명 분석관",
  case_id: "season-final",
  case_title: "SEASON 01 COMPLETE",
  completed_at: "2026-11-20T09:00:00Z",
  score: 95 - index * 3,
  summary: { burstScore: 95 - index * 3, rank: "A", primary: ["curiosity", 90], seasonComplete: true, averageResponseTime: 14, reframeCount: 2 },
});
const DESKS = [
  { width: 1280, height: 720 },
  { width: 1873, height: 1066 },
];

/** Where the board's parts are, and the order the page holds them in. */
const boardLayout = (page) =>
  page.evaluate(() => {
    const part = (selector) => {
      const node = document.querySelector(selector);
      if (!node) return null;
      const box = node.getBoundingClientRect();
      return { top: Math.round(box.top + scrollY), bottom: Math.round(box.bottom + scrollY), left: Math.round(box.left), right: Math.round(box.right) };
    };
    const order = ["[role=status]", "[data-testid=board-makers-notice]", "[data-testid=board-week-question]", ".board-composer", ".board-list-panel"]
      .map((selector) => document.querySelector(`.board-page ${selector}`))
      .filter(Boolean);
    return {
      hero: part(".board-hero"),
      notice: part("[data-testid=board-makers-notice]"),
      question: part("[data-testid=board-week-question]"),
      composer: part(".board-composer"),
      list: part(".board-list-panel"),
      firstPost: part(".board-post"),
      sticky: getComputedStyle(document.querySelector(".board-composer")).position,
      inOrder: order.every((node, index) => index === 0 || Boolean(order[index - 1].compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING)),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });

for (const pinned of [true, false]) {
  test(`the board is two panes at a desk's width ${pinned ? "with the notice and the question" : "with neither"}, and one column under it`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.route(`${SUPABASE}/**`, (route) => route.fulfill(json([])));
    await page.route(`${SUPABASE}/rest/v1/board_posts**`, (route) => route.fulfill(json(WIDE_POSTS)));
    if (pinned) {
      await page.route(`${SUPABASE}/rest/v1/board_notice**`, (route) => route.fulfill(json([NOTICE])));
      await page.addInitScript((ms) => {
        globalThis.__weeklyRuleClock = ms;
      }, Date.parse("2026-11-24T12:00:00+09:00"));
    }
    await useMockSupabase(page);
    for (const desk of DESKS) {
      const at = `${desk.width}x${desk.height}`;
      await page.setViewportSize(desk);
      await openBoard(page);
      await expect(page.locator(".board-post")).toHaveCount(WIDE_POSTS.length);
      await expect(page.getByTestId("board-makers-notice")).toHaveCount(pinned ? 1 : 0);
      await expect(page.getByTestId("board-week-question")).toHaveCount(pinned ? 1 : 0);
      const layout = await boardLayout(page);
      expect(layout.overflow, `${at}: no sideways scroll`).toBeLessThanOrEqual(0);
      expect(layout.inOrder, `${at}: the page's own order is unchanged`).toBe(true);
      // The right pane starts level with the heading: with the notice, or with the posts where there is none.
      const rightTop = pinned ? layout.notice : layout.list;
      expect(Math.abs(rightTop.top - layout.hero.top), `${at}: the panes start level (${rightTop.top} / ${layout.hero.top})`).toBeLessThanOrEqual(2);
      expect(layout.list.left, `${at}: the posts are to the right of the composer`).toBeGreaterThanOrEqual(layout.composer.right);
      expect(layout.composer.left, `${at}: the composer is under the heading`).toBe(layout.hero.left);
      if (pinned) {
        expect(layout.notice.left, `${at}: the notice is over the posts`).toBe(layout.list.left);
        expect(layout.question.right, `${at}: the question is in the composer's pane`).toBeLessThanOrEqual(layout.list.left);
        expect(layout.question.bottom, `${at}: the question is over the composer`).toBeLessThanOrEqual(layout.composer.top);
      }
      expect(layout.firstPost.top, `${at}: a post is on the first screen`).toBeLessThan(desk.height);
      // The composer follows the posts down the page, and typing in it moves no post.
      expect(layout.sticky, at).toBe("sticky");
      await page.evaluate(() => window.scrollTo(0, 900));
      await expect.poll(() => page.locator(".board-composer").evaluate((node) => Math.round(node.getBoundingClientRect().top)), { message: `${at}: the composer stays on the screen` }).toBe(16);
      const before = await page.locator(".board-post").first().evaluate((node) => node.getBoundingClientRect().top);
      await page.getByPlaceholder(/사건을 지나며/).focus();
      expect(await page.locator(".board-post").first().evaluate((node) => node.getBoundingClientRect().top), `${at}: the composer grows in its own pane`).toBe(before);
    }

    // A tablet's width and under: the one column it always was.
    await page.setViewportSize({ width: 1024, height: 768 });
    await openBoard(page);
    await expect(page.locator(".board-post")).toHaveCount(WIDE_POSTS.length);
    const narrow = await boardLayout(page);
    expect(narrow.sticky).not.toBe("sticky");
    expect(narrow.list.top, "the posts are under the composer").toBeGreaterThanOrEqual(narrow.composer.bottom);
    expect(narrow.list.left).toBe(narrow.composer.left);
    expect(narrow.inOrder).toBe(true);
    expect(narrow.overflow).toBeLessThanOrEqual(0);
  });
}

test("the ranking is two panes at a desk's width, its status card follows the table, and it is one column under it", async ({ page }) => {
  test.setTimeout(120_000);
  const rows = Array.from({ length: 16 }, (_, index) => wideRankRow(index));
  await page.route(`${SUPABASE}/**`, (route) => route.fulfill(json([])));
  await page.route(`${SUPABASE}/rest/v1/public_rankings**`, (route) => route.fulfill(json(rows)));
  await useMockSupabase(page);
  const layoutOf = () =>
    page.evaluate(() => {
      const part = (selector) => {
        const box = document.querySelector(selector).getBoundingClientRect();
        return { top: Math.round(box.top + scrollY), bottom: Math.round(box.bottom + scrollY), left: Math.round(box.left), right: Math.round(box.right) };
      };
      const order = [".ranking-hero", ".ranking-status-bar", ".ranking-table-panel", ".ranking-footnote"].map((selector) => document.querySelector(selector));
      return {
        hero: part(".ranking-hero"),
        status: part(".ranking-status-bar"),
        table: part(".ranking-table-panel"),
        firstRow: part(".ranking-row"),
        sticky: getComputedStyle(document.querySelector(".ranking-status-bar")).position,
        inOrder: order.every((node, index) => index === 0 || Boolean(order[index - 1].compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING)),
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
  const openRanking = async () => {
    await page.goto("/");
    await page.getByRole("button", { name: "랭킹" }).first().click();
    await expect(page.locator(".ranking-row")).toHaveCount(rows.length);
  };
  for (const desk of DESKS) {
    const at = `${desk.width}x${desk.height}`;
    await page.setViewportSize(desk);
    await openRanking();
    const layout = await layoutOf();
    expect(layout.overflow, `${at}: no sideways scroll`).toBeLessThanOrEqual(0);
    expect(layout.inOrder, `${at}: the page's own order is unchanged`).toBe(true);
    expect(Math.abs(layout.table.top - layout.hero.top), `${at}: the panes start level (${layout.table.top} / ${layout.hero.top})`).toBeLessThanOrEqual(2);
    expect(layout.table.left, `${at}: the table is to the right of the status card`).toBeGreaterThanOrEqual(layout.status.right);
    expect(layout.status.top, `${at}: the status card is under the heading`).toBeGreaterThanOrEqual(layout.hero.bottom);
    expect(layout.firstRow.bottom, `${at}: a record is on the first screen`).toBeLessThan(desk.height);
    expect(layout.sticky, at).toBe("sticky");
    await page.evaluate(() => window.scrollTo(0, 900));
    await expect.poll(() => page.locator(".ranking-status-bar").evaluate((node) => Math.round(node.getBoundingClientRect().top)), { message: `${at}: the status card stays on the screen` }).toBe(16);
  }

  await page.setViewportSize({ width: 1024, height: 768 });
  await openRanking();
  const narrow = await layoutOf();
  expect(narrow.sticky).not.toBe("sticky");
  expect(narrow.table.top, "the table is under the status card").toBeGreaterThanOrEqual(narrow.status.bottom);
  expect(narrow.table.left).toBe(narrow.status.left);
  expect(narrow.inOrder).toBe(true);
  expect(narrow.overflow).toBeLessThanOrEqual(0);
});
