import assert from "node:assert/strict";
import { test } from "node:test";

import { createStorage } from "./helpers/browser.mjs";

globalThis.localStorage = createStorage();

const visit = await import("../../src/returnVisit.js");
const { AWAY_LINE_INDEX, awayCaseId, awayMessageLines, edgeNoticeLines, pickAwayMessages } = await import("../../src/returnMessages.js");
const { default: awayMessages, AWAY_SPEAKERS, awayMessagesReady } = await import("../../src/awayMessages.js");
const { default: enAway } = await import("../../src/locales/en/late/awayMessages.js");
const news = await import("../../src/news/newsIndex.js");
const { CASE_SEQUENCE } = await import("../../src/gameCases.js");
const { default: edgeNotices } = await import("../../src/copy/edgeNotices.js");
const { default: en } = await import("../../src/locales/en/screens/edgeNotices.js");
const { default: ja } = await import("../../src/locales/ja/screens/edgeNotices.js");

/**
 * 재방문 동선 (2026-11-30 「전부 1」): when a load opens the start screen (Q1),
 * the messages a return adds (Q2), the front page a case picks (Q3) and the
 * funnel's tally.
 */

// 2026-11-30 14:00 KST.
const NOW = Date.parse("2026-11-30T05:00:00.000Z");
const iso = (ms) => new Date(ms).toISOString();
const MIN = 60 * 1000;

test("a run left 30 minutes ago, or on another Seoul day, opens on the start screen", () => {
  assert.equal(visit.isAwayReturn(iso(NOW - 29 * MIN), NOW), false);
  assert.equal(visit.isAwayReturn(iso(NOW - 30 * MIN), NOW), true);
  // 23:55 KST, reloaded at 00:05 KST: ten minutes, but a new day.
  const midnight = Date.parse("2026-11-30T15:00:00.000Z");
  assert.equal(visit.isAwayReturn(iso(midnight - 5 * MIN), midnight + 5 * MIN), true);
  assert.equal(visit.isAwayReturn(iso(midnight - 20 * MIN), midnight - 5 * MIN), false);
  // No time, a broken one, or one from the future: not a return.
  assert.equal(visit.isAwayReturn(undefined, NOW), false);
  assert.equal(visit.isAwayReturn("not a date", NOW), false);
  assert.equal(visit.isAwayReturn(iso(NOW + 60 * MIN), NOW), false);
  assert.equal(visit.kstDay(Date.parse("2026-11-30T15:00:00.000Z")), "2026-12-01");
});

test("only a started run is sent home, and the shell's direct ways in keep theirs", () => {
  const old = iso(NOW - 2 * 60 * MIN);
  assert.equal(visit.opensHomeOnReturn({ started: true, savedAt: old }, { now: NOW }), true);
  assert.equal(visit.opensHomeOnReturn({ started: true, savedAt: old }, { now: NOW, direct: true }), false);
  assert.equal(visit.opensHomeOnReturn({ started: false, paused: true, savedAt: old }, { now: NOW }), false);
  assert.equal(visit.opensHomeOnReturn({ started: true, savedAt: iso(NOW - MIN) }, { now: NOW }), false);
  assert.equal(visit.opensHomeOnReturn(null, { now: NOW }), false);
  const save = { started: true, paused: false, savedAt: old, gauntletRun: { suspended: { at: 3 } }, nodeEnteredAt: 5 };
  assert.deepEqual(visit.pausedForHome(save), { ...save, started: false, paused: true });
});

test("a story between cases keeps the last play: its stamp after the save's time is the one read (#725 리뷰 1)", () => {
  const previous = globalThis.localStorage;
  globalThis.localStorage = createStorage();
  try {
    // 사건 17 closed two hours ago (the season save's last write), then 사건 17-1 played until a minute ago.
    const save = { started: true, savedAt: iso(NOW - 2 * 60 * MIN) };
    assert.equal(visit.opensHomeOnReturn(save, { now: NOW }), true);
    assert.equal(visit.noteLastPlay(NOW - MIN), true);
    assert.equal(visit.lastPlayedAt(save), NOW - MIN);
    assert.equal(visit.opensHomeOnReturn(save, { now: NOW }), false);
    assert.equal(visit.isAwayReturn(save.savedAt, NOW), false);
    assert.equal(visit.awayText({ now: "방금", minutes: "{n}분 전" }, save.savedAt, NOW + 5 * MIN), "6분 전");
    // A story left 40 minutes ago is a return too, timed from the story.
    visit.noteLastPlay(NOW - 40 * MIN);
    assert.equal(visit.opensHomeOnReturn(save, { now: NOW }), true);
    assert.equal(visit.awayText({ now: "방금", minutes: "{n}분 전" }, save.savedAt, NOW), "40분 전");
    // A stamp older than the save (a story of an earlier case) leaves the save's own time.
    visit.noteLastPlay(NOW - 3 * 60 * MIN);
    assert.equal(visit.lastPlayedAt(save), NOW - 2 * 60 * MIN);
    // A save without a time is still not a return, whatever the stamp says.
    visit.noteLastPlay(NOW);
    assert.equal(visit.lastPlayedAt({ started: true }), null);
    assert.equal(visit.isAwayReturn(undefined, NOW), false);
  } finally {
    globalThis.localStorage = previous;
  }
});

test("how long ago reads in minutes, hours or days", () => {
  const words = { now: "방금", minutes: "{n}분 전", hours: "{n}시간 전", days: "{n}일 전" };
  assert.equal(visit.awayText(words, iso(NOW - 10 * 1000), NOW), "방금");
  assert.equal(visit.awayText(words, iso(NOW - 42 * MIN), NOW), "42분 전");
  assert.equal(visit.awayText(words, iso(NOW - 5 * 60 * MIN), NOW), "5시간 전");
  assert.equal(visit.awayText(words, iso(NOW - 3 * 24 * 60 * MIN - MIN), NOW), "3일 전");
  assert.equal(visit.awayText(words, iso(NOW - 25 * 60 * MIN), NOW), "1일 전");
  assert.equal(visit.awayText({ ...words, day: "{n} day" }, iso(NOW - 25 * 60 * MIN), NOW), "1 day");
  assert.equal(visit.awayText(words, "", NOW), "");
  assert.equal(visit.awayText(null, iso(NOW), NOW), "");
});

test("the funnel tally counts a return's screen, its press with the wait, and the list, then empties", () => {
  localStorage.removeItem(visit.RETURN_TALLY_KEY);
  visit.resetReturnPage();
  assert.equal(visit.takeReturnTally(), null);
  // A press on a start screen no return opened is not counted.
  visit.noteReturnResume(NOW);
  assert.equal(visit.takeReturnTally(), null);
  visit.noteReturnHome(NOW);
  visit.noteReturnHome(NOW + 10); // once a page
  visit.noteInboxOpened();
  visit.noteReturnResume(NOW + 1234.4);
  visit.noteReturnResume(NOW + 5000); // the screen is gone after the press
  assert.deepEqual(visit.takeReturnTally(), { home: 1, resume: 1, resumeMs: [1234], inbox: 1 });
  assert.equal(visit.takeReturnTally(), null);
  // Only the newest five times are kept.
  for (let i = 0; i < 7; i += 1) {
    visit.noteReturnHome(NOW);
    visit.noteReturnResume(NOW + i);
  }
  assert.deepEqual(visit.takeReturnTally(), { home: 7, resume: 7, resumeMs: [2, 3, 4, 5, 6], inbox: 0 });
  localStorage.setItem(visit.RETURN_TALLY_KEY, "{broken");
  assert.equal(visit.takeReturnTally(), null);
  localStorage.setItem(visit.RETURN_TALLY_KEY, JSON.stringify({ home: -1, resume: "x", resumeMs: [1.5, -2, 9], inbox: 2 }));
  assert.deepEqual(visit.takeReturnTally(), { home: 0, resume: 0, resumeMs: [9], inbox: 2 });
  localStorage.setItem(visit.RETURN_TALLY_KEY, "[]");
  assert.equal(visit.takeReturnTally(), null);
});

test("the same return is counted once a tab: a reload or a page away and back keeps its screen's time", () => {
  globalThis.sessionStorage = createStorage();
  localStorage.removeItem(visit.RETURN_TALLY_KEY);
  const savedAt = iso(NOW - 40 * MIN);
  visit.resetReturnPage();
  visit.noteReturnHome(NOW, savedAt);
  // The next page in the same tab (a reload, back from 오늘의 1면) with the same save.
  visit.resetReturnPage();
  visit.noteReturnHome(NOW + 60_000, savedAt);
  visit.noteReturnResume(NOW + 90_000);
  assert.deepEqual(visit.takeReturnTally(), { home: 1, resume: 1, resumeMs: [90_000], inbox: 0 });
  // A later return (the save written again since) is a new one.
  visit.resetReturnPage();
  visit.noteReturnHome(NOW + 120_000, iso(NOW + 100_000));
  assert.equal(visit.takeReturnTally().home, 1);
  // A tab whose storage cannot be read counts its own screen.
  globalThis.sessionStorage.setItem(visit.RETURN_SHOWN_SESSION_KEY, "{broken");
  visit.resetReturnPage();
  visit.noteReturnHome(NOW, savedAt);
  assert.equal(visit.takeReturnTally().home, 1);
  // A tab that refuses to write it counts its own screen too.
  globalThis.sessionStorage = { getItem: () => null, setItem: () => { throw new Error("quota"); } };
  visit.resetReturnPage();
  visit.noteReturnHome(NOW, savedAt);
  assert.equal(visit.takeReturnTally().home, 1);
  delete globalThis.sessionStorage;
  visit.resetReturnPage();
  visit.noteReturnHome(NOW, savedAt);
  assert.equal(visit.takeReturnTally().home, 1);
  visit.resetReturnPage();
});

test("the person of the case in play writes, or of the next case once it is closed", () => {
  assert.equal(awayCaseId({ currentCase: "case05", completedCases: ["case04"], sequence: CASE_SEQUENCE }), "case05");
  assert.equal(awayCaseId({ currentCase: "case05", completedCases: ["case05"], sequence: CASE_SEQUENCE }), "case06");
  assert.equal(awayCaseId({ currentCase: "final", completedCases: ["final"], sequence: CASE_SEQUENCE }), null);
  assert.equal(awayCaseId({ currentCase: "side01", completedCases: ["side01"], sequence: CASE_SEQUENCE }), null);
  assert.equal(awayCaseId({ currentCase: null }), null);
  assert.equal(awayCaseId(), null);
});

// #725 리뷰 1 (12-02): 30 minutes away from 사건 14-1 under way, its people write, not 사건 15's.
test("a story between cases under way after the closed case has its own people write", () => {
  assert.equal(awayCaseId({ currentCase: "case14", completedCases: ["case14"], sequence: CASE_SEQUENCE, storyInPlay: "side03" }), "side03");
  assert.equal(awayCaseId({ currentCase: "case14", completedCases: ["case13"], sequence: CASE_SEQUENCE, storyInPlay: "side03" }), "case14", "the case itself is still in play");
  assert.equal(awayCaseId({ currentCase: "case14", completedCases: ["case14"], sequence: CASE_SEQUENCE, storyInPlay: "" }), "case15");
  assert.equal(awayCaseId({ currentCase: "case14", completedCases: ["case14"], sequence: CASE_SEQUENCE, storyInPlay: null }), "case15");
  assert.equal(awayMessageLines(awayMessages.messages, AWAY_SPEAKERS)("side03").length, 2, "the story has lines written for returns");
});

test("a return adds the case's own messenger lines, unread-shaped, and never twice", () => {
  const notices = edgeNotices.notices;
  const linesFor = edgeNoticeLines(notices);
  const added = pickAwayMessages({ caseId: "case05", linesFor, inbox: [], now: NOW });
  assert.deepEqual(added, [
    { id: "return-case05-0", caseId: "case05", kind: "messenger", speaker: "도윤하", lineIndex: 0, from: "도윤하", line: notices.case05[0][1], receivedAt: NOW - 1000 },
    { id: "return-case05-1", caseId: "case05", kind: "messenger", speaker: "도윤하", lineIndex: 1, from: "도윤하", line: notices.case05[0][2], receivedAt: NOW },
  ]);
  // The list already holds the first (shown in play): only the second is added.
  assert.deepEqual(pickAwayMessages({ caseId: "case05", linesFor, inbox: [added[0]], now: NOW }).map((entry) => entry.lineIndex), [1]);
  assert.deepEqual(pickAwayMessages({ caseId: "case05", linesFor, inbox: added, now: NOW }), []);
  assert.equal(pickAwayMessages({ caseId: "case05", linesFor, count: 1, now: NOW }).length, 1);
  // Another language's words, the Korean name kept as the portrait's key.
  const english = pickAwayMessages({ caseId: "case05", linesFor: edgeNoticeLines(en.notices, { case05: ["도윤하", "운영팀"] }), now: NOW });
  assert.equal(english[0].speaker, "도윤하");
  assert.equal(english[0].from, en.notices.case05[0][0]);
  assert.equal(english[0].line, en.notices.case05[0][1]);
  // A side case has its own person since #717; a case with no row brings none.
  assert.equal(pickAwayMessages({ caseId: "side01", linesFor, now: NOW }).length, 2);
  assert.equal(pickAwayMessages({ caseId: "nowhere", linesFor, now: NOW }).length, 0);
  assert.equal(pickAwayMessages({ caseId: null, linesFor }).length, 0);
  assert.equal(pickAwayMessages().length, 0);
  // Another source table (draft #718's shape, `[speakerKoKey, line]`) is one more reader.
  const written = { case05: [["도윤하", "돌아왔어요?"], ["도윤하", "창구가 조용해요."]] };
  const fromTable = (caseId) => (written[caseId] ?? []).map(([speaker, line]) => ({ speaker, from: speaker, line }));
  assert.deepEqual(pickAwayMessages({ caseId: "case05", linesFor: fromTable, now: NOW }).map((entry) => entry.line), ["돌아왔어요?", "창구가 조용해요."]);
  // A source that gives nothing usable adds nothing.
  assert.equal(pickAwayMessages({ caseId: "case05", linesFor: () => null }).length, 0);
  assert.equal(pickAwayMessages({ caseId: "case05", linesFor: () => [{ line: "x" }] }).length, 0);
  assert.equal(pickAwayMessages({ caseId: "case05", linesFor: () => [{ from: "a", line: "x" }] })[0].speaker, "a");
});

test("a return brings the two lines written for it (#718) before the edge notices, by their own index", async () => {
  await awayMessagesReady;
  const linesFor = awayMessageLines(awayMessages.messages, AWAY_SPEAKERS, edgeNoticeLines(edgeNotices.notices));
  const added = pickAwayMessages({ caseId: "case05", linesFor, now: NOW });
  assert.deepEqual(
    added.map(({ speaker, from, line, lineIndex }) => ({ speaker, from, line, lineIndex })),
    awayMessages.messages.case05.map(([name, line], at) => ({ speaker: name, from: name, line, lineIndex: AWAY_LINE_INDEX + at })),
  );
  // An edge notice the list holds from play (index 0) does not stop them, and they are not added twice.
  const shown = pickAwayMessages({ caseId: "case05", linesFor: edgeNoticeLines(edgeNotices.notices), now: NOW });
  assert.equal(pickAwayMessages({ caseId: "case05", linesFor, inbox: shown, now: NOW }).length, 2);
  assert.deepEqual(pickAwayMessages({ caseId: "case05", linesFor, inbox: added, now: NOW }), []);
  // Another language's words, the Korean names kept as the portraits' keys.
  const english = pickAwayMessages({ caseId: "case05", linesFor: awayMessageLines(enAway.messages, AWAY_SPEAKERS), now: NOW });
  assert.deepEqual(english.map((entry) => entry.speaker), AWAY_SPEAKERS.case05);
  assert.deepEqual(english.map((entry) => entry.from), enAway.messages.case05.map(([name]) => name));
  // A case the table has no row for falls back; with no fallback, or no names, it still reads.
  assert.equal(pickAwayMessages({ caseId: "nowhere", linesFor, now: NOW }).length, 0);
  assert.deepEqual(awayMessageLines(awayMessages.messages)("nowhere"), []);
  assert.deepEqual(awayMessageLines({ x: [["a", "b"], ["c"]] })("x"), [{ speaker: "a", from: "a", line: "b", lineIndex: AWAY_LINE_INDEX }]);
  assert.deepEqual(awayMessageLines(null, undefined, () => ["f"])(null), ["f"]);
});

test("every case in the season has two messenger lines in each language to send", () => {
  for (const table of [edgeNotices, en, ja]) {
    for (const caseId of CASE_SEQUENCE) {
      const picked = pickAwayMessages({ caseId, linesFor: edgeNoticeLines(table.notices), now: NOW });
      assert.equal(picked.length, 2, `${caseId} has two lines`);
    }
  }
});

test("the front page on a return is the case's article, or the day's when it has none", () => {
  const day = new Date(NOW);
  const unlinked = CASE_SEQUENCE.filter((caseId) => !news.ARTICLES.some((article) => article.cases.includes(caseId)));
  // Ten on 11-30 morning (case02·06·10·17·34·36·45·46·49·final); #723 gave most of them an article.
  assert.ok(unlinked.length < CASE_SEQUENCE.length);
  assert.equal(news.frontPageForCase("side01", day).caseId, "side01");
  for (const caseId of CASE_SEQUENCE) {
    const front = news.frontPageForCase(caseId, day);
    if (unlinked.includes(caseId)) {
      assert.deepEqual(front, { ...news.todayFrontPage(day), caseId: null });
    } else {
      assert.equal(front.caseId, caseId);
      const article = news.ARTICLES.find((item) => news.newsPath(item.slug) === front.href);
      assert.ok(article.cases.includes(caseId), `${caseId} reads its own article`);
    }
  }
  // A case no article touches (every season case and 번외 has one since #723) falls back to the day's.
  assert.deepEqual(news.frontPageForCase("nowhere", day), { ...news.todayFrontPage(day), caseId: null });
  assert.deepEqual(news.frontPageForCase(null, day), { ...news.todayFrontPage(day), caseId: null });
  assert.equal(news.frontPageForCase("case01", day, []), null);
  // Fixed all day, and a case with several articles walks them by the day.
  const many = CASE_SEQUENCE.find((caseId) => news.ARTICLES.filter((article) => article.cases.includes(caseId)).length > 1);
  const morning = news.frontPageForCase(many, new Date("2026-11-30T00:10:00+09:00"));
  assert.deepEqual(news.frontPageForCase(many, new Date("2026-11-30T23:50:00+09:00")), morning);
  assert.notDeepEqual(news.frontPageForCase(many, new Date("2026-12-01T00:10:00+09:00")).href, morning.href);
});
