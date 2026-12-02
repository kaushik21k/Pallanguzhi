import { spawn } from "node:child_process";
import crypto from "node:crypto";
import path from "node:path";
import { chromium, firefox } from "playwright";
import { testEnv } from "./disposable-test-env.mjs";

const repoDir = process.cwd();
const shotDir = path.join(repoDir, "artifacts", "e2e-final");

async function main() {
  const srv = spawn("npx.cmd", ["next", "start", "-p", "3011"], {
    cwd: repoDir,
    env: testEnv,
    stdio: "pipe",
    shell: true,
  });

  const results = {};
  try {
    for (let i = 0; i < 30; i++) {
      try {
        if ((await fetch("http://127.0.0.1:3011/")).ok) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 400));
    }

    // 1. Match screen no-scroll at 1366x650, 1366x768, 1920x1080 in Chromium, Firefox, Edge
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
          await p.goto("http://127.0.0.1:3011/", { waitUntil: "networkidle" });
          if (name === "chromium" && vp.width === 1366 && vp.height === 768) {
            await p.screenshot({ path: path.join(shotDir, "final-home.png") });
          }
          await p.getByRole("button", { name: /Two players on one device/i }).click();
          await p.waitForSelector("canvas");
          const ok = await p.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight + 2);
          results[`${name}_match_${vp.width}x${vp.height}`] = ok ? "PASS" : "FAIL";
          if (name === "chromium" && vp.width === 1366 && vp.height === 768) {
            await p.screenshot({ path: path.join(shotDir, "final-match.png") });
          }
          await c.close();
        }
      } catch (e) {
        results[`${name}_err`] = `FAIL: ${e.message.split("\n")[0]}`;
      } finally {
        if (b) await b.close().catch(() => {});
      }
    }

    // 2. 65-second sustained polling & heartbeat for 2 players from same IP
    const c1 = await fetch("http://127.0.0.1:3011/api/rooms/create", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://127.0.0.1:3011", "x-real-ip": "same-ip-65s" },
      body: JSON.stringify({ player: { name: "P1" } }),
    });
    const j1 = await c1.json();
    const cookie1 = c1.headers.get("set-cookie").split(";")[0];
    const code = j1.room.code;

    const c2 = await fetch("http://127.0.0.1:3011/api/rooms/join", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://127.0.0.1:3011", "x-real-ip": "same-ip-65s" },
      body: JSON.stringify({ code, player: { name: "P2" } }),
    });
    const cookie2 = c2.headers.get("set-cookie").split(";")[0];

    let got429 = false;
    const end = Date.now() + 65_000;
    let tick = 0;
    while (Date.now() < end) {
      const resps = await Promise.all([
        fetch(`http://127.0.0.1:3011/api/rooms/state?code=${code}`, { headers: { cookie: cookie1, "x-real-ip": "same-ip-65s" } }),
        fetch(`http://127.0.0.1:3011/api/rooms/state?code=${code}`, { headers: { cookie: cookie2, "x-real-ip": "same-ip-65s" } }),
        fetch("http://127.0.0.1:3011/api/rooms/heartbeat", {
          method: "POST",
          headers: { "content-type": "application/json", cookie: cookie1, origin: "http://127.0.0.1:3011", "x-real-ip": "same-ip-65s" },
          body: JSON.stringify({ code }),
        }),
        fetch("http://127.0.0.1:3011/api/rooms/heartbeat", {
          method: "POST",
          headers: { "content-type": "application/json", cookie: cookie2, origin: "http://127.0.0.1:3011", "x-real-ip": "same-ip-65s" },
          body: JSON.stringify({ code }),
        }),
      ]);
      if (resps.some((r) => r.status === 429)) got429 = true;
      if (tick === 0) {
        const mv = await fetch("http://127.0.0.1:3011/api/rooms/move", {
          method: "POST",
          headers: { "content-type": "application/json", cookie: cookie1, origin: "http://127.0.0.1:3011", "x-real-ip": "same-ip-65s" },
          body: JSON.stringify({ code, pit: 0, moveId: crypto.randomUUID() }),
        });
        if (mv.status === 429) got429 = true;
      }
      tick++;
      await new Promise((r) => setTimeout(r, 3500));
    }
    results.sustained_65s_same_ip_no_429 = got429 ? "FAIL" : "PASS";

    console.log(JSON.stringify(results, null, 2));
  } finally {
    srv.kill();
    process.exit(0);
  }
}

main();
