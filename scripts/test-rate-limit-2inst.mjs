import { spawn } from "node:child_process";
const repoDir = process.cwd();
import { testEnv } from "./disposable-test-env.mjs";

async function waitUp(url) {
  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Timeout waiting for ${url}`);
}

async function main() {
  const s1 = spawn("npx.cmd", ["next", "start", "-p", "3007"], { cwd: repoDir, env: testEnv, stdio: "pipe", shell: true });
  const s2 = spawn("npx.cmd", ["next", "start", "-p", "3008"], { cwd: repoDir, env: testEnv, stdio: "pipe", shell: true });

  try {
    await Promise.all([waitUp("http://127.0.0.1:3007/"), waitUp("http://127.0.0.1:3008/")]);
    const ip = `test-rl-${Date.now()}`;
    const statuses = [];
    // Send 10 to 3007 and 10 to 3008 (limit for create is 20/min)
    for (let i = 0; i < 20; i++) {
      const port = i % 2 === 0 ? 3007 : 3008;
      const r = await fetch(`http://127.0.0.1:${port}/api/rooms/create`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-real-ip": ip, origin: `http://127.0.0.1:${port}` },
        body: JSON.stringify({ player: { name: "RL" } }),
      });
      statuses.push(r.status);
    }
    // 21st and 22nd simultaneously across both instances must return 429
    const [r21, r22] = await Promise.all([
      fetch("http://127.0.0.1:3007/api/rooms/create", {
        method: "POST",
        headers: { "content-type": "application/json", "x-real-ip": ip, origin: "http://127.0.0.1:3007" },
        body: JSON.stringify({ player: { name: "RL" } }),
      }),
      fetch("http://127.0.0.1:3008/api/rooms/create", {
        method: "POST",
        headers: { "content-type": "application/json", "x-real-ip": ip, origin: "http://127.0.0.1:3008" },
        body: JSON.stringify({ player: { name: "RL" } }),
      }),
    ]);

    console.log("first_20_ok:", statuses.every((s) => s === 200));
    console.log("shared_429_across_2_instances:", r21.status === 429 && r22.status === 429, [r21.status, r22.status]);
  } finally {
    s1.kill();
    s2.kill();
    process.exit(0);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
