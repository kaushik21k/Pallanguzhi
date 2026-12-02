import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const root = process.cwd();
const lines = fs.readFileSync(path.join(root, ".env.local"), "utf8").split(/\r?\n/).filter(Boolean);
const fileEnv = Object.fromEntries(lines.map((line) => { const i = line.indexOf("="); return [line.slice(0, i), line.slice(i + 1)]; }));
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3017"], {
  cwd: root, env: { ...process.env, ...fileEnv, PHASE3_VISUAL_FIXTURES: "1" }, stdio: "ignore",
});
const base = "http://127.0.0.1:3017";
const out = path.join(root, "artifacts", "phase-3");
const desktopOut = path.join(out, "desktop");
fs.mkdirSync(desktopOut, { recursive: true });
let browser;
try {
  let ready = false;
  for (let i = 0; i < 60; i++) {
    try { const res = await fetch(base); if (res.ok) { ready = true; break; } } catch {}
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  if (!ready) throw new Error("Next.js did not start on port 3017");
  browser = await chromium.launch({ headless: true });
  const cases = [
    ["1920x1080", 1920, 1080], ["1600x900", 1600, 900], ["1440x900", 1440, 900],
    ["1366x768", 1366, 768], ["1280x720", 1280, 720],
  ];
  for (const [name, width, height] of cases) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    await page.goto(base, { waitUntil: "domcontentloaded" });
    await page.screenshot({ path: path.join(desktopOut, `${name}-lobby.png`), fullPage: true });
    await page.getByRole("button", { name: /2-minute playable tutorial/i }).click();
    await page.waitForSelector("canvas");
    await page.screenshot({ path: path.join(desktopOut, `${name}-game-board.png`), fullPage: true });
    const dims = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }));
    if (dims.document > dims.viewport) throw new Error(`${name} game board overflows horizontally (${dims.document}/${dims.viewport})`);
    await page.getByRole("button", { name: /Leave table/i }).click();
    await page.goto(`${base}/phase-3-fixtures`, { waitUntil: "networkidle" });
    await page.screenshot({ path: path.join(desktopOut, `${name}-victory-fixture.png`), fullPage: true });
    console.log(`${name}: PASS (${dims.document}/${dims.viewport})`);
    await page.close();
  }
} finally {
  await browser?.close();
  server.kill();
}
