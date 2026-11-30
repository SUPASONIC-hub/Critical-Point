import { expect, test } from "./helpers/network.js";
import introCopy from "../src/copy/intro.js";
import enIntro from "../src/locales/en/screens/intro.js";
import jaIntro from "../src/locales/ja/screens/intro.js";
import enNews from "../src/locales/en/news.js";
import jaNews from "../src/locales/ja/news.js";
import { frontPageFor, NEWS_PAPER } from "../src/news/newsIndex.js";
import { localizedFrontPage } from "../src/news/newsLocale.js";

/**
 * 오늘의 1면 in the page's language (news-i18n-wire, 2026-11-30): on /en/ and
 * /ja/ the front page prints the paper's name, the desk, the kicker, the
 * headline and the summary from src/locales/<lang>/news.js, each with its
 * `lang`, and a small link to the Korean article page as the original; the
 * Korean page is as it was. The day is held so the article is the same on
 * every run (2026-11-27 in Seoul).
 */
const DAY = "2026-11-27";
const AT = new Date(`${DAY}T03:00:00Z`);
const article = frontPageFor(DAY);
const PAGES = [
  { path: "/en/", lang: "en", words: enNews, copy: enIntro.reading },
  { path: "/ja/", lang: "ja", words: jaNews, copy: jaIntro.reading },
];

for (const { path, lang, words, copy } of PAGES) {
  test(`${lang}: 오늘의 1면 shows the localized masthead, desk, headline and summary, and links the Korean original`, async ({ page }) => {
    const front = localizedFrontPage(article, lang, words);
    await page.clock.setFixedTime(AT);
    await page.goto(path);
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    const block = page.getByTestId("today-front");
    const story = page.getByTestId("today-front-story");
    await expect(story).toHaveAttribute("lang", lang);
    await expect(block.locator("#today-front-title")).toHaveText(words.paper);
    await expect(block.locator("#today-front-title")).toHaveAttribute("lang", lang);
    await expect(block.locator(".today-front-ear")).toHaveText(copy.frontTitle);
    await expect(story.locator(".today-front-dateline > span").first()).toHaveText(front.section);
    await expect(story.locator("time")).toHaveText(front.date);
    if (front.kicker) await expect(story.locator(".today-front-kicker")).toHaveText(front.kicker);
    const headline = story.getByRole("heading", { level: 3 });
    await expect(headline).toHaveText(front.title);
    await expect(headline.getByRole("link")).toHaveAttribute("href", article.href);
    await expect(story.locator(".today-front-summary")).toContainText(front.summary);
    const original = page.getByTestId("today-front-original");
    await expect(original).toHaveText(copy.frontOriginal);
    await expect(original).toHaveAttribute("href", article.href);
    await expect(original).toHaveAttribute("hreflang", "ko");
    await expect(original).toHaveAttribute("lang", lang);
    // The Korean title stays out of the localized page's front.
    await expect(block).not.toContainText(article.title);
  });
}

test("ko: 오늘의 1면 is the Korean article, with no original link", async ({ page }) => {
  await page.clock.setFixedTime(AT);
  await page.goto("/");
  const story = page.getByTestId("today-front-story");
  await expect(story).toHaveAttribute("lang", "ko");
  await expect(page.locator("#today-front-title")).toHaveText(NEWS_PAPER);
  await expect(page.locator(".today-front-ear")).toHaveText(introCopy.reading.frontTitle);
  await expect(story.getByRole("heading", { level: 3 })).toHaveText(article.title.replace(/^\[[^\]]+\]\s*/, ""));
  await expect(story.locator(".today-front-summary")).toHaveText(article.summary);
  await expect(page.getByTestId("today-front-original")).toHaveCount(0);
});
