/**
 * 오늘의 1면 in the reader's language. The sixty articles of 타이드마크 가제트 are
 * written, and their pages kept, in Korean (src/news/newsIndex.js); an English
 * or Japanese page shows the front page's headline, summary, section and the
 * paper's name in its own language and links the Korean article as the
 * original. The words live in src/locales/<lang>/news.js, fetched only beside
 * the front page (`loadNewsWords`), never in the first paint.
 *
 * `localizedFrontPage` is pure: it takes the article (an `ARTICLES` row, or
 * what `frontPageFor` hands back), the language and that language's words.
 * Whatever a language leaves out, the article shows in Korean, whole.
 */
import { NEWS_PAPER, newsPath } from "./newsPaper.js";

const LOADERS = {
  en: () => import("../locales/en/news.js"),
  ja: () => import("../locales/ja/news.js"),
};

/** The words of a language for the front page, or null for Korean, a language without them, or a chunk that failed. */
export async function loadNewsWords(lang, loaders = LOADERS) {
  const load = Object.hasOwn(loaders, lang) ? loaders[lang] : null;
  if (!load) return null;
  try {
    return (await load()).default;
  } catch {
    return null;
  }
}

/** `[월요 인터뷰] 플로우온 …` -> `{ kicker: "월요 인터뷰", headline: "플로우온 …" }`; a title without a bracket has no kicker. */
export function splitKicker(title) {
  const match = /^\[([^\]]+)\]\s*(.*)$/s.exec(String(title ?? ""));
  return match ? { kicker: match[1].trim(), headline: match[2] } : { kicker: null, headline: String(title ?? "") };
}

/**
 * The date inside the world (YYYY-MM-DD) as a language's words write it:
 * `date` is a pattern of {year}, {month}, {monthName} (from `months`) and
 * {day}, so `June 2, 2025` in English and the Japanese date live in the
 * locale files, not here. Null without a pattern (the Korean date is
 * newsIndex.js `worldDate`, which `frontPageFor` hands back as `date`).
 */
export function newsDate(day, words) {
  if (typeof words?.date !== "string") return null;
  const [year, month, date] = String(day).split("-").map(Number);
  const parts = { year, month, day: date, monthName: words.months?.[month - 1] ?? month };
  return words.date.replace(/\{(year|month|monthName|day)\}/g, (_, key) => String(parts[key]));
}

const slugOf = (article) => article?.slug ?? /^\/news\/([^/]+)\.html$/.exec(String(article?.href ?? ""))?.[1] ?? null;

/**
 * The front page as a language shows it:
 * `{ lang, paper, section, kicker, title, summary, href, day, date, original }`.
 * On the Korean fallback `date` is the article's own `date` (`frontPageFor`
 * writes it), or its day as YYYY-MM-DD for a bare `ARTICLES` row.
 * `lang` is the language its words are in ("ko" when the language has none
 * for this article); `kicker` the bracketed tag apart from the headline, or
 * null; `href` the Korean article page; `original` is null on a Korean front
 * page and otherwise `{ href, lang: "ko", title }`, the Korean article to
 * link as the original.
 */
export function localizedFrontPage(article, lang, words) {
  if (!article) return null;
  const slug = slugOf(article);
  const href = article.href ?? (slug ? newsPath(slug) : null);
  const korean = splitKicker(article.title);
  const entry = lang !== "ko" && slug && words?.articles && Object.hasOwn(words.articles, slug) ? words.articles[slug] : null;
  if (!entry?.title) {
    return {
      lang: "ko",
      paper: NEWS_PAPER,
      section: article.section,
      kicker: korean.kicker,
      title: korean.headline,
      summary: article.summary,
      href,
      day: article.day,
      date: article.date ?? article.day,
      original: null,
    };
  }
  return {
    lang,
    paper: words.paper || NEWS_PAPER,
    section: words.sections?.[article.section] ?? article.section,
    kicker: entry.kicker ?? null,
    title: entry.title,
    summary: entry.summary ?? "",
    href,
    day: article.day,
    date: newsDate(article.day, words) ?? article.date ?? article.day,
    original: { href, lang: "ko", title: article.title },
  };
}

/**
 * The front page as the start screen draws it (HomeReading.jsx `TodayFront`):
 * `localizedFrontPage` with the language's words fetched first. Korean, a
 * language without words and a words chunk that failed draw the Korean article.
 */
export async function frontPageIn(article, lang, loaders = LOADERS) {
  return localizedFrontPage(article, lang, await loadNewsWords(lang, loaders));
}
