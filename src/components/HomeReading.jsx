import { useEffect, useState } from "react";
import { NOTES_INDEX_PATH, READING_EYEBROW, readingMenu } from "../homeReading.js";
import { NEWS_INDEX_PATH, NEWS_PAPER, NEWS_PAPER_LINE } from "../news/newsPaper.js";

/**
 * 오늘의 1면 for today in Seoul (src/news/newsIndex.js `todayFrontPage`) in the
 * page's language (src/news/newsLocale.js `frontPageIn`), or null until its
 * chunks arrive: the articles, the helper and the English and Japanese words
 * (chunk `locale-<lang>-news`, not fetched on a Korean page) all stay out of
 * the first paint, and the article is drawn once, in its language. A chunk
 * that fails leaves the paper's link.
 */
function useTodayFront(language, caseId) {
  const [front, setFront] = useState(null);
  useEffect(() => {
    let live = true;
    // Each module's one export is read inside its own `then`, so the bundler keeps only what is used.
    // With a run under way, the article of the case in play (재방문 Q3, `frontPageForCase`).
    Promise.all([
      import("../news/newsIndex.js").then((news) => (caseId ? news.frontPageForCase(caseId) : news.todayFrontPage())),
      import("../news/newsLocale.js").then((locale) => locale.frontPageIn),
    ])
      .then(([article, frontPageIn]) => frontPageIn(article, language).then((page) => page && { ...page, caseId: article?.caseId ?? null }))
      .then((page) => live && setFront(page))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [language, caseId]);
  return front;
}

/**
 * 오늘의 1면 at the top of the start screen (PC 브라우저 테스트 2, 2026-11-30:
 * at the foot of 읽을거리 nobody saw it). Drawn as a paper's front: the
 * masthead (타이드마크 가제트 and its line), a dateline that says the article's date
 * is the story's, not today's, the desk's kicker over a headline in heavy
 * type between rules, the summary, and the line that says it is made up
 * kept in view. On a laptop it stands in the stage's right column, over the
 * photograph (base-intro-ranking.css's hero; its style is home-reading.css's);
 * on a phone, under the start row. The masthead and the rules are drawn
 * before the article arrives, at the height the article will take, so its
 * arrival moves nothing. The articles' pages are Korean; an English or
 * Japanese page prints the paper's name, the desk, the kicker, the headline
 * and the summary in its language (src/news/newsLocale.js, each with its
 * `lang`) and links the Korean article as the original. Without the words
 * (Korean, or a chunk that failed) the article is Korean, `lang="ko"`.
 */
export function TodayFront({ copy, language, caseId = null }) {
  const front = useTodayFront(language, caseId);
  const paperLang = front?.lang ?? "ko";
  return (
    <section className="today-front" aria-labelledby="today-front-title" data-testid="today-front">
      <header className="today-front-masthead">
        <span className="today-front-ear">{copy.frontTitle}</span>
        <h2 id="today-front-title" lang={paperLang}>
          {front?.paper ?? NEWS_PAPER}
        </h2>
        <p lang="ko">{NEWS_PAPER_LINE}</p>
      </header>
      {front ? (
        <article className="today-front-story" lang={front.lang} data-testid="today-front-story" data-case={front.caseId ?? undefined}>
          <p className="today-front-dateline">
            <span>{front.section}</span>
            <span>
              <span lang={language}>{copy.frontDated}</span> <time dateTime={front.day}>{front.date}</time>
            </span>
          </p>
          {front.kicker && <span className="today-front-kicker">{front.kicker}</span>}
          <h3>
            <a href={front.href} hrefLang={front.original ? "ko" : undefined}>
              {front.title}
            </a>
          </h3>
          <p className="today-front-summary">
            {front.summary}
            {/* The article's page is Korean: said so, in the page's words, after the summary (no row of its own, so nothing moves). */}
            {front.original && (
              <>
                {" "}
                <a className="today-front-original" href={front.original.href} hrefLang="ko">
                  {copy.frontOriginal}
                </a>
              </>
            )}
          </p>
        </article>
      ) : (
        <div className="today-front-story is-waiting" aria-hidden="true" />
      )}
      <footer className="today-front-foot">
        <p>{copy.frontNote}</p>
        <a href={NEWS_INDEX_PATH} hrefLang={language === "ko" ? undefined : "ko"}>
          {copy.frontAll}
        </a>
      </footer>
    </section>
  );
}

/**
 * 읽을거리: the section under the start screen that a reader can read (src/homeReading.js
 * says why). `copy` is the intro's `reading`, `legal` its `legal`, `notes` the newest notes
 * the build wrote pages for (__CP_RECENT_NOTES__, vite.config.js; src/notes/noteIndex.js `recentNotes`),
 * the newest notes the build wrote pages for. 오늘의 1면 left it for the top of the
 * screen on 2026-11-30 (`TodayFront`); the static page's copy of this section
 * (scripts/static-shell.mjs) still prints the day's article for a reader without a script.
 */
export function HomeReading({ copy, legal, language, notes }) {
  const menu = readingMenu(copy, legal, language);
  return (
    <section className="home-reading" aria-labelledby="home-reading-title">
      <div className="home-reading-head">
        <span className="home-reading-eyebrow" lang="en">{READING_EYEBROW}</span>
        <h2 id="home-reading-title">{copy.title}</h2>
      </div>
      <div className="home-reading-about">
        {copy.intro.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
      <nav className="home-reading-menu" aria-label={copy.menuLabel}>
        <h3>{copy.menuTitle}</h3>
        <ul>
          {menu.map((row) => (
            <li key={row.kind} data-kind={row.kind}>
              <span className="home-reading-links">
                {row.links.map((link) => (
                  <a key={link.href} href={link.href} hrefLang={link.hreflang ?? undefined}>
                    {link.label}
                  </a>
                ))}
              </span>
              <small>{row.text}</small>
            </li>
          ))}
        </ul>
      </nav>
      <div className="home-reading-press">
        <div className="home-reading-notes">
          <h3>{copy.notesTitle}</h3>
          {notes.length ? (
            <ul lang="ko">
              {notes.map((note) => (
                <li key={note.href}>
                  <a href={note.href}>{note.title}</a>
                  <time dateTime={note.day}>{note.date}</time>
                  <p>{note.summary}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p>{copy.notesEmpty}</p>
          )}
          <a className="home-reading-all" href={NOTES_INDEX_PATH} hrefLang={language === "ko" ? undefined : "ko"}>
            {copy.notesAll}
          </a>
        </div>
      </div>
    </section>
  );
}
