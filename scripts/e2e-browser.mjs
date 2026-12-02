import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { testEnv } from "./disposable-test-env.mjs";

const repoDir = process.cwd();

const BASE = "http://127.0.0.1:3006";
const shotDir = path.join(repoDir, "artifacts", "e2e");
fs.mkdirSync(shotDir, { recursive: true });

async function main() {
  // Spawn the Next.js process directly so cleanup can stop the same process
  // instead of leaving an npm/cmd descendant holding the Playwright pipes open.
  const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3006"], {
    cwd: repoDir,
    env: testEnv,
    stdio: "ignore",
  });

  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch(`${BASE}/`);
      if (r.ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }

  const browser = await chromium.launch();
  const errors = [];
  const results = {};

  try {
    // 1. Viewports & Themes & Languages & Local/AI/Tutorial
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 650 } });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });

    // The app can start room polling after hydration, so networkidle is not a reliable page-ready signal.
    await page.goto(BASE, { waitUntil: "domcontentloaded" });
    await page.screenshot({ path: path.join(shotDir, "e2e-home-1366x650.png") });

    // Tamil toggle & Evening theme
    await page.getByRole("button", { name: "Switch language" }).click();
    await page.getByRole("button", { name: "Switch theme" }).click();
    await page.getByRole("button", { name: "Switch language" }).click(); // back to EN
    results["tamil_and_themes"] = "PASS";

    // Tutorial (3 steps)
    await page.getByRole("button", { name: /2-minute playable tutorial/i }).click();
    await page.waitForSelector("canvas");
    const canvasCount = await page.locator("canvas").count();
    if (canvasCount !== 1) throw new Error(`Expected 1 PixiJS canvas, got ${canvasCount}`);
    await page.screenshot({ path: path.join(shotDir, "e2e-pixi-board.png") });
    await page.getByRole("button", { name: /Leave table/i }).click();
    results["tutorial_and_pixi_canvas"] = "PASS";

    // Local 2-player + Skip + Keyboard + Sound
    await page.getByRole("button", { name: /Two players on one device/i }).click();
    await page.getByRole("button", { name: "Skip" }).click();
    await page.getByRole("button", { name: /Mute sound/i }).click();
    const pit1 = page.locator('button[data-pit="0"]');
    await pit1.focus();
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: /Leave table/i }).click();
    results["local_keyboard_skip_mute"] = "PASS";

    // Computer Easy
    await page.getByRole("button", { name: "Easy" }).click();
    await page.locator('button[data-pit="0"]').click();
    await page.waitForTimeout(800);
    await page.getByRole("button", { name: /Leave table/i }).click();
    results["computer_ai_easy"] = "PASS";
    await ctx.close();

    // 2. Two-browser-context Online Play
    const ctxA = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const ctxB = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();
    const apiResponses = [];
    pageB.on("response", async (response) => {
      if (response.url().includes("/api/rooms/join")) {
        apiResponses.push({ status: response.status(), body: await response.text().catch(() => "") });
      }
    });

    await pageA.goto(BASE, { waitUntil: "domcontentloaded" });
    await pageA.getByRole("button", { name: /Create private room/i }).click();
    await pageA.waitForSelector(".roomcode b");
    const roomCode = (await pageA.locator(".roomcode b").innerText()).trim();

    await pageB.goto(`${BASE}?room=${roomCode}`, { waitUntil: "domcontentloaded" });
    await pageB.waitForFunction(() => {
      const join = Array.from(document.querySelectorAll("button")).find((button) => button.textContent?.trim() === "Join");
      return !!join && !join.disabled;
    });
    await pageB.getByRole("button", { name: "Join" }).click();
    await pageB.waitForFunction(() => document.querySelectorAll('button[data-pit]').length === 14, { timeout: 10000 }).catch(() => {});
    if ((await pageB.locator('button[data-pit]').count()) !== 14) {
      await pageB.screenshot({ path: path.join(shotDir, "e2e-online-join-failure.png") });
      throw new Error(`Invite join did not render all 14 pits. API: ${JSON.stringify(apiResponses)}; alerts: ${await pageB.locator('[role="alert"]').allTextContents()}`);
    }

    // Host plays Pit 1
    await pageA.locator('button[data-pit="0"]').click();
    await pageA.waitForTimeout(1200);
    await pageA.reload({ waitUntil: "networkidle" });
    await pageA.waitForSelector("canvas");
    await pageA.screenshot({ path: path.join(shotDir, "e2e-online-host.png") });
    await pageA.getByRole("button", { name: /Leave table/i }).click();
    await pageB.getByRole("button", { name: /Leave table/i }).click();

    results["online_two_contexts_invite_reconnect"] = "PASS";

    // 3. Random matchmaking with two independent guest identities.
    const matchCtxA = await browser.newContext();
    const matchCtxB = await browser.newContext();
    const matchPageA = await matchCtxA.newPage();
    const matchPageB = await matchCtxB.newPage();
    matchPageA.on("pageerror", (e) => errors.push(e.message));
    matchPageB.on("pageerror", (e) => errors.push(e.message));
    await Promise.all([matchPageA.goto(BASE, { waitUntil: "domcontentloaded" }), matchPageB.goto(BASE, { waitUntil: "domcontentloaded" })]);
    for (const page of [matchPageA, matchPageB]) {
      await page.waitForFunction(() => {
        const button = Array.from(document.querySelectorAll("button")).find((item) => item.textContent?.includes("Find a player"));
        return !!button && !button.disabled;
      });
    }
    await Promise.all([
      matchPageA.getByRole("button", { name: /Find a player/i }).click(),
      matchPageB.getByRole("button", { name: /Find a player/i }).click(),
    ]);
    await Promise.all([matchPageA.waitForSelector(".game-head"), matchPageB.waitForSelector(".game-head")]);
    const [matchCodeA, matchCodeB] = await Promise.all([
      matchPageA.locator(".roomcode b").innerText(),
      matchPageB.locator(".roomcode b").innerText(),
    ]);
    const [seatA, seatB] = await Promise.all([
      matchPageA.locator(".scoreplayer small").allTextContents(),
      matchPageB.locator(".scoreplayer small").allTextContents(),
    ]);
    if (matchCodeA.trim() !== matchCodeB.trim() || JSON.stringify(seatA) === JSON.stringify(seatB)) {
      throw new Error(`Random matchmaking did not pair opposite seats in one room: ${matchCodeA}/${matchCodeB}; ${JSON.stringify(seatA)}/${JSON.stringify(seatB)}`);
    }
    await Promise.all([
      matchPageA.getByRole("button", { name: /Leave table/i }).click(),
      matchPageB.getByRole("button", { name: /Leave table/i }).click(),
    ]);
    await matchCtxA.close();
    await matchCtxB.close();
    results["online_two_contexts_random_matchmaking"] = "PASS";
    results["console_errors"] = errors.length === 0 ? "PASS (0)" : `FAIL (${errors.length})`;

    await ctx.close();
    await ctxA.close();
    await ctxB.close();
    console.log(JSON.stringify(results, null, 2));
  } finally {
    await browser.close();
    server.kill();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
