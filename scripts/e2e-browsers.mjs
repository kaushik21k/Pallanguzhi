import { spawn } from "node:child_process";
import { chromium, firefox } from "playwright";

const repoDir = process.cwd();

async function main() {
  const srv = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3009"], {
    cwd: repoDir,
    env: process.env,
    stdio: "ignore",
  });

  let ready = false;
  for (let i = 0; i < 30; i++) {
    try {
      if ((await fetch("http://127.0.0.1:3009/")).ok) { ready = true; break; }
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  if (!ready) {
    srv.kill();
    throw new Error("Local Next.js server did not become ready on port 3009.");
  }

  const results = {};
  let failed = false;
  try {
    for (const [name, launcher, opts] of [
      ["chromium", chromium, {}],
      ["firefox", firefox, {}],
      ["edge", chromium, { channel: "msedge" }],
    ]) {
      let browser;
      try {
        browser = await launcher.launch(opts);
        const c = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: "reduce" });
        const p = await c.newPage();
        for (const difficulty of ["Easy", "Casual", "Medium", "Hard", "Expert"]) {
          await p.goto("http://127.0.0.1:3009/", { waitUntil: "domcontentloaded" });
          await p.getByRole("button", { name: difficulty, exact: true }).click();
          await p.waitForSelector("canvas");
          await p.getByRole("status", { name: "Village Elder" }).getByText(`Meena Paati (${difficulty.toLowerCase()})`).waitFor();
          await p.locator('button[data-pit="0"]').click();
          await p.waitForFunction(() => {
            const text = document.querySelector(".round span")?.textContent ?? "";
            const moves = Number(text.match(/·\s*(\d+)\s+MOVES/i)?.[1] ?? 0);
            return moves >= 2;
          }, { timeout: 20000 });
          await p.getByRole("button", { name: /Leave table/i }).click();
          results[`${name}_${difficulty.toLowerCase()}`] = "PASS (player and computer moved)";
        }
        await c.close();
      } catch (e) {
        failed = true;
        results[name] = `FAIL: ${e.message.split("\n")[0]}`;
      }
      await browser?.close().catch(() => {});
    }
    console.log(JSON.stringify(results, null, 2));
  } finally {
    srv.kill();
  }
  if (failed) process.exitCode = 1;
}

main();
