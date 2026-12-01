/**
 * 10-d design shots (temporary, design branch only): the same tables under
 * `?plate=g10d0|g10d1|g10d2|g10d3` -- 0 as it is, 1 the next scene's picture
 * carries the last table's prop, 2 one cut over the verdict, 3 both, the cut
 * only for the big moments -- at a phone and a PC, in ko, en and ja, and a
 * side-by-side composite per moment.
 *
 * The moments, all from 사건 07's first scene with the same seeded deal:
 *   bust1-slam   the first BUST, at the verdict
 *   bust1-brief  the next scene's briefing page after it
 *   bust2-slam   a second BUST in a row, at the verdict
 *   big-slam     a cash at ×32 or more, at the verdict (a seed that reaches it)
 *   big-brief    the next scene's briefing page after it
 *
 *   node scripts/g10d-shots.mjs <out dir> [langs] [sizes]
 *
 * A browser and a dev server: on the shared PC run it through .claude/locked-run.ps1;
 * on CI it runs in the pinned Playwright container (.github/workflows/g10d-shots.yml).
 */
/* global document, window, innerWidth */
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import path from "node:path";

import { chromium } from "@playwright/test";

import { COLD_OPENING_SEEN_KEY } from "../src/appConfig.js";
import { CASE_START_NODES } from "../src/gameCases.js";
import { startDebugNode } from "../tests/helpers/gameFlow.js";

const OUT = path.resolve(process.argv[2] || "g10d-shots");
const LANGS = (process.argv[3] || "ko,en,ja").split(",");
const SIZE_NAMES = (process.argv[4] || "phone,pc").split(",");
const PINNED_RUN_UUID = "00000000-0000-4000-8000-000000000000";
const OPTIONS = [0, 1, 2, 3];
const NAMES = { 0: "0 지금", 1: "1안 개선", 2: "2안 새로", 3: "3안 합침" };
const SIZES = {
  phone: { width: 390, height: 844, deviceScaleFactor: 2 },
  pc: { width: 1280, height: 800, deviceScaleFactor: 1 },
};
const CASE = "case07";
const HIDE_CHROME = `
  *, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; }
  .debug-overlay { display: none !important; }
`;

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
  const env = { ...process.env, VITE_SUPABASE_URL: "", VITE_SUPABASE_ANON_KEY: "", VITE_WEEKLY_RULE_CLOCK: "2026-01-07T12:00:00+09:00" };
  const child = spawn(process.execPath, [path.join("node_modules", "vite", "bin", "vite.js"), "--host", "127.0.0.1", "--port", String(port), "--strictPort"], { env, stdio: ["ignore", "pipe", "pipe"] });
  const url = `http://127.0.0.1:${port}`;
  for (let tries = 0; tries < 180; tries += 1) {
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

async function openContext(browser, url, size, seed) {
  const { deviceScaleFactor, ...viewport } = SIZES[size];
  const context = await browser.newContext({ baseURL: url, viewport, deviceScaleFactor, colorScheme: "light", reducedMotion: "reduce" });
  await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await context.addInitScript((key) => {
    try {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, "1");
    } catch {
      // no storage
    }
  }, COLD_OPENING_SEEN_KEY);
  await context.addInitScript(
    ({ uuid, seed }) => {
      Object.defineProperty(globalThis.crypto, "randomUUID", { configurable: true, value: () => uuid });
      let state = seed;
      Math.random = () => {
        state = (state * 1664525 + 1013904223) % 4294967296;
        return state / 4294967296;
      };
      // The verdict stays up while it is photographed: the settle after the
      // slam (GauntletStage RESOLVE_DELAY_MS, 760 and 1350) is held until released.
      const original = globalThis.setTimeout;
      const held = [];
      globalThis.__g10dHold = false;
      globalThis.__g10dRelease = () => held.splice(0).forEach((run) => run());
      globalThis.setTimeout = function hold(callback, delay, ...rest) {
        if (globalThis.__g10dHold && (delay === 760 || delay === 1350) && typeof callback === "function") {
          held.push(() => callback(...rest));
          return original(() => {}, 0);
        }
        return original(callback, delay, ...rest);
      };
    },
    { uuid: PINNED_RUN_UUID, seed },
  );
  return context;
}

async function gotoTable(page, { option, lang }) {
  const query = new URLSearchParams({ debug: "1", plate: `g10d${option}`, ...(lang !== "ko" ? { lang } : {}) });
  await page.goto(`/?${query}`);
  await startDebugNode(page, CASE, CASE_START_NODES[CASE], { navigate: false, resetStorage: false });
  await page.addStyleTag({ content: HIDE_CHROME });
}

const stage = (page) => page.getByTestId("gauntlet-stage");

async function stakeFirstCard(page) {
  await page.locator(".choices .choice:not([aria-disabled='true'])").first().click();
}

async function readMultiplier(page) {
  const text = (await page.getByTestId("gauntlet-multiplier").textContent()) ?? "";
  return Number(text.replace(/[^\d.]/g, "")) || 0;
}

/** Push until the table busts, the verdict held on screen. */
async function pushToBust(page) {
  await page.evaluate(() => {
    globalThis.__g10dHold = true;
  });
  for (let press = 0; press < 40; press += 1) {
    if ((await stage(page).getAttribute("data-status")) !== "live") break;
    await page.getByTestId("commit-push").click({ timeout: 2_000 }).catch(() => {});
  }
  await page.locator(".gx-slam").waitFor({ state: "visible", timeout: 10_000 });
  return stage(page).getAttribute("data-status");
}

/** Push to ×32 or more and cash it (a held 확정 in the danger zone), the verdict held on screen. */
async function pushToBigCash(page) {
  await page.evaluate(() => {
    globalThis.__g10dHold = true;
  });
  for (let press = 0; press < 40; press += 1) {
    if ((await stage(page).getAttribute("data-status")) !== "live") return "bust";
    if ((await readMultiplier(page)) >= 32) break;
    const gauge = await stage(page).getAttribute("data-gauge");
    await page.getByTestId("commit-push").click({ timeout: 2_000 }).catch(() => {});
    await page.waitForFunction((before) => document.querySelector("[data-testid=gauntlet-stage]")?.getAttribute("data-gauge") !== before, gauge, { timeout: 3_000 }).catch(() => {});
  }
  if ((await stage(page).getAttribute("data-status")) !== "live") return "bust";
  if ((await readMultiplier(page)) < 32) return "short";
  const cash = page.getByTestId("commit-confirm");
  if ((await cash.getAttribute("data-hold")) === null) {
    await cash.click();
  } else {
    await cash.hover();
    await page.mouse.down();
    await page.locator(".gx-slam").waitFor({ state: "visible", timeout: 10_000 });
    await page.mouse.up();
  }
  await page.locator(".gx-slam").waitFor({ state: "visible", timeout: 10_000 });
  return stage(page).getAttribute("data-status");
}

/** Release the verdict, take the reveal's next, and stop on the next scene's briefing page. */
async function toNextBriefing(page) {
  await page.evaluate(() => {
    globalThis.__g10dHold = false;
    globalThis.__g10dRelease();
  });
  await page.getByTestId("decision-next").click({ timeout: 20_000 });
  for (let pass = 0; pass < 6; pass += 1) {
    if (await page.getByTestId("scene-briefing").isVisible()) break;
    const gate = page.locator("[data-testid='act-card-continue'], [data-testid='relic-skip']").first();
    if (await gate.isVisible()) await gate.click();
    await page.waitForTimeout(500);
  }
  await page.getByTestId("scene-briefing").waitFor({ state: "visible", timeout: 20_000 });
  // Hold its reading clock, so the table does not open under the camera.
  const timer = page.getByTestId("reading-timer");
  if ((await timer.getAttribute("aria-checked")) !== "true") await timer.click();
}

async function openBriefedTable(page) {
  await page.getByTestId("open-table").click();
  await page.locator(".choices .choice:not([aria-disabled='true'])").first().waitFor({ state: "visible", timeout: 20_000 });
}

async function snap(page, tag, crop) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(250);
  const file = path.join(OUT, `${tag}.png`);
  await page.screenshot({ path: file, animations: "disabled", caret: "hide" });
  let cropFile = null;
  const box = crop ? await page.locator(crop).first().boundingBox().catch(() => null) : null;
  if (box) {
    cropFile = path.join(OUT, `${tag}-crop.png`);
    await page.screenshot({ path: cropFile, clip: { x: Math.max(0, box.x - 6), y: Math.max(0, box.y - 6), width: box.width + 12, height: box.height + 12 }, animations: "disabled", caret: "hide" });
  }
  const facts = await page.evaluate(() => ({
    cut: document.querySelector("[data-testid=slam-cut]")?.className ?? null,
    prop: document.querySelector(".gx-plate-aftermath")?.getAttribute("class") ?? null,
    stamp: Boolean(document.querySelector("[data-testid=after-stamp]")),
    sfx: document.querySelector(".gx-panel-splash .gx-sfx, .gx-slam-cut .gx-sfx")?.textContent ?? null,
    portrait: Math.round(document.querySelector(".gx-speaker-frame")?.getBoundingClientRect().height ?? 0),
    overflow: document.documentElement.scrollWidth > innerWidth,
  }));
  console.log(`${tag} ${JSON.stringify(facts)}`);
  return { tag, file, crop: cropFile, facts };
}

const SLAM_CROP = ".gx-slam";
const BRIEF_CROP = ".gx-panel-splash";

async function bustFlow(browser, url, { size, lang, option }) {
  const context = await openContext(browser, url, size, 20261201);
  const page = await context.newPage();
  const shots = [];
  try {
    await gotoTable(page, { option, lang });
    await stakeFirstCard(page);
    await pushToBust(page);
    shots.push({ moment: "bust1-slam", ...(await snap(page, `bust1-slam-${size}-${lang}-g10d${option}`, SLAM_CROP)) });
    await toNextBriefing(page);
    shots.push({ moment: "bust1-brief", ...(await snap(page, `bust1-brief-${size}-${lang}-g10d${option}`, BRIEF_CROP)) });
    await openBriefedTable(page);
    await stakeFirstCard(page);
    await pushToBust(page);
    shots.push({ moment: "bust2-slam", ...(await snap(page, `bust2-slam-${size}-${lang}-g10d${option}`, SLAM_CROP)) });
  } catch (error) {
    console.log(`bust flow ${size} ${lang} g10d${option} stopped: ${String(error).split("\n")[0]}`);
  } finally {
    await context.close();
  }
  return shots.map((shot) => ({ ...shot, size, lang, option }));
}

/** A seed whose first table reaches ×32 and cashes, found once and reused for every option. */
let bigSeed = null;

async function findBigSeed(browser, url) {
  for (let seed = 1; seed <= 24; seed += 1) {
    const context = await openContext(browser, url, "pc", seed);
    const page = await context.newPage();
    try {
      await gotoTable(page, { option: 0, lang: "ko" });
      await stakeFirstCard(page);
      const status = await pushToBigCash(page);
      console.log(`big seed ${seed}: ${status}`);
      if (status === "cashed") return seed;
    } catch (error) {
      console.log(`big seed ${seed}: ${String(error).split("\n")[0]}`);
    } finally {
      await context.close();
    }
  }
  return null;
}

async function bigFlow(browser, url, { size, lang, option }) {
  if (bigSeed === null) return [];
  const context = await openContext(browser, url, size, bigSeed);
  const page = await context.newPage();
  const shots = [];
  try {
    await gotoTable(page, { option, lang });
    await stakeFirstCard(page);
    const status = await pushToBigCash(page);
    if (status !== "cashed") throw new Error(`the big table ended ${status}`);
    shots.push({ moment: "big-slam", ...(await snap(page, `big-slam-${size}-${lang}-g10d${option}`, SLAM_CROP)) });
    await toNextBriefing(page);
    shots.push({ moment: "big-brief", ...(await snap(page, `big-brief-${size}-${lang}-g10d${option}`, BRIEF_CROP)) });
  } catch (error) {
    console.log(`big flow ${size} ${lang} g10d${option} stopped: ${String(error).split("\n")[0]}`);
  } finally {
    await context.close();
  }
  return shots.map((shot) => ({ ...shot, size, lang, option }));
}

async function composite(browser, shots, name, title, { useCrop = false, width }) {
  const cells = shots
    .map((shot) => {
      const source = useCrop && shot.crop ? shot.crop : shot.file;
      return `<figure><figcaption>${NAMES[shot.option]}</figcaption><img src="data:image/png;base64,${readFileSync(source).toString("base64")}"></figure>`;
    })
    .join("");
  const html = `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;padding:16px;background:#e9e6df;font:700 18px/1.3 sans-serif;color:#111}
    h1{font-size:20px;margin:0 0 12px}
    main{display:grid;grid-template-columns:repeat(${shots.length},auto);gap:14px;align-items:start;justify-content:start}
    figure{margin:0;background:#fff;padding:8px;border:1px solid #bbb}
    figcaption{margin-bottom:6px}
    img{display:block;width:${width}px}
  </style><h1>${title}</h1><main>${cells}</main>`;
  const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
  await page.setContent(html);
  await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode())));
  const out = path.join(OUT, "compare", name);
  await page.screenshot({ path: out, fullPage: true });
  await page.close();
  console.log(out);
}

const MOMENT_TITLES = {
  "bust1-slam": "첫 BUST 순간",
  "bust1-brief": "BUST 다음 장면 브리핑",
  "bust2-slam": "연속 BUST 순간",
  "big-slam": "×32 확정 순간",
  "big-brief": "×32 확정 다음 장면 브리핑",
};

async function main() {
  mkdirSync(path.join(OUT, "compare"), { recursive: true });
  const { child, url } = await startServer(await freePort());
  const browser = await chromium.launch();
  try {
    bigSeed = await findBigSeed(browser, url);
    console.log(`big seed: ${bigSeed}`);
    const all = [];
    for (const size of SIZE_NAMES) {
      for (const lang of LANGS) {
        for (const option of OPTIONS) {
          all.push(...(await bustFlow(browser, url, { size, lang, option })));
          all.push(...(await bigFlow(browser, url, { size, lang, option })));
        }
      }
    }
    for (const size of SIZE_NAMES) {
      for (const lang of LANGS) {
        for (const moment of Object.keys(MOMENT_TITLES)) {
          const shots = all.filter((shot) => shot.size === size && shot.lang === lang && shot.moment === moment).sort((a, b) => a.option - b.option);
          if (!shots.length) continue;
          const { width, height } = SIZES[size];
          const full = size === "phone" ? width : Math.round(width / 2);
          await composite(browser, shots, `${moment}-${size}-${lang}.png`, `10-d ${MOMENT_TITLES[moment]} · ${size} ${width}x${height} · ${lang}`, { width: full });
          if (shots.every((shot) => shot.crop)) {
            await composite(browser, shots, `${moment}-${size}-${lang}-crop.png`, `10-d ${MOMENT_TITLES[moment]} 확대 · ${size} · ${lang}`, { useCrop: true, width: size === "phone" ? 380 : 480 });
          }
        }
      }
    }
    writeFileSync(path.join(OUT, "facts.json"), JSON.stringify({ bigSeed, shots: all.map(({ tag, facts }) => ({ tag, ...facts })) }, null, 2));
  } finally {
    await browser.close();
    child.kill();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
