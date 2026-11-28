import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const TEST_PROJECT_URL = "https://vgbprsgfptditpcrnwvz.supabase.co";
const repoDir = process.cwd();
const envLines = fs.readFileSync(path.join(repoDir, ".env.local"), "utf8").split(/\r?\n/).filter(Boolean);
const env = Object.fromEntries(
  envLines.map((l) => {
    const idx = l.indexOf("=");
    return [l.slice(0, idx), l.slice(idx + 1)];
  })
);

if (env.NEXT_PUBLIC_SUPABASE_URL !== TEST_PROJECT_URL) {
  console.error("REFUSED: NEXT_PUBLIC_SUPABASE_URL does not match the allowed test project.");
  process.exit(1);
}

const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const BASE = "http://127.0.0.1:3005";

function extractCookie(res) {
  const setCookie = res.headers.get("set-cookie");
  return setCookie ? setCookie.split(";")[0] : null;
}

async function api(route, { method = "POST", body, cookie, origin = BASE } = {}) {
  const headers = { "content-type": "application/json" };
  if (cookie) headers.cookie = cookie;
  if (origin !== null) headers.origin = origin;
  const res = await fetch(`${BASE}/api/rooms/${route}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json, cookie: extractCookie(res) };
}

async function main() {
  const server = spawn("npx.cmd", ["next", "start", "-p", "3005"], {
    cwd: repoDir,
    env: { ...process.env, ...env },
    stdio: "pipe",
    shell: true,
  });

  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch(`${BASE}/`);
      if (r.ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }

  const results = {};
  try {
    // 1. Matchmaking: two players paired, each gets cookie & seat, simultaneous requests safe
    await db.from("matchmaking_queue").delete().neq("player_name", "__none__");
    const m1 = await api("matchmake", { body: { player: { name: "MatchA" } } });
    if (!m1.json.queued) throw new Error("First matchmake should queue");

    const [m2, m3] = await Promise.all([
      api("matchmake", { body: { player: { name: "MatchB" } } }),
      api("matchmake", { body: { player: { name: "MatchC" } } }),
    ]);
    const matched = [m2, m3].filter((x) => x.json.room);
    const queued = [m2, m3].filter((x) => x.json.queued);
    if (matched.length !== 1 || queued.length !== 1 || !matched[0].cookie) {
      throw new Error(`Simultaneous matchmaking pairing failed: m2=${JSON.stringify(m2.json)} m3=${JSON.stringify(m3.json)}`);
    }
    results["1_matchmaking_and_simultaneous"] = "PASS";

    // 2. Round change via API & DB: near-end-of-round 70-seed state
    const c = await api("create", { body: { player: { name: "RoundHost" } } });
    const code = c.json.room.code;
    const hostCookie = c.cookie;
    const j = await api("join", { body: { code, player: { name: "RoundGuest" } } });
    const guestCookie = j.cookie;

    const { data: roomRow } = await db.from("rooms").select("game_state").eq("code", code).single();
    const nearEnd = {
      ...roomRow.game_state,
      pits: [0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0],
      closed: Array(14).fill(false),
      captured: [42, 27],
      round: 1,
      roundStarter: 0,
      turn: 0,
      status: "playing",
    };
    await db.from("rooms").update({ game_state: nearEnd }).eq("code", code);

    const mv = await api("move", { body: { code, pit: 5, moveId: crypto.randomUUID() }, cookie: hostCookie });
    if (!mv.json.ok) throw new Error("Round-end move failed");

    const sH = await api(`state?code=${code}`, { method: "GET", cookie: hostCookie, origin: null });
    const sG = await api(`state?code=${code}`, { method: "GET", cookie: guestCookie, origin: null });
    const gsH = sH.json.room.game_state;
    const gsG = sG.json.room.game_state;
    const total = gsH.pits.reduce((a, b) => a + b, 0) + gsH.captured[0] + gsH.captured[1];

    if (
      gsH.round !== 2 ||
      gsH.roundStarter !== 1 ||
      gsH.closed[12] !== true ||
      gsH.closed[13] !== true ||
      total !== 70 ||
      JSON.stringify(gsH.lastMove.events) !== JSON.stringify(gsG.lastMove.events)
    ) {
      throw new Error("Round-change state or events mismatch");
    }
    results["2_round_change_closed_pits_70_seeds"] = "PASS";

    console.log(JSON.stringify(results, null, 2));
  } finally {
    server.kill();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
