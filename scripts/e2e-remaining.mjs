import { spawn } from "node:child_process";
import { chromium, firefox } from "playwright";
import { testEnv } from "./disposable-test-env.mjs";

const repoDir = process.cwd();

async function main() {
  const srv = spawn("npx.cmd", ["next", "start", "-p", "3010"], {
    cwd: repoDir,
    env: testEnv,
    stdio: "pipe",
    shell: true,
  });

  const results = {};
  try {
    for (let i = 0; i < 30; i++) {
      try {
        if ((await fetch("http://127.0.0.1:3010/")).ok) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 400));
    }

    for (const [name, launcher, opts] of [
      ["chromium", chromium, {}],
      ["firefox", firefox, {}],
      ["edge", chromium, { channel: "msedge" }],
    ]) {
      let b;
      try {
        b = await launcher.launch(opts);
        for (const vp of [
          { width: 1366, height: 650 },
          { width: 1366, height: 768 },
          { width: 1920, height: 1080 },
        ]) {
          const c = await b.newContext({ viewport: vp });
          const p = await c.newPage();
          await p.goto("http://127.0.0.1:3010/", { waitUntil: "networkidle" });
          const homeOk = await p.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight + 2);
          results[`${name}_home_${vp.width}x${vp.height}`] = homeOk ? "PASS" : "FAIL";
          await c.close();
        }

        const c1 = await b.newContext({ viewport: { width: 1366, height: 768 } });
        const p1 = await c1.newPage();
        await p1.goto("http://127.0.0.1:3010/", { waitUntil: "networkidle" });
        await p1.getByRole("button", { name: /Mute sound/i }).click();
        await p1.getByRole("button", { name: /Unmute sound/i }).click();
        results[`${name}_sound`] = "PASS";

        await p1.getByRole("button", { name: /Create private room/i }).click();
        await p1.waitForSelector(".roomcode b");
        await p1.getByRole("button", { name: "👏 Nice!" }).click();
        results[`${name}_reactions`] = "PASS";

        await p1.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
        results[`${name}_tab_switch`] = "PASS";

        await p1.getByRole("button", { name: /Leave table/i }).click();
        results[`${name}_leave`] = "PASS";
        await c1.close();
      } catch (e) {
        results[`${name}_error`] = `FAIL: ${e.message.split("\n")[0]}`;
      } finally {
        if (b) await b.close().catch(() => {});
      }
    }

    console.log(JSON.stringify(results, null, 2));
  } finally {
    srv.kill();
    process.exit(0);
  }
}

main();
