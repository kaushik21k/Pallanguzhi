import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { chromium, firefox } from "playwright";

const repoDir = process.cwd();
const baseUrl = "http://127.0.0.1:3011";
const outputDir = path.join(repoDir, "artifacts", "phase-4", "browser-compatibility");
const viewports = [
  { width: 1920, height: 1080 },
  { width: 1600, height: 900 },
  { width: 1440, height: 900 },
  { width: 1366, height: 768 },
  { width: 1280, height: 720 },
];

function readLocalEnv() {
  const file = path.join(repoDir, ".env.local");
  if (!fs.existsSync(file)) return {};
  return Object.fromEntries(fs.readFileSync(file, "utf8").split(/\r?\n/).filter(Boolean).map((line) => {
    const split = line.indexOf("=");
    return split < 0 ? [line, ""] : [line.slice(0, split), line.slice(split + 1)];
  }));
}

async function waitForServer(server) {
  for (let i = 0; i < 50; i++) {
    if (server.exitCode !== null) throw new Error(`Next.js exited with code ${server.exitCode}`);
    try {
      const response = await fetch(baseUrl);
      if (response.ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw new Error("Local Next.js server did not become ready on port 3011.");
}

async function main() {
  fs.mkdirSync(outputDir, { recursive: true });
  const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3011"], {
    cwd: repoDir,
    env: { ...process.env, ...readLocalEnv() },
    stdio: "ignore",
  });
  const matrix = [];
  try {
    await waitForServer(server);
    const browserTypes = [
      { name: "chrome", launch: () => chromium.launch({ channel: "chrome" }) },
      { name: "edge", launch: () => chromium.launch({ channel: "msedge" }) },
      { name: "firefox", launch: () => firefox.launch() },
    ];

    for (const browserType of browserTypes) {
      const browser = await browserType.launch();
      const version = browser.version();
      try {
        for (const viewport of viewports) {
          const errors = [];
          const context = await browser.newContext({ viewport, reducedMotion: "no-preference" });
          const page = await context.newPage();
          page.on("pageerror", (error) => errors.push(`page: ${error.message}`));
          page.on("console", (message) => {
            if (message.type() === "error") errors.push(`console: ${message.text()}`);
          });
          const result = { browser: browserType.name, version, ...viewport, errors };
          try {
            await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
            await page.getByRole("button", { name: /How to play/i }).click();
            await page.getByRole("heading", { name: "The way we play." }).waitFor();
            await page.getByRole("button", { name: "Close" }).click();
            await page.getByRole("button", { name: "Switch theme" }).click();
            await page.getByRole("button", { name: "Switch theme" }).click();
            await page.getByRole("button", { name: "Switch language" }).click();
            await page.getByRole("button", { name: "Switch language" }).click();
            await page.getByRole("button", { name: "Mute sound" }).click();
            await page.getByRole("button", { name: "Unmute sound" }).click();
            await page.getByRole("button", { name: /Two players on one device/i }).click();
            await page.waitForSelector("canvas", { timeout: 15000 });
            await page.waitForFunction(() => document.querySelectorAll("button[data-pit]").length === 14, { timeout: 15000 });
            await page.getByRole("button", { name: "Manjadi", exact: true }).click();
            await page.getByRole("button", { name: "Fast", exact: true }).click();
            await page.getByLabel("Sound volume").fill("0.5");

            const view = await page.evaluate(() => {
              const stage = document.querySelector(".board-stage");
              const scoreboard = document.querySelector(".scoreline");
              const controls = document.querySelector(".board-controls");
              const pitButtons = [...document.querySelectorAll("button[data-pit]")];
              const rect = (element) => {
                const box = element?.getBoundingClientRect();
                return box ? { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) } : null;
              };
              return {
                scrollWidth: document.documentElement.scrollWidth,
                viewportWidth: window.innerWidth,
                documentHeight: document.documentElement.scrollHeight,
                viewportHeight: window.innerHeight,
                stage: rect(stage),
                scoreboard: rect(scoreboard),
                controls: rect(controls),
                pitCount: pitButtons.length,
                pitsVisible: pitButtons.every((button) => {
                  const box = button.getBoundingClientRect();
                  return box.width > 0 && box.height > 0 && box.right >= 0 && box.left <= window.innerWidth && box.bottom <= document.documentElement.scrollHeight;
                }),
              };
            });
            result.layout = view;
            if (view.scrollWidth > view.viewportWidth) throw new Error(`Horizontal overflow: ${view.scrollWidth}px`);
            if (!view.pitsVisible || view.pitCount !== 14) throw new Error("Board pits are missing or not visible.");

            const firstPit = page.locator('button[data-pit="0"]');
            await firstPit.focus();
            await page.keyboard.press("ArrowRight");
            if (await page.evaluate(() => document.activeElement?.getAttribute("data-pit")) !== "1") throw new Error("Board keyboard navigation did not move focus to the next pit.");
            const moveButton = page.locator('button[data-pit="0"]');
            if (await moveButton.isEnabled()) {
              await moveButton.click();
              await page.waitForTimeout(800);
            }
            await page.screenshot({
              path: path.join(outputDir, `${browserType.name}-${viewport.width}x${viewport.height}.png`),
              fullPage: true,
              animations: "disabled",
            });
            result.status = errors.length ? "FAIL" : "PASS";
            if (errors.length) result.failure = "Browser console or page errors were recorded.";
          } catch (error) {
            result.status = "FAIL";
            result.failure = error instanceof Error ? error.message.split("\n")[0] : String(error);
            await page.screenshot({
              path: path.join(outputDir, `${browserType.name}-${viewport.width}x${viewport.height}-failure.png`),
              fullPage: true,
              animations: "disabled",
            }).catch(() => undefined);
          } finally {
            matrix.push(result);
            await context.close();
          }
        }
      } finally {
        await browser.close();
      }
    }
  } finally {
    server.kill();
  }

  const summary = {
    testedAt: new Date().toISOString(),
    scope: "Local pass-and-play board and desktop layout only; no database writes or multiplayer backend exercised.",
    matrix,
  };
  fs.writeFileSync(path.join(outputDir, "results.json"), `${JSON.stringify(summary, null, 2)}\n`);
  for (const result of matrix) {
    console.log(`${result.status} ${result.browser} ${result.version} ${result.width}x${result.height}${result.failure ? ` — ${result.failure}` : ""}`);
  }
  if (matrix.length !== 15 || matrix.some((result) => result.status !== "PASS")) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
