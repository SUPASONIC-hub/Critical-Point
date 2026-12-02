/**
 * 11-e design shots (temporary, design branch only): the same case played
 * under `?steps=g11e0|g11e1|g11e2|g11e3` -- 0 as it is, 1 the step under the
 * pot's label and the 결재 판's label filled, 2 a row of boxes over the HUD and
 * a band on the 결재 판, 3 1's step and 2's band -- at a phone and a PC, in
 * one language, and a side-by-side composite per moment.
 *
 * The moments, from 사건 01's first scene with the same seeded deal, each
 * table cashed after one push:
 *   first   the case's first table, a card staked
 *   second  its second table
 *   sign    its 결재 판
 *
 *   node scripts/g11e-shots.mjs <out dir> <lang> [sizes]
 *
 * A browser and a dev server: on CI it runs in the pinned Playwright container
 * (.github/workflows/g11e-shots.yml), one job per language.
 */
/* global document, window, innerWidth */
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import path from "node:path";

import { chromium } from "@playwright/test";

import { COLD_OPENING_SEEN_KEY } from "../src/appConfig.js";
import { CASE_START_NODES } from "../src/gameCases.js";
import { cashStakedCard, dismissProtocolBreach, startDebugNode } from "../tests/helpers/gameFlow.js";

const OUT = path.resolve(process.argv[2] || "g11e-shots");
const LANG = process.argv[3] || "ko";
const SIZE_NAMES = (process.argv[4] || "phone,pc").split(",");
const PINNED_RUN_UUID = "00000000-0000-4000-8000-000000000000";
const OPTIONS = [0, 1, 2, 3];
const NAMES = { 0: "0 지금", 1: "1안 다듬기", 2: "2안 새로", 3: "3안 섞기" };
const SIZES = {
  phone: { width: 390, height: 844, deviceScaleFactor: 2 },
  pc: { width: 1280, height: 800, deviceScaleFactor: 1 },
};
const CASE = "case01";
const SEED = 20261202;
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

async function openContext(browser, url, size) {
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
    },
    { uuid: PINNED_RUN_UUID, seed: SEED },
  );
  return context;
}

const stage = (page) => page.getByTestId("gauntlet-stage");

async function snap(page, tag) {
  await page.addStyleTag({ content: HIDE_CHROME });
  await page.evaluate(async () => {
    await document.fonts.ready;
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(250);
  const file = path.join(OUT, `${tag}.png`);
  await page.screenshot({ path: file, animations: "disabled", caret: "hide" });
  // The crop: the HUD with whatever this option puts over it.
  const box = await page.evaluate(() => {
    const parts = [".gx-step-boxes", ".gx-sign-band", ".gx-hud"].map((selector) => document.querySelector(selector)?.getBoundingClientRect()).filter(Boolean);
    if (!parts.length) return null;
    const top = Math.min(...parts.map((r) => r.top));
    const left = Math.min(...parts.map((r) => r.left));
    const right = Math.max(...parts.map((r) => r.right));
    const bottom = Math.max(...parts.map((r) => r.bottom));
    return { x: left, y: top, width: right - left, height: bottom - top };
  });
  let crop = null;
  if (box) {
    crop = path.join(OUT, `${tag}-crop.png`);
    await page.screenshot({ path: crop, clip: { x: Math.max(0, box.x - 6), y: Math.max(0, box.y - 6), width: box.width + 12, height: box.height + 12 }, animations: "disabled", caret: "hide" });
  }
  const facts = await page.evaluate(() => {
    const hud = document.querySelector(".gx-hud")?.getBoundingClientRect();
    const hand = [...document.querySelectorAll(".choices .choice")].at(-1)?.getBoundingClientRect();
    const bar = document.querySelector(".gx-actions, .gx-action-bar")?.getBoundingClientRect();
    return {
      step: document.querySelector("[data-testid=gauntlet-stage]")?.getAttribute("data-case-step") ?? null,
      mark: document.querySelector("[data-testid=gauntlet-board-mark]")?.getAttribute("data-mark") ?? null,
      label: document.querySelector("[data-testid=gauntlet-board-mark]")?.textContent ?? null,
      line: document.querySelector("[data-testid=case-step]")?.textContent ?? null,
      band: document.querySelector("[data-testid=sign-band]")?.textContent ?? null,
      hudTop: Math.round(hud?.top ?? 0),
      hudHeight: Math.round(hud?.height ?? 0),
      handBottom: Math.round(hand?.bottom ?? 0),
      barTop: bar ? Math.round(bar.top) : null,
      portrait: Math.round(document.querySelector(".gx-speaker-frame, .gx-portrait")?.getBoundingClientRect().height ?? 0),
      overflow: document.documentElement.scrollWidth > innerWidth,
    };
  });
  console.log(`${tag} ${JSON.stringify(facts)}`);
  return { tag, file, crop, facts };
}

async function stakeFirstCard(page) {
  await page.locator(".choices .choice:not([aria-disabled='true'])").first().click();
}

/** The case from its start: each table's card staked, photographed where asked, cashed after a push. */
async function playCase(browser, url, { size, option }) {
  const context = await openContext(browser, url, size);
  const page = await context.newPage();
  const shots = [];
  try {
    const query = new URLSearchParams({ debug: "1", steps: `g11e${option}`, ...(LANG !== "ko" ? { lang: LANG } : {}) });
    await page.goto(`/?${query}`);
    await startDebugNode(page, CASE, CASE_START_NODES[CASE], { navigate: false, resetStorage: false });
    for (let table = 1; table <= 16; table += 1) {
      await dismissProtocolBreach(page);
      if (await page.locator(".result-page, .ending-sequence").count()) break;
      await page.locator(".choices .choice:not([aria-disabled='true'])").first().waitFor({ state: "visible", timeout: 30_000 });
      const [at, of] = ((await stage(page).getAttribute("data-case-step")) ?? "").split("/");
      const sign = (await page.getByTestId("gauntlet-board-mark").getAttribute("data-mark")) === "sign" || (Boolean(at) && at === of);
      await stakeFirstCard(page);
      const moment = sign ? "sign" : table === 1 ? "first" : table === 2 ? "second" : null;
      if (moment) shots.push({ moment, ...(await snap(page, `${moment}-${size}-${LANG}-g11e${option}`)) });
      if (sign) break;
      await cashStakedCard(page);
      const next = page.getByTestId("decision-next");
      await next.or(page.locator(".result-page, .ending-sequence")).first().waitFor({ state: "visible", timeout: 30_000 });
      if (await next.isVisible()) await next.click();
      await page.locator(".decision-reveal-backdrop").waitFor({ state: "detached", timeout: 30_000 }).catch(() => {});
    }
  } catch (error) {
    console.log(`play ${size} ${LANG} g11e${option} stopped: ${String(error).split("\n")[0]}`);
  } finally {
    await context.close();
  }
  return shots.map((shot) => ({ ...shot, size, option }));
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

const MOMENT_TITLES = { first: "사건 첫 판", second: "사건 둘째 판", sign: "결재 판(사건 마지막 판)" };

async function main() {
  mkdirSync(path.join(OUT, "compare"), { recursive: true });
  const { child, url } = await startServer(await freePort());
  const browser = await chromium.launch();
  try {
    const all = [];
    for (const size of SIZE_NAMES) {
      for (const option of OPTIONS) all.push(...(await playCase(browser, url, { size, option })));
    }
    for (const size of SIZE_NAMES) {
      for (const moment of Object.keys(MOMENT_TITLES)) {
        const shots = all.filter((shot) => shot.size === size && shot.moment === moment).sort((a, b) => a.option - b.option);
        if (!shots.length) continue;
        const { width, height } = SIZES[size];
        await composite(browser, shots, `${moment}-${size}-${LANG}.png`, `11-e ${MOMENT_TITLES[moment]} · ${size} ${width}x${height} · ${LANG}`, { width: size === "phone" ? width : Math.round(width / 2) });
        if (shots.every((shot) => shot.crop)) {
          await composite(browser, shots, `${moment}-${size}-${LANG}-crop.png`, `11-e ${MOMENT_TITLES[moment]} 확대 · ${size} · ${LANG}`, { useCrop: true, width: size === "phone" ? 380 : 520 });
        }
      }
    }
    writeFileSync(path.join(OUT, `facts-${LANG}.json`), JSON.stringify(all.map(({ tag, facts }) => ({ tag, ...facts })), null, 2));
  } finally {
    await browser.close();
    child.kill();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
