/**
 * 9-e design (2026-11-30): the unlock moment under each proposal, at a phone's
 * 390x844 and a PC's 1366x768, and side-by-side composites.
 *
 *   node scripts/g9e-capture.mjs <out dir>
 *
 * Starts the dev server (the `?unlock=` switch is read on the dev server
 * only), opens each case's first briefing through the debug jump with the
 * reading clock held, and writes PNGs. A browser and a dev server for a few
 * minutes: on the shared PC run it through .claude/locked-run.ps1.
 */
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:net";
import path from "node:path";

import { chromium } from "@playwright/test";

import { ACCESSIBILITY_SETTINGS_KEY, COLD_OPENING_SEEN_KEY } from "../src/appConfig.js";

const OUT = path.resolve(process.argv[2] ?? "g9e-shots");
const PHONE = { name: "phone", viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 };
const PC = { name: "pc", viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 };
const HIDE_CHROME = `
  *, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; }
  .debug-overlay { display: none !important; }
`;
// Which briefing is each proposal's unlock moment: the stances (main, 2안: 프롤로그 05; 1안, 3안: 사건 01), and the relics (프롤로그 05 everywhere).
const VARIANTS = [
  { id: "main", label: "현재 (main)", stance: ["prologue05", "p5_start"] },
  { id: "g9e1", label: "1안 순서만", stance: ["case01", "start"] },
  { id: "g9e2", label: "2안 규칙 카드", stance: ["prologue05", "p5_start"] },
  { id: "g9e3", label: "3안 합침", stance: ["case01", "start"] },
];
const MOMENTS = [
  { id: "stance", pick: (variant) => variant.stance },
  { id: "p05", pick: () => ["prologue05", "p5_start"] },
];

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

async function openBriefing(page, variant, caseId, nodeId) {
  const query = variant === "main" ? "?debug=1" : `?debug=1&unlock=${variant}`;
  await page.goto(`/${query}`);
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.evaluate(({ key, value, cold }) => {
    localStorage.setItem(key, value);
    localStorage.setItem(cold, "1");
  }, { key: ACCESSIBILITY_SETTINGS_KEY, value: JSON.stringify({ holdReadingClock: true }), cold: COLD_OPENING_SEEN_KEY });
  await page.reload();
  await page.getByTestId("debug-case-select").selectOption(caseId);
  await page.getByTestId("debug-node-select").selectOption(nodeId);
  await page.getByTestId("debug-start-node").click();
  await page.getByTestId("scene-briefing").waitFor({ state: "visible", timeout: 30_000 });
  await page.addStyleTag({ content: HIDE_CHROME });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.querySelectorAll("img")].map((image) => image.decode().catch(() => {})));
  });
}

async function measure(page) {
  return page.evaluate(() => {
    const box = (selector) => {
      const element = document.querySelector(selector);
      if (!element) return null;
      const rect = element.getBoundingClientRect();
      return { top: Math.round(rect.top + window.scrollY), bottom: Math.round(rect.bottom + window.scrollY), height: Math.round(rect.height) };
    };
    return {
      page: document.documentElement.scrollHeight,
      overflowX: document.documentElement.scrollWidth > window.innerWidth,
      portrait: box(".gx-speaker-frame"),
      cards: box('[data-testid="unlock-cards"]'),
      panel: box('[data-testid="unlock-intro"]'),
      footer: box(".gx-comic-actions"),
    };
  });
}

async function composite(browser, files, title, outFile) {
  const page = await browser.newPage({ viewport: { width: 400, height: 400 } });
  const images = files.map(({ file, label }) => `<figure><figcaption>${label}</figcaption><img src="data:image/png;base64,${readFileSync(file).toString("base64")}"></figure>`).join("");
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>
    body { margin: 0; padding: 16px; background: #eceae4; font: 600 22px system-ui, sans-serif; color: #1d1d1b; }
    h1 { margin: 0 0 12px; font-size: 26px; }
    .row { display: flex; gap: 16px; align-items: flex-start; }
    figure { margin: 0; flex: 0 0 auto; }
    figcaption { margin-bottom: 6px; }
    img { display: block; width: ${files[0].width}px; border: 1px solid #999; background: #fff; }
  </style><h1>${title}</h1><div class="row">${images}</div>`);
  await page.evaluate(() => Promise.all([...document.images].map((image) => image.decode())));
  const size = await page.evaluate(() => ({ width: document.body.scrollWidth, height: document.body.scrollHeight }));
  await page.setViewportSize(size);
  await page.screenshot({ path: outFile, fullPage: true });
  await page.close();
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const { child, url } = await startServer(await freePort());
  const browser = await chromium.launch();
  const report = [];
  try {
    for (const device of [PHONE, PC]) {
      for (const moment of MOMENTS) {
        const shots = [];
        for (const variant of VARIANTS) {
          const [caseId, nodeId] = moment.pick(variant);
          const context = await browser.newContext({ baseURL: url, viewport: device.viewport, deviceScaleFactor: device.deviceScaleFactor, colorScheme: "light", reducedMotion: "reduce" });
          await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
          const page = await context.newPage();
          await openBriefing(page, variant.id, caseId, nodeId);
          const first = path.join(OUT, `${moment.id}-${variant.id}-${device.name}-top.png`);
          await page.screenshot({ path: first });
          const target = page.locator('[data-testid="unlock-cards"], [data-testid="unlock-intro"]').first();
          await target.scrollIntoViewIfNeeded();
          await page.evaluate(() => {
            const element = document.querySelector('[data-testid="unlock-cards"]') ?? document.querySelector('[data-testid="unlock-intro"]');
            element?.scrollIntoView({ block: "center" });
          });
          const second = path.join(OUT, `${moment.id}-${variant.id}-${device.name}-unlock.png`);
          await page.screenshot({ path: second });
          const full = path.join(OUT, `${moment.id}-${variant.id}-${device.name}-full.png`);
          await page.screenshot({ path: full, fullPage: true });
          report.push({ device: device.name, moment: moment.id, variant: variant.id, caseId, ...(await measure(page)) });
          shots.push({ variant, top: first, unlock: second, full });
          await context.close();
        }
        const width = device.name === "phone" ? 390 : 683;
        for (const kind of ["top", "unlock"]) {
          await composite(
            browser,
            shots.map((shot) => ({ file: shot[kind], label: `${shot.variant.label} · ${moment.pick(shot.variant)[0]}`, width })),
            `9-e ${moment.id === "stance" ? "자세가 열리는 순간" : "프롤로그 05 브리핑"} · ${device.name} ${device.viewport.width}x${device.viewport.height} · ${kind === "top" ? "첫 화면" : "해금 패널 위치"}`,
            path.join(OUT, `composite-${moment.id}-${device.name}-${kind}.png`),
          );
        }
      }
    }
  } finally {
    await browser.close();
    child.kill();
  }
  console.log(JSON.stringify(report, null, 1));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
