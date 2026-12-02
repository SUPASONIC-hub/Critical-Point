/**
 * 사건 18 회복 1안 shots (temporary, branch act-card-1202 only): the act card
 * of 사건 19 with its 중간 결산, a season near the collapse line (11 a case, one
 * BUST in six tables, three cases paid off), before (main, its own dev server
 * from `--before <dir>`) and after (this branch), at a phone and a PC, in one
 * language, and a side-by-side composite per size.
 *
 *   node scripts/act-card-shots.mjs <out dir> <lang> <before dir>
 *
 * A browser and two dev servers: on CI it runs in the pinned Playwright
 * container (.github/workflows/act-card-shots.yml), one job per language.
 */
/* global document, innerHeight, innerWidth */
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import path from "node:path";

import { chromium } from "@playwright/test";

import { COLD_OPENING_SEEN_KEY } from "../src/appConfig.js";
import { CASE_SEQUENCE, CASE_START_NODES } from "../src/gameData.js";
import { PAY_LADDER } from "../src/gauntlet/settlementPay.js";
import { savedRunAt } from "../tests/helpers/seededSave.js";
import { TEST_STORAGE_KEYS } from "../tests/helpers/storage.js";

const OUT = path.resolve(process.argv[2] || "act-card-shots");
const LANG = process.argv[3] || "ko";
const BEFORE = path.resolve(process.argv[4] || "before");
const SIZES = {
  phone: { width: 390, height: 844, deviceScaleFactor: 2 },
  pc: { width: 1280, height: 800, deviceScaleFactor: 1 },
};
const CASE = "case19";
const HIDE_CHROME = `
  *, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; }
  .debug-overlay { display: none !important; }
`;

/** A closed case 11 a case, one BUST in six tables; the first three paid off (harm 1 each). */
const summary = (index) => ({
  burstScore: 40,
  rank: "B",
  finalHumanCost: 11,
  finalResources: { time: 0, capital: 80, trust: 60, legitimacy: 55, humanCost: 11, fatigue: 0 },
  pushRecord: { busts: 1, cashes: 5, bestMultiplier: 8, potBanked: 1200 + 100 * index, potLost: 0, pushes: 8, bestLogic: 0, grooveBanked: 0 },
  logicRecord: { windows: 6, keeps: 0, breaks: 0, busts: 1, best: 2 },
  ...(index < 3 ? { covered: { cost: PAY_LADDER[index], harm: 1 } } : {}),
});
const closed = CASE_SEQUENCE.slice(0, CASE_SEQUENCE.indexOf(CASE));
const SAVE = savedRunAt(CASE, CASE_START_NODES[CASE], { dynamics: { windowIndex: 40 }, caseResults: Object.fromEntries(closed.map((caseId, index) => [caseId, summary(index)])) });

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

async function startServer(root) {
  const port = await freePort();
  const env = { ...process.env, VITE_SUPABASE_URL: "", VITE_SUPABASE_ANON_KEY: "", VITE_WEEKLY_RULE_CLOCK: "2026-01-07T12:00:00+09:00" };
  const child = spawn(process.execPath, [path.join(root, "node_modules", "vite", "bin", "vite.js"), "--host", "127.0.0.1", "--port", String(port), "--strictPort"], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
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

async function shoot(browser, url, size, side) {
  const { deviceScaleFactor, ...viewport } = SIZES[size];
  const context = await browser.newContext({ baseURL: url, viewport, deviceScaleFactor, colorScheme: "light", reducedMotion: "reduce" });
  await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await context.addInitScript(
    ({ key, value, cold }) => {
      if (sessionStorage.getItem("shots-seeded")) return;
      sessionStorage.setItem("shots-seeded", "1");
      localStorage.clear();
      localStorage.setItem(key, JSON.stringify(value));
      localStorage.setItem(cold, "1");
    },
    { key: TEST_STORAGE_KEYS.save, value: SAVE, cold: COLD_OPENING_SEEN_KEY },
  );
  const page = await context.newPage();
  const tag = `${CASE}-${size}-${LANG}-${side}`;
  try {
    await page.goto(LANG === "ko" ? "/" : `/?lang=${LANG}`);
    await page.getByTestId("resume-save").click();
    const tally = page.getByTestId("act-tally");
    await tally.waitFor({ state: "visible", timeout: 60_000 });
    await page.addStyleTag({ content: HIDE_CHROME });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(400);
    const file = path.join(OUT, `${tag}.png`);
    await page.screenshot({ path: file, fullPage: true, animations: "disabled", caret: "hide" });
    const crop = path.join(OUT, `${tag}-tally.png`);
    await tally.screenshot({ path: crop, animations: "disabled", caret: "hide" });
    const facts = await page.evaluate(() => {
      const box = (selector) => document.querySelector(selector)?.getBoundingClientRect();
      const go = box("[data-testid=act-card-continue]");
      return {
        line: document.querySelector("[data-testid=act-tally-collapse]")?.textContent ?? null,
        bust: document.querySelector("[data-testid=act-tally-bust]")?.textContent ?? null,
        tallyHeight: Math.round(box("[data-testid=act-tally]")?.height ?? 0),
        continueBottom: go ? Math.round(go.bottom) : null,
        continueOnScreen: go ? go.bottom <= innerHeight : null,
        overflow: document.documentElement.scrollWidth > innerWidth,
      };
    });
    console.log(`${tag} ${JSON.stringify(facts)}`);
    return { tag, side, size, file, crop, facts };
  } catch (error) {
    console.log(`${tag} stopped: ${String(error).split("\n")[0]}`);
    return null;
  } finally {
    await context.close();
  }
}

async function composite(browser, shots, name, title, width) {
  const cells = shots
    .map((shot) => `<figure><figcaption>${shot.side === "before" ? "전 (main)" : "후 (1안)"}</figcaption><img src="data:image/png;base64,${readFileSync(shot.use).toString("base64")}"></figure>`)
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

async function main() {
  mkdirSync(path.join(OUT, "compare"), { recursive: true });
  const servers = { before: await startServer(BEFORE), after: await startServer(process.cwd()) };
  const browser = await chromium.launch();
  try {
    const all = [];
    for (const size of Object.keys(SIZES)) {
      for (const side of ["before", "after"]) {
        const shot = await shoot(browser, servers[side].url, size, side);
        if (shot) all.push(shot);
      }
    }
    for (const size of Object.keys(SIZES)) {
      const shots = all.filter((shot) => shot.size === size);
      if (!shots.length) continue;
      const { width, height } = SIZES[size];
      await composite(browser, shots.map((shot) => ({ ...shot, use: shot.file })), `${size}-${LANG}.png`, `막 결산 카드 (사건 19) · ${size} ${width}x${height} · ${LANG}`, size === "phone" ? width : Math.round(width / 2));
      await composite(browser, shots.map((shot) => ({ ...shot, use: shot.crop })), `${size}-${LANG}-tally.png`, `중간 결산만 · ${size} · ${LANG}`, size === "phone" ? 380 : 560);
    }
    writeFileSync(path.join(OUT, `facts-${LANG}.json`), JSON.stringify(all.map(({ tag, facts }) => ({ tag, ...facts })), null, 2));
    if (all.length < 4) throw new Error(`only ${all.length} of 4 shots`);
  } finally {
    await browser.close();
    for (const { child } of Object.values(servers)) child.kill();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
