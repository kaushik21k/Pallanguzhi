import crypto from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";

const confirmation = "I_HAVE_CONFIRMED_THIS_IS_DISPOSABLE";
const knownActiveProjectRef = "vgbprsgfptditpcrnwvz";
const url = process.env.PHASE41_DISPOSABLE_SUPABASE_URL;
const serviceKey = process.env.PHASE41_DISPOSABLE_SUPABASE_SERVICE_ROLE_KEY;
const ref = process.env.PHASE41_DISPOSABLE_PROJECT_REF;

function stop(message) {
  console.error(`REFUSED: ${message}`);
  process.exit(2);
}

if (process.env.PALLANGUZHI_CONFIRM_DISPOSABLE_TEST_PROJECT !== confirmation) {
  stop("set PALLANGUZHI_CONFIRM_DISPOSABLE_TEST_PROJECT only after confirming a separate disposable Supabase project.");
}
if (!url || !serviceKey || !ref) {
  stop("set PHASE41_DISPOSABLE_SUPABASE_URL, PHASE41_DISPOSABLE_SUPABASE_SERVICE_ROLE_KEY and PHASE41_DISPOSABLE_PROJECT_REF.");
}
let parsedUrl;
try { parsedUrl = new URL(url); } catch { stop("the disposable Supabase URL is invalid."); }
if (parsedUrl.protocol !== "https:" || !parsedUrl.hostname.endsWith(".supabase.co") || parsedUrl.hostname.split(".")[0] !== ref) {
  stop("the HTTPS project URL and project reference must match.");
}
if (ref === knownActiveProjectRef) stop("the configured active project is explicitly blocked from this write-based test.");

const repoDir = process.cwd();
const { emptyGame, applyMove } = await import(pathToFileURL(path.join(repoDir, "src/lib/game/engine.ts")));
const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const prefix = `P4${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
const roomCodes = [];
const results = [];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function players() {
  return [crypto.randomUUID(), crypto.randomUUID()];
}

function game(ids, status = "playing") {
  const state = emptyGame([{ id: ids[0], name: "Beta Test Host" }, { id: ids[1], name: "Beta Test Guest" }]);
  state.status = status;
  if (status === "finished") {
    state.pits = Array(14).fill(0);
    state.captured = [70, 0];
    state.winner = 0;
  }
  return state;
}

async function createRoom(status, state, ids, expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString()) {
  const code = `${prefix}${String(roomCodes.length).padStart(2, "0")}`;
  roomCodes.push(code);
  const { data, error } = await db.from("rooms").insert({
    code,
    visibility: "private",
    status,
    game_state: state,
    host_id: ids[0],
    guest_id: ids[1],
    host_name: "Beta Test Host",
    guest_name: "Beta Test Guest",
    version: 0,
    expires_at: expiresAt,
  }).select("*").single();
  if (error) throw new Error(`Room fixture creation failed (${error.code || "database-error"}).`);
  return data;
}

async function rpc(name, args) {
  return db.rpc(name, args);
}

async function requireRpcOk(name, args) {
  const { data, error } = await rpc(name, args);
  if (error) throw new Error(`${name} failed (${error.code || "database-error"}).`);
  return data;
}

async function readRoom(code) {
  const { data, error } = await db.from("rooms").select("*").eq("code", code).single();
  if (error) throw new Error(`Room read failed (${error.code || "database-error"}).`);
  return data;
}

async function verifyApiFunction() {
  const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, Accept: "application/openapi+json" };
  const response = await fetch(`${url}/rest/v1/`, { headers });
  if (!response.ok) throw new Error(`PostgREST schema document request failed (${response.status}).`);
  const spec = await response.json();
  const params = spec.paths?.["/rpc/request_pallanguzhi_rematch"]?.post?.requestBody?.content?.["application/json"]?.schema?.properties;
  assert(params, "request_pallanguzhi_rematch is not present in the PostgREST schema cache.");
  assert(["p_code", "p_player", "p_fresh_state"].every((name) => Object.hasOwn(params, name)), "Rematch RPC argument names do not match the route and migration.");
  return Object.keys(params).sort();
}

async function main() {
  const rpcArgs = await verifyApiFunction();
  const schema = await db.from("rooms").select("*").limit(0);
  if (schema.error) throw new Error(`Rooms table is not available (${schema.error.code || "database-error"}).`);

  // Single-player consent, duplicate consent, second-player completion, then first move of the new game.
  {
    const ids = players();
    const room = await createRoom("finished", game(ids, "finished"), ids);
    const first = await requireRpcOk("request_pallanguzhi_rematch", { p_code: room.code, p_player: ids[0], p_fresh_state: game(ids) });
    assert(first.rematchReady === false && Number(first.room.version) === 1, "First consent should remain pending and advance one version.");
    const duplicate = await requireRpcOk("request_pallanguzhi_rematch", { p_code: room.code, p_player: ids[0], p_fresh_state: game(ids) });
    assert(duplicate.rematchReady === false && Number(duplicate.room.version) === 1, "Repeated same-player consent must be idempotent and not advance the version.");
    const pending = await readRoom(room.code);
    assert(pending.status === "finished" && pending.rematch_host && !pending.rematch_guest && Number(pending.version) === 1, "Duplicate consent changed the pending room state or version.");
    const complete = await requireRpcOk("request_pallanguzhi_rematch", { p_code: room.code, p_player: ids[1], p_fresh_state: game(ids) });
    assert(complete.rematchReady === true && Number(complete.room.version) === 2, "Second player consent should start the rematch with one version advance.");
    const restarted = await readRoom(room.code);
    assert(restarted.status === "playing" && !restarted.rematch_host && !restarted.rematch_guest && Number(restarted.version) === 2, "Rematch flags, status, or version did not reset correctly.");
    assert(restarted.game_state.pits.length === 14 && restarted.game_state.pits.every((count) => count === 5), "Fresh match pits are incorrect.");
    assert(restarted.game_state.captured.every((count) => count === 0) && restarted.game_state.turn === 0 && restarted.game_state.moves === 0, "Stale game data survived the rematch.");
    assert(restarted.host_id === ids[0] && restarted.guest_id === ids[1], "Player identities changed during rematch.");
    const nextMove = applyMove(restarted.game_state, 0, 0);
    assert(nextMove.ok, "The new match did not accept its opening move in the game engine.");
    await requireRpcOk("save_pallanguzhi_move", { p_code: room.code, p_player: ids[0], p_move: crypto.randomUUID(), p_expected_version: restarted.version, p_next_state: nextMove.state });
    results.push("rematch-consent-duplicate-reset-and-next-game: PASS");
  }

  // Concurrent consent must serialize to one fresh game transition.
  {
    const ids = players();
    const room = await createRoom("finished", game(ids, "finished"), ids);
    const replies = await Promise.all(ids.map((id) => rpc("request_pallanguzhi_rematch", { p_code: room.code, p_player: id, p_fresh_state: game(ids) })));
    assert(replies.every((reply) => !reply.error), "A concurrent rematch consent call failed.");
    assert(replies.filter((reply) => reply.data?.rematchReady === true).length === 1, "Concurrent consent did not produce exactly one ready transition.");
    const final = await readRoom(room.code);
    assert(final.status === "playing" && final.game_state.pits.every((count) => count === 5), "Concurrent rematch did not leave one fresh game.");
    results.push("simultaneous-two-player-rematch: PASS");
  }

  // Version locking, duplicate receipts, opposing turn and invalid identity.
  {
    const ids = players();
    const start = game(ids);
    const room = await createRoom("playing", start, ids);
    const moveId = crypto.randomUUID();
    const legal = applyMove(start, 0, 0);
    assert(legal.ok, "Opening move fixture is invalid.");
    const simultaneous = await Promise.all([
      rpc("save_pallanguzhi_move", { p_code: room.code, p_player: ids[0], p_move: moveId, p_expected_version: 0, p_next_state: legal.state }),
      rpc("save_pallanguzhi_move", { p_code: room.code, p_player: ids[0], p_move: crypto.randomUUID(), p_expected_version: 0, p_next_state: legal.state }),
    ]);
    assert(simultaneous.filter((reply) => !reply.error).length === 1, "Same-version requests should commit at most once.");
    const after = await readRoom(room.code);
    assert(Number(after.version) === 1 && after.game_state.pits.reduce((sum, count) => sum + count, 0) + after.game_state.captured.reduce((sum, count) => sum + count, 0) === 70, "Concurrent move changed version or seed conservation incorrectly.");
    const receipts = await db.from("move_receipts").select("move_id,version").eq("room_id", room.id);
    assert(!receipts.error && receipts.data.length === 1, "Concurrent requests did not create exactly one receipt.");
    const acceptedMoveId = receipts.data[0].move_id;
    const retry = await requireRpcOk("save_pallanguzhi_move", { p_code: room.code, p_player: ids[0], p_move: acceptedMoveId, p_expected_version: 0, p_next_state: legal.state });
    assert(retry.duplicate === true && Number(retry.version) === 1, "Accepted move retry did not return its original receipt.");
    const invalid = await rpc("save_pallanguzhi_move", { p_code: room.code, p_player: crypto.randomUUID(), p_move: crypto.randomUUID(), p_expected_version: 1, p_next_state: legal.state });
    assert(invalid.error, "Unknown player was allowed to save a move.");
    const unchanged = await readRoom(room.code);
    assert(Number(unchanged.version) === 1, "Rejected move changed authoritative room version.");

    const opposingIds = players();
    const opposingState = game(opposingIds);
    const opposingRoom = await createRoom("playing", opposingState, opposingIds);
    const hostMove = applyMove(opposingState, 0, 0);
    const guestState = { ...opposingState, turn: 1 };
    const guestMove = applyMove(guestState, 1, 7);
    assert(hostMove.ok && guestMove.ok, "Opposing move fixtures are invalid.");
    const opposing = await Promise.all([
      rpc("save_pallanguzhi_move", { p_code: opposingRoom.code, p_player: opposingIds[0], p_move: crypto.randomUUID(), p_expected_version: 0, p_next_state: hostMove.state }),
      rpc("save_pallanguzhi_move", { p_code: opposingRoom.code, p_player: opposingIds[1], p_move: crypto.randomUUID(), p_expected_version: 0, p_next_state: guestMove.state }),
    ]);
    assert(opposing.filter((reply) => !reply.error).length === 1 && opposing[1].error, "Out-of-turn opposing request was not rejected under concurrency.");
    results.push("concurrent-move-version-idempotency-and-invalid-player: PASS");
  }

  // Expired room and wrong rematch identity must be rejected without mutation.
  {
    const ids = players();
    const room = await createRoom("finished", game(ids, "finished"), ids);
    const wrongPlayer = await rpc("request_pallanguzhi_rematch", { p_code: room.code, p_player: crypto.randomUUID(), p_fresh_state: game(ids) });
    assert(wrongPlayer.error, "Unknown identity was allowed to request a rematch.");
    const expiredIds = players();
    const expired = await createRoom("finished", game(expiredIds, "finished"), expiredIds, new Date(Date.now() - 60_000).toISOString());
    const expiredResult = await rpc("request_pallanguzhi_rematch", { p_code: expired.code, p_player: expiredIds[0], p_fresh_state: game(expiredIds) });
    assert(expiredResult.error, "Expired room accepted a rematch.");
    results.push("wrong-player-and-expired-room-rematch-rejected: PASS");
  }

  console.log(JSON.stringify({ result: "PASS", projectRef: ref, rpcArguments: rpcArgs, tests: results, note: "Writes were limited to generated P4-prefixed rooms and those rows are deleted in finally." }, null, 2));
}

try {
  await main();
} catch (error) {
  console.error(`Database integration test failed: ${error instanceof Error ? error.message : "unknown error"}`);
  process.exitCode = 1;
} finally {
  if (roomCodes.length) {
    const { error } = await db.from("rooms").delete().in("code", roomCodes);
    if (error) {
      console.error(`Fixture cleanup failed (${error.code || "database-error"}); remove rooms with prefix ${prefix} in the disposable project.`);
      process.exitCode = 1;
    }
  }
}
