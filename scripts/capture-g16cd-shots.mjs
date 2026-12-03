/* global document, getComputedStyle, innerHeight, innerWidth, requestAnimationFrame -- the measures run in the page. */
/**
 * 16-c·16-d DISPLAY DRAFT shots (12-03): 1·2·3안 of the first-hour mirror on
 * 사건 05's result screen (`?mirror=`), of the season's seat on the return
 * block after four days away (`?returnseat=`), and once the act card of 사건
 * 19 with the BUST door read from 0.8 of the third door. At 360x740 ko,
 * 390x844 en, 412x839 ja, 740x360 ko and 1280x720 ko. Writes PNGs and
 * overflow.json to the folder named, or the one below.
 *
 *   node scripts/capture-g16cd-shots.mjs [out-dir]
 *
 * A browser and a dev server for a few minutes: run it through .claude/locked-run.ps1.
 */
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import path from "node:path";

import { chromium } from "@playwright/test";

import { COLD_OPENING_SEEN_KEY, LAST_VISIT_KEY, LOCALE_KEY, STORAGE_KEY } from "../src/appConfig.js";
import { CASE_RESULT_NODES, CASE_SEQUENCE, CASE_START_NODES } from "../src/gameData.js";
import { savedRunAt } from "../tests/helpers/seededSave.js";

const OUT_DIR = process.argv[2] ?? "D:/PRIVATES/Vibe coding/cp-archive/메모-20261203/16cd-shots";
const VIEWS = [
  { name: "360x740-ko", width: 360, height: 740, lang: "ko" },
  { name: "390x844-en", width: 390, height: 844, lang: "en" },
  { name: "412x839-ja", width: 412, height: 839, lang: "ja" },
  { name: "740x360-ko", width: 740, height: 360, lang: "ko" },
  { name: "1280x720-ko", width: 1280, height: 720, lang: "ko" },
];
const VARIANTS = ["1", "2", "3"];
const DAY = 24 * 60 * 60 * 1000;

/** A closed case: harm, BUSTs and cashes. */
function closed(harm, busts, cashes) {
  return {
    burstScore: 40,
    rank: "B",
    finalHumanCost: harm,
    finalResources: { time: 0, capital: 80, trust: 58, legitimacy: 61, humanCost: 0, fatigue: 0 },
    pushRecord: { busts, cashes, bestMultiplier: 2.4, potBanked: 600, potLost: 200, pushes: 8, bestLogic: 0, grooveBanked: 0 },
    gauntlet: { vault: 20_000, handVault: 0, tableRules: 4 },
  };
}

/** Every case before `caseId` (and `caseId` itself with `through`) closed by `make(index)`. */
function results(caseId, make, through = false) {
  const end = CASE_SEQUENCE.indexOf(caseId) + (through ? 1 : 0);
  return Object.fromEntries(CASE_SEQUENCE.slice(0, end).map((id, index) => [id, make(index)]));
}

const SCENES = {
  // 사건 05 closed: ten cases, 71 tables, 24 BUSTs (33%: near the 40% door), harm 2 a case -- a first-timer who does not listen yet.
  mirror: () => savedRunAt("case05", CASE_RESULT_NODES.case05, {
    completedCases: CASE_SEQUENCE.slice(0, CASE_SEQUENCE.indexOf("case05") + 1),
    caseResults: results("case05", (index) => closed(2, index % 5 < 4 ? 2 : 3, index % 2 ? 5 : 4), true),
    started: false,
    paused: true,
  }),
  // The act card of 사건 19: harm 3 a case (no collapse line), BUSTs 35% -- the door reads from 32%.
  act: () => savedRunAt("case19", CASE_START_NODES.case19, {
    dynamics: { windowIndex: 40 },
    caseResults: results("case19", (index) => closed(3, index % 3 === 0 ? 3 : 2, 4)),
  }),
  // Back after four days at 사건 27: harm 9.6 a case (73% of the line, 13 from RULES_MARK 13), BUSTs 2 of 8.
  seat: () => savedRunAt("case27", CASE_START_NODES.case27, {
    caseResults: results("case27", (index) => closed(index % 5 === 0 ? 12 : 9, 2, 6)),
    started: true,
    paused: false,
    savedAt: new Date(Date.now() - 4 * DAY).toISOString(),
  }),
};

const HIDE = `*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; } .debug-overlay { display: none !important; }`;

const freePort = () =>
  new Promise((resolve, reject) => {
    const server = createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

async function startServer(port) {
  const env = { ...process.env, VITE_SUPABASE_URL: "", VITE_SUPABASE_ANON_KEY: "", VITE_ENABLE_DEBUG_TOOLS: "", VITE_WEEKLY_RULE_CLOCK: "2026-12-03T12:00:00+09:00" };
  const child = spawn(process.execPath, [path.join("node_modules", "vite", "bin", "vite.js"), "--host", "127.0.0.1", "--port", String(port), "--strictPort"], { env, stdio: ["ignore", "pipe", "pipe"] });
  const url = `http://127.0.0.1:${port}`;
  for (let tries = 0; tries < 120; tries += 1) {
    try {
      if ((await fetch(url)).ok) return { child, url };
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  child.kill();
  throw new Error(`no dev server at ${url}`);
}

/** What spills: the page wider than the screen, or an element of the target past its box or clipped. Also whether a portrait shows. */
function measure(selector) {
  const target = document.querySelector(selector);
  if (!target) return { missing: true };
  const box = target.getBoundingClientRect();
  const spills = [];
  for (const element of [target, ...target.querySelectorAll("*")]) {
    const rect = element.getBoundingClientRect();
    if (!rect.width || element.closest(".sr-only")) continue;
    const label = `${element.tagName.toLowerCase()}.${[...element.classList].join(".")} "${(element.textContent ?? "").trim().slice(0, 30)}"`;
    if (element !== target && (rect.right > box.right + 0.5 || rect.left < box.left - 0.5)) spills.push(`past the box: ${label}`);
    if (rect.right > innerWidth + 0.5) spills.push(`past the screen: ${label}`);
    if (element.scrollWidth > element.clientWidth + 1 && getComputedStyle(element).overflowX !== "visible") spills.push(`clipped: ${label}`);
  }
  const portrait = [...document.querySelectorAll("img")].some((img) => /portrait|face|speaker/i.test(`${img.className} ${img.parentElement?.className ?? ""} ${img.src}`) && img.getBoundingClientRect().width > 0);
  return {
    pageWider: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    spills,
    height: Math.round(box.height),
    onFirstScreen: box.top >= 0 && box.bottom <= innerHeight,
    portrait,
    text: (target.innerText ?? "").replace(/\s+/g, " ").slice(0, 240),
  };
}

const settle = (page) =>
  page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });

async function shoot(browser, url, view, { scene, query, key, open, selector, wait, report }) {
  const context = await browser.newContext({ baseURL: url, viewport: { width: view.width, height: view.height }, deviceScaleFactor: 1, colorScheme: "light", reducedMotion: "reduce" });
  await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await context.addInitScript(({ saveKey, value, localeKey, lang, coldKey, visitKey, visit }) => {
    if (!sessionStorage.getItem("g16-seeded")) {
      sessionStorage.setItem("g16-seeded", "1");
      localStorage.clear();
      localStorage.setItem(saveKey, JSON.stringify(value));
      if (visit) localStorage.setItem(visitKey, JSON.stringify({ at: visit, sides: [] }));
    }
    localStorage.setItem(localeKey, lang);
    localStorage.setItem(coldKey, "1");
  }, { saveKey: STORAGE_KEY, value: SCENES[scene](), localeKey: LOCALE_KEY, lang: view.lang, coldKey: COLD_OPENING_SEEN_KEY, visitKey: LAST_VISIT_KEY, visit: scene === "seat" ? Date.now() - 4 * DAY : 0 });
  const page = await context.newPage();
  try {
    await page.goto(`/?${query}`);
    await open(page);
    await page.locator(wait ?? selector).first().waitFor({ state: "visible", timeout: 30_000 });
    await page.addStyleTag({ content: HIDE });
    await settle(page);
    await page.locator(selector).first().evaluate((element) => element.scrollIntoView({ block: "center" }));
    await settle(page);
    const result = await page.evaluate(measure, selector);
    await page.screenshot({ path: path.join(OUT_DIR, `${key}.png`), animations: "disabled", caret: "hide" });
    report[key] = result;
    console.log(key, result.missing ? "MISSING" : result.pageWider || result.spills.length ? `SPILL ${result.spills.length}` : "ok", result.portrait ? "portrait" : "");
  } catch (error) {
    report[key] = { error: String(error).slice(0, 300) };
    console.log(key, "ERROR", String(error).slice(0, 200));
    await page.screenshot({ path: path.join(OUT_DIR, `${key}-오류.png`) }).catch(() => {});
  } finally {
    await context.close();
  }
}

const resume = async (page) => page.getByTestId("resume-save").click({ timeout: 30_000 });

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const { child, url } = await startServer(await freePort());
  const browser = await chromium.launch();
  const report = {};
  const only = process.env.G16_ONLY ?? "";
  try {
    for (const view of VIEWS) {
      for (const variant of VARIANTS) {
        if (!only || only.includes("mirror")) await shoot(browser, url, view, { scene: "mirror", query: `mirror=${variant}`, key: `16c-${variant}안-${view.name}`, open: resume, selector: "[data-testid='first-hour-mirror']", report });
        if (!only || only.includes("seat")) await shoot(browser, url, view, { scene: "seat", query: `returnseat=${variant}`, key: `16d-${variant}안-${view.name}`, open: async () => {}, selector: variant === "2" ? "[data-testid='return-seat']" : "[data-testid='since-last-card']", wait: "[data-testid='return-seat']", report });
      }
      if (!only || only.includes("act")) await shoot(browser, url, view, { scene: "act", query: "mirror=1", key: `16c-막카드-공통-${view.name}`, open: resume, selector: "[data-testid='act-tally-bust']", report });
    }
  } finally {
    await browser.close();
    child.kill();
    writeFileSync(path.join(OUT_DIR, "overflow.json"), JSON.stringify(report, null, 2));
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
