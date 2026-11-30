import assert from "node:assert/strict";
import test from "node:test";

import { ARTICLES, frontPageFor, NEWS_PAPER, worldDate } from "../../src/news/newsIndex.js";
import { loadNewsWords, localizedFrontPage, newsDate, splitKicker } from "../../src/news/newsLocale.js";
import en from "../../src/locales/en/news.js";
import ja from "../../src/locales/ja/news.js";
import { stillKorean } from "../../scripts/locale-words.mjs";

/**
 * 오늘의 1면 in English and Japanese (src/news/newsLocale.js,
 * src/locales/<lang>/news.js): every article of 석간 원장 has a headline and
 * a summary in both, the bracketed kicker apart, no Korean left, headlines
 * short enough for the front page; and the helper falls back to the whole
 * Korean article wherever a language has nothing.
 */
const LANGS = { en, ja };
// A headline on one or two lines of the front page: about 70 letters in English, 32 in Japanese.
const HEADLINE_MAX = { en: 70, ja: 32 };

for (const [lang, words] of Object.entries(LANGS)) {
  test(`${lang}: every article has a headline and summary, and nothing else is there`, () => {
    assert.deepEqual(Object.keys(words.articles).sort(), ARTICLES.map((article) => article.slug).sort());
    for (const article of ARTICLES) {
      const entry = words.articles[article.slug];
      assert.ok(entry.title?.trim(), `${article.slug}: title`);
      assert.ok(entry.summary?.trim(), `${article.slug}: summary`);
      assert.deepEqual(Object.keys(entry).filter((key) => !["kicker", "title", "summary"].includes(key)), [], article.slug);
    }
  });

  test(`${lang}: a kicker exactly where the Korean title has a bracketed tag, and no bracket in the headline`, () => {
    for (const article of ARTICLES) {
      const entry = words.articles[article.slug];
      assert.equal(Boolean(entry.kicker), Boolean(splitKicker(article.title).kicker), article.slug);
      assert.doesNotMatch(entry.title, /^\[/, article.slug);
    }
  });

  test(`${lang}: no Korean letters, and headlines fit the front page`, () => {
    assert.ok(!stillKorean(words.paper), "paper");
    for (const [slug, entry] of Object.entries(words.articles)) {
      for (const [key, value] of Object.entries(entry)) assert.ok(!stillKorean(value), `${slug}.${key}: ${value}`);
      assert.ok([...entry.title].length <= HEADLINE_MAX[lang], `${slug}: ${[...entry.title].length} letters`);
    }
  });

  test(`${lang}: every section the paper uses has a name`, () => {
    const sections = [...new Set(ARTICLES.map((article) => article.section))];
    for (const section of sections) assert.ok(words.sections[section] && !stillKorean(words.sections[section]), section);
    assert.deepEqual(Object.keys(words.sections).filter((section) => !sections.includes(section)), []);
  });
}

test("Japanese copy keeps its own quotes, never Korean ones: no Hangul even inside 「」", () => {
  for (const entry of Object.values(ja.articles)) assert.doesNotMatch(`${entry.title}${entry.summary}`, /[가-힣]/);
});

test("splitKicker takes the bracketed tag off the front of a title", () => {
  assert.deepEqual(splitKicker("[월요 인터뷰] 플로우온 권태호"), { kicker: "월요 인터뷰", headline: "플로우온 권태호" });
  assert.deepEqual(splitKicker("경동은행, 팔린다"), { kicker: null, headline: "경동은행, 팔린다" });
  assert.deepEqual(splitKicker(undefined), { kicker: null, headline: "" });
});

test("newsDate writes the day inside the world as each language does", () => {
  assert.equal(newsDate("2025-06-02", en), "June 2, 2025");
  assert.equal(newsDate("2025-06-02", ja), "2025年6月2日");
  assert.equal(newsDate("2025-06-02", null), null);
  assert.equal(newsDate("2025-06-02", { date: "{monthName}/{day}" }), "6/2");
});

test("localizedFrontPage: an English front page with its kicker, section, date and the Korean original", () => {
  const article = ARTICLES.find((row) => row.slug === "flowon-founder-interview");
  const page = localizedFrontPage(article, "en", en);
  assert.deepEqual(page, {
    lang: "en",
    paper: "The Evening Ledger",
    section: "Interview",
    kicker: "Monday Interview",
    title: en.articles["flowon-founder-interview"].title,
    summary: en.articles["flowon-founder-interview"].summary,
    href: "/news/flowon-founder-interview.html",
    day: article.day,
    date: "March 20, 2023",
    original: { href: "/news/flowon-founder-interview.html", lang: "ko", title: article.title },
  });
});

test("localizedFrontPage takes what frontPageFor hands back, finding the slug in its address", () => {
  const front = frontPageFor("2026-11-30");
  const page = localizedFrontPage(front, "ja", ja);
  const slug = /\/news\/(.+)\.html$/.exec(front.href)[1];
  assert.equal(page.lang, "ja");
  assert.equal(page.title, ja.articles[slug].title);
  assert.equal(page.paper, "夕刊元帳");
  assert.equal(page.section, ja.sections[front.section]);
  assert.equal(page.original.href, front.href);
  assert.equal(page.kicker, ja.articles[slug].kicker ?? null);
});

test("localizedFrontPage stays Korean, whole, for Korean, missing words or a missing article", () => {
  const article = ARTICLES.find((row) => row.slug === "debt-ratio-clauses");
  const korean = {
    lang: "ko",
    paper: NEWS_PAPER,
    section: article.section,
    kicker: "문답 해설",
    title: splitKicker(article.title).headline,
    summary: article.summary,
    href: "/news/debt-ratio-clauses.html",
    day: article.day,
    date: article.day,
    original: null,
  };
  assert.deepEqual(localizedFrontPage(article, "ko", en), korean);
  assert.deepEqual(localizedFrontPage(article, "en", null), korean);
  assert.deepEqual(localizedFrontPage(article, "en", { articles: {} }), korean);
  assert.deepEqual(localizedFrontPage({ ...article, slug: "no-such-article" }, "en", en).lang, "ko");
  const front = frontPageFor("2026-11-30");
  assert.equal(localizedFrontPage(front, "ko", en).date, worldDate(front.day));
  assert.equal(localizedFrontPage({ title: "x", href: "/elsewhere" }, "en", en).href, "/elsewhere");
  assert.equal(localizedFrontPage({ title: "x" }, "en", en).href, null);
  assert.equal(localizedFrontPage(null, "en", en), null);
});

test("localizedFrontPage falls back piece by piece inside a language's words: paper, section, kicker, summary", () => {
  const article = ARTICLES.find((row) => row.slug === "kyungdong-bank-sold");
  const page = localizedFrontPage(article, "en", { articles: { [article.slug]: { title: "Sold" } } });
  assert.equal(page.paper, NEWS_PAPER);
  assert.equal(page.section, article.section);
  assert.equal(page.kicker, null);
  assert.equal(page.summary, "");
  assert.equal(page.date, article.day);
});

test("loadNewsWords fetches English and Japanese, and nothing for Korean or an unknown language", async () => {
  assert.equal(await loadNewsWords("en"), en);
  assert.equal(await loadNewsWords("ja"), ja);
  assert.equal(await loadNewsWords("ko"), null);
  assert.equal(await loadNewsWords("toString"), null);
  assert.equal(await loadNewsWords("en", { en: () => Promise.reject(new Error("offline")) }), null);
});
