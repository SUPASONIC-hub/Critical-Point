/* global document, getComputedStyle, innerHeight, requestAnimationFrame -- the measures run in the page. */
/**
 * 14-b DISPLAY DRAFT shots (12-03): the act card's 「금고로 기록 하나 열기」 in
 * 1·2·3안 (ActVaultBuyDraft.jsx, `?g14b=1|2|3` on the dev server), on two act
 * cards -- 사건 19 (the tallied card with the collapse line, BUST door and next
 * compensation: the longest card) and 사건 13 (a plain card) -- at
 * 360x740 ko, 390x844 en, 412x839 ja and 1280x720 ko. Each is taken twice: the
 * first screen, and the whole card (the viewport made as tall as the card).
 * Writes PNGs and overflow.json to the folder named, or the one below.
 *
 *   node scripts/capture-g14b-shots.mjs [out-dir]
 *
 * A browser and a dev server for a few minutes: run it through .claude/locked-run.ps1.
 */
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import path from "node:path";

import { chromium } from "@playwright/test";

import { COLD_OPENING_SEEN_KEY, LOCALE_KEY, STORAGE_KEY } from "../src/appConfig.js";
import { CASE_SEQUENCE, CASE_START_NODES } from "../src/gameData.js";
import { getDiscoveryClue } from "../src/gameLogic.js";
import { savedRunAt } from "../tests/helpers/seededSave.js";

const OUT_DIR = process.argv[2] ?? "D:/PRIVATES/Vibe coding/cp-archive/메모-20261203/14b-shots";
const VIEWS = [
  { name: "360x740-ko", width: 360, height: 740, lang: "ko" },
  { name: "390x844-en", width: 390, height: 844, lang: "en" },
  { name: "412x839-ja", width: 412, height: 839, lang: "ja" },
  { name: "1280x720-ko", width: 1280, height: 720, lang: "ko" },
];
const VARIANTS = ["1", "2", "3"];

const clueOf = (caseId) => getDiscoveryClue({ currentCase: caseId, challengeMatch: true, riskDelta: 2, logLength: 1 });

/** A closed case: cumulative vault, harm, one BUST in six tables. */
function closed(vault, harm) {
  return {
    burstScore: 40,
    rank: "B",
    finalHumanCost: harm,
    finalResources: { time: 0, capital: 80, trust: 60, legitimacy: 60, humanCost: 0, fatigue: 0 },
    pushRecord: { busts: 1, cashes: 5, bestMultiplier: 2.4, potBanked: Math.round(vault / 40), potLost: 0, pushes: 8, bestLogic: 0, grooveBanked: 0 },
    gauntlet: { vault, handVault: 0, tableRules: 4 },
  };
}

/** The season up to `caseId`: about 25k a case into the vault, the records of `opened` read open. */
function seasonAt(caseId, { harm, opened }) {
  const before = CASE_SEQUENCE.slice(0, CASE_SEQUENCE.indexOf(caseId));
  let vault = 0;
  const caseResults = {};
  before.forEach((id, index) => {
    vault += 22_000 + ((index * 3_700) % 9_000);
    caseResults[id] = closed(vault, harm);
  });
  const discoveredClues = before.filter((id) => opened.includes(id) || !id.startsWith("case")).map(clueOf).filter(Boolean);
  return savedRunAt(caseId, CASE_START_NODES[caseId], { dynamics: { windowIndex: 40 }, caseResults, discoveredClues });
}

const CARDS = {
  // 3막 (사건 13~18) closed with 13·16 read open: four shut. Harm 11 a case: the collapse line, the BUST door and the next compensation.
  case19: seasonAt("case19", { harm: 11, opened: ["case01", "case02", "case04", "case05", "case07", "case08", "case10", "case11", "case13", "case16"] }),
  // 2막 (사건 08~12) closed with 08·10·12 read open: two shut.
  case13: seasonAt("case13", { harm: 2, opened: ["case01", "case03", "case04", "case06", "case08", "case10", "case12"] }),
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
  const env = { ...process.env, VITE_SUPABASE_URL: "", VITE_SUPABASE_ANON_KEY: "", VITE_ENABLE_DEBUG_TOOLS: "", VITE_WEEKLY_RULE_CLOCK: "2026-01-07T12:00:00+09:00" };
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

/** What spills: the page wider than the screen, or an element of the card past the card's edge or its own box. */
function measure() {
  const page = document.querySelector(".gx-act-page");
  const box = page.getBoundingClientRect();
  const spills = [];
  for (const element of page.querySelectorAll("*")) {
    const rect = element.getBoundingClientRect();
    if (!rect.width) continue;
    const label = `${element.tagName.toLowerCase()}.${[...element.classList].join(".")} "${(element.textContent ?? "").trim().slice(0, 30)}"`;
    if (rect.right > box.right + 0.5 || rect.left < box.left - 0.5) spills.push(`past the card: ${label}`);
    if (element.scrollWidth > element.clientWidth + 1 && getComputedStyle(element).overflowX !== "visible") spills.push(`clipped: ${label}`);
  }
  const go = document.querySelector("[data-testid='act-card-continue']").getBoundingClientRect();
  const buy = document.querySelector("[data-testid='act-vault-buy']");
  return {
    pageWider: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    spills,
    continueOnFirstScreen: go.bottom <= innerHeight && go.top >= 0,
    buyShown: Boolean(buy),
    cardHeight: Math.ceil(page.scrollHeight + 48),
  };
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const { child, url } = await startServer(await freePort());
  const browser = await chromium.launch();
  const report = {};
  try {
    for (const [caseId, save] of Object.entries(CARDS)) {
      for (const view of VIEWS) {
        for (const variant of VARIANTS) {
          const context = await browser.newContext({ baseURL: url, viewport: { width: view.width, height: view.height }, deviceScaleFactor: 1, colorScheme: "light", reducedMotion: "reduce" });
          await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
          await context.addInitScript(({ saveKey, value, localeKey, lang, coldKey }) => {
            if (!sessionStorage.getItem("g14b-seeded")) {
              sessionStorage.setItem("g14b-seeded", "1");
              localStorage.clear();
              localStorage.setItem(saveKey, JSON.stringify(value));
            }
            localStorage.setItem(localeKey, lang);
            localStorage.setItem(coldKey, "1");
          }, { saveKey: STORAGE_KEY, value: save, localeKey: LOCALE_KEY, lang: view.lang, coldKey: COLD_OPENING_SEEN_KEY });
          const page = await context.newPage();
          await page.goto(`/?g14b=${variant}`);
          await page.getByTestId("resume-save").click({ timeout: 30_000 });
          await page.getByTestId("act-vault-buy").waitFor({ state: "visible", timeout: 30_000 });
          if (caseId === "case19") await page.getByTestId("act-tally").waitFor({ state: "visible", timeout: 30_000 });
          await page.addStyleTag({ content: HIDE });
          await page.evaluate(async () => {
            await document.fonts.ready;
            document.querySelector(".gx-act").scrollTop = 0;
            await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          });
          const key = `${caseId}-${variant}안-${view.name}`;
          const first = await page.evaluate(measure);
          await page.screenshot({ path: path.join(OUT_DIR, `${key}.png`), animations: "disabled", caret: "hide" });
          // The whole card: the screen as tall as the card, so nothing is scrolled out of the shot.
          if (first.cardHeight > view.height) {
            await page.setViewportSize({ width: view.width, height: first.cardHeight });
            await page.screenshot({ path: path.join(OUT_DIR, `${key}-전체.png`), animations: "disabled", caret: "hide" });
          }
          report[key] = first;
          console.log(key, first.pageWider || first.spills.length ? `SPILL ${first.spills.length}` : "ok", first.continueOnFirstScreen ? "" : "(계속 below first screen)");
          await context.close();
        }
      }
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
