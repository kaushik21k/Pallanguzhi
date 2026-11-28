"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { traceMove, type GameState, type MoveStep, type Player } from "@/lib/game/engine";
import { sound } from "@/lib/sound";

type Room = {
  id: string;
  code: string;
  status: string;
  game_state: GameState;
  host_id: string;
  guest_id: string | null;
  host_name: string;
  guest_name: string | null;
  version: number;
};

type ApiResponse = {
  room?: Room;
  queued?: boolean;
  duplicate?: boolean;
  error?: string;
  [key: string]: unknown;
};

const endpoint = async (path: string, data: unknown) => {
  const r = await fetch(`/api/rooms/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  });
  const x = await r.json();
  if (!r.ok) throw Error(x.error || "Request failed");
  return x;
};

const newPlayer = (): Player => ({
  id: crypto.randomUUID(),
  name: typeof window !== "undefined" ? localStorage.getItem("pallanguzhi-name") || "Player" : "Player",
});

export function GameApp() {
  const [player, setPlayer] = useState<Player | null>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [name, setName] = useState("");
  const [rules, setRules] = useState(false);
  const [muted, setMuted] = useState(false);

  // Animation state
  const [isAnimating, setIsAnimating] = useState(false);
  const [displayPits, setDisplayPits] = useState<number[] | null>(null);
  const [displayCaptured, setDisplayCaptured] = useState<[number, number] | null>(null);
  const [activePit, setActivePit] = useState<number | null>(null);
  const [handCount, setHandCount] = useState<number>(0);
  const [pasuPit, setPasuPit] = useState<number | null>(null);
  const [capturePit, setCapturePit] = useState<number | null>(null);
  const [eventBanner, setEventBanner] = useState<string>("");

  const prevStateRef = useRef<GameState | null>(null);
  const animTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const p = newPlayer();
    setPlayer(p);
    setName(p.name);
    const saved = localStorage.getItem("pallanguzhi-room");
    if (saved) {
      const [c, id] = saved.split(":");
      fetch(`/api/rooms/state?code=${c}`)
        .then((r) => r.json())
        .then((x) => {
          if (x.room) {
            setRoom(x.room);
            prevStateRef.current = x.room.game_state;
            p.id = id;
            setPlayer({ ...p });
          }
        })
        .catch(() => {});
    }
    return () => {
      if (animTimerRef.current) clearTimeout(animTimerRef.current);
    };
  }, []);

  const playSteps = useCallback((steps: MoveStep[], finalState: GameState) => {
    if (steps.length === 0) {
      setDisplayPits(null);
      setDisplayCaptured(null);
      setIsAnimating(false);
      return;
    }
    if (animTimerRef.current) clearTimeout(animTimerRef.current);
    setIsAnimating(true);
    let idx = 0;

    const tick = () => {
      if (idx >= steps.length) {
        setIsAnimating(false);
        setActivePit(null);
        setHandCount(0);
        setPasuPit(null);
        setCapturePit(null);
        setDisplayPits(null);
        setDisplayCaptured(null);
        if (finalState.status === "finished") sound.playWin();
        return;
      }
      const step = steps[idx++];
      setDisplayPits(step.pits);
      setDisplayCaptured(step.captured);
      setPasuPit(null);
      setCapturePit(null);

      let delay = 155;
      if (step.type === "pickup") {
        setActivePit(step.pit);
        setHandCount(step.hand);
        setEventBanner(`Lifted ${step.hand} seeds`);
        sound.playPickup();
        delay = 260;
      } else if (step.type === "sow") {
        setActivePit(step.pit);
        setHandCount(step.hand);
        sound.playSow(idx);
        delay = 155;
      } else if (step.type === "relay") {
        setActivePit(step.pit);
        setHandCount(step.hand);
        setEventBanner(`Relay! Lifted ${step.hand} seeds`);
        sound.playPickup();
        delay = 300;
      } else if (step.type === "pasu") {
        setActivePit(step.pit);
        setPasuPit(step.pit);
        setHandCount(0);
        setEventBanner(`Pasu! +4 seeds collected`);
        sound.playCapture(true);
        delay = 520;
      } else if (step.type === "capture") {
        setActivePit(step.capturePit);
        setCapturePit(step.capturePit);
        setHandCount(0);
        setEventBanner(`Captured ${step.count} seeds!`);
        sound.playCapture(false);
        delay = 520;
      }

      animTimerRef.current = setTimeout(tick, delay);
    };

    tick();
  }, []);

  const refresh = useCallback(async () => {
    if (!room || !player || isAnimating) return;
    try {
      await endpoint("heartbeat", { code: room.code, playerId: player.id });
      const r = await fetch(`/api/rooms/state?code=${room.code}`).then((x) => x.json());
      if (r.room) {
        const nextRoom = r.room as Room;
        const prev = prevStateRef.current;
        if (
          prev &&
          nextRoom.game_state.moves > prev.moves &&
          nextRoom.game_state.lastMove &&
          nextRoom.game_state.lastMove.player !== (nextRoom.host_id === player.id ? 0 : 1)
        ) {
          const lm = nextRoom.game_state.lastMove;
          const steps = traceMove(prev, lm.player, lm.pit);
          playSteps(steps, nextRoom.game_state);
        }
        prevStateRef.current = nextRoom.game_state;
        setRoom(nextRoom);
      }
    } catch {}
  }, [room, player, isAnimating, playSteps]);

  useEffect(() => {
    if (!room) return;
    const id = setInterval(refresh, 3500);
    return () => clearInterval(id);
  }, [room, refresh]);

  useEffect(() => {
    if (!notice.startsWith("You’re in the queue") || !player) return;
    let live = true;
    const poll = async () => {
      try {
        const x = await endpoint("matchmake", { player });
        if (live && x.room) {
          prevStateRef.current = x.room.game_state;
          setRoom(x.room);
          setNotice("");
          localStorage.setItem("pallanguzhi-room", `${x.room.code}:${player.id}`);
        }
      } catch (e) {
        if (live) setError(e instanceof Error ? e.message : "Queue check failed");
      }
    };
    const id = setInterval(() => void poll(), 3000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [notice, player]);

  const act = useCallback(
    async (fn: () => Promise<ApiResponse>) => {
      setBusy(true);
      setError("");
      setNotice("");
      try {
        const x = await fn();
        if (x.room) {
          prevStateRef.current = x.room.game_state;
          setRoom(x.room);
          localStorage.setItem("pallanguzhi-room", `${x.room.code}:${player?.id}`);
        }
        if (x.queued) setNotice("You’re in the queue. We’ll match you as soon as another player joins.");
      } catch (e) {
        setError(e instanceof Error ? e.message : "Something went wrong.");
      } finally {
        setBusy(false);
      }
    },
    [player]
  );

  const start = async (kind: "create" | "matchmake") => {
    if (!player) return;
    const p = { ...player, name: name.trim() || "Player" };
    localStorage.setItem("pallanguzhi-name", p.name);
    setPlayer(p);
    await act(async () => {
      const x = await endpoint(kind, { player: p });
      if (x.room) {
        x.room.playerId = p.id;
        localStorage.setItem("pallanguzhi-room", `${x.room.code}:${p.id}`);
      }
      return x;
    });
  };

  const join = async () => {
    if (!player) return;
    const p = { ...player, name: name.trim() || "Player" };
    setPlayer(p);
    await act(() => endpoint("join", { code, player: p }));
  };

  const move = async (pit: number) => {
    if (!room || !player || isAnimating) return;
    const side: 0 | 1 = room.host_id === player.id ? 0 : 1;
    const steps = traceMove(room.game_state, side, pit);
    setEventBanner("");
    if (steps.length > 0) {
      playSteps(steps, room.game_state);
    }
    await act(async () => {
      const x = await endpoint("move", { code: room.code, player, pit, moveId: crypto.randomUUID() });
      setNotice(x.duplicate ? "Move already saved." : "");
      return x;
    });
  };

  const toggleMute = () => {
    const next = !muted;
    sound.muted = next;
    setMuted(next);
  };

  const state = room?.game_state;
  const side = room && player ? (room.host_id === player.id ? 0 : 1) : -1;
  const current = side >= 0 && state?.turn === side;
  const labels = useMemo(() => displayPits || state?.pits || Array(14).fill(5), [displayPits, state?.pits]);
  const captured = displayCaptured || state?.captured || [0, 0];

  return (
    <main className="shell">
      <header className="topbar">
        <a className="brand" href="#home">
          <span className="brandmark">ௐ</span>
          <span>
            PALLANGUZHI<small>A Tamil game of patience</small>
          </span>
        </a>
        <div className="top-actions">
          <button className="ghost small sound-btn" onClick={toggleMute} aria-label={muted ? "Unmute sound" : "Mute sound"} title={muted ? "Unmute sound" : "Mute sound"}>
            {muted ? "🔇 Muted" : "🔊 Sound"}
          </button>
          <button className="ghost small" onClick={() => setRules(true)}>
            How to play <span>↗</span>
          </button>
        </div>
      </header>

      {!room ? (
        <section className="hero" id="home">
          <div className="intro">
            <div className="eyebrow">
              <i /> TWO PLAYERS · ONE TRADITION
            </div>
            <h1>
              Make a move.
              <br />
              <em>Make a moment.</em>
            </h1>
            <p className="lede">
              A timeless Tamil board game, ready for a new kind of gathering. Invite a friend or find someone new.
            </p>
            <label className="field-label" htmlFor="playerName">
              YOUR NAME
            </label>
            <input
              id="playerName"
              maxLength={24}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Choose a name"
            />
            <div className="actions">
              <button className="primary" disabled={busy || !player} onClick={() => void start("create")}>
                Create private room <span>↗</span>
              </button>
              <div className="joinrow">
                <input
                  aria-label="Room code"
                  maxLength={8}
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="ROOM CODE"
                />
                <button className="secondary" disabled={busy || code.length !== 8 || !player} onClick={() => void join()}>
                  Join
                </button>
              </div>
              <button className="match" disabled={busy || !player} onClick={() => void start("matchmake")}>
                <span>◉</span> Find a player <span className="arrow">→</span>
              </button>
            </div>
            {notice && <p className="notice">{notice}</p>}
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            <p className="fine">Play as a guest. No account needed.</p>
          </div>
          <div className="art" aria-label="Illustration of a traditional Pallanguzhi board">
            <div className="art-glow" />
            <div className="board">
              <span className="board-stamp">தமிழ் · 14 pits</span>
              <div className="board-row">
                {Array.from({ length: 7 }, (_, i) => (
                  <div className="art-pit" key={i}>
                    <span>◦</span>
                    <span>•</span>
                    <span>◦</span>
                    <span>•</span>
                    <span>◦</span>
                  </div>
                ))}
              </div>
              <div className="board-rail" />
              <div className="board-row lower">
                {Array.from({ length: 7 }, (_, i) => (
                  <div className="art-pit" key={i}>
                    <span>•</span>
                    <span>◦</span>
                    <span>•</span>
                    <span>◦</span>
                    <span>•</span>
                  </div>
                ))}
              </div>
              <span className="board-foot">A little strategy. A lot of heart.</span>
            </div>
            <span className="spark s1">✳</span>
            <span className="spark s2">✳</span>
            <span className="spark s3">✳</span>
          </div>
        </section>
      ) : (
        <section className="game">
          <div className="game-head">
            <button
              className="ghost"
              onClick={() => {
                setRoom(null);
                localStorage.removeItem("pallanguzhi-room");
              }}
            >
              ← Leave table
            </button>
            <div className="roomcode">
              ROOM CODE <b>{room.code}</b>
              <button title="Copy room code" onClick={() => void navigator.clipboard.writeText(room.code)}>
                ⧉
              </button>
            </div>
            <div className="live">
              <i />
              {room.status.toUpperCase()}
            </div>
          </div>

          <h1 className="table-title">
            The board is yours<span>.</span>
          </h1>

          <div className="scoreline">
            <div className={`scoreplayer ${side === 1 ? "active" : ""}`}>
              <span className="avatar">✿</span>
              <span>
                {room.guest_name || "Waiting for player…"}
                <small>PLAYER TWO{side === 1 ? " · YOU" : ""}</small>
              </span>
              <b>{captured[1]}</b>
            </div>
            <div className="round">
              {room.status === "waiting"
                ? "WAITING FOR A FRIEND"
                : state?.status === "finished"
                ? "MATCH COMPLETE"
                : isAnimating
                ? "SOWING SEEDS…"
                : current
                ? "YOUR TURN"
                : "THEIR TURN"}
              <span>{state?.moves ?? 0} MOVES</span>
            </div>
            <div className={`scoreplayer right ${side === 0 ? "active" : ""}`}>
              <b>{captured[0]}</b>
              <span className="avatar">✿</span>
              <span>
                {room.host_name}
                <small>PLAYER ONE{side === 0 ? " · YOU" : ""}</small>
              </span>
            </div>
          </div>

          <div className="board-stage">
            {eventBanner && <div className="event-banner">{eventBanner}</div>}
            <div className="playboard" aria-label="Pallanguzhi game board">
              {labels
                .slice(7, 14)
                .reverse()
                .map((n, i) => {
                  const idx = 13 - i;
                  return pitButton(
                    idx,
                    n,
                    !isAnimating && side === 1 && current && state?.status === "playing",
                    move,
                    activePit === idx,
                    activePit === idx ? handCount : 0,
                    pasuPit === idx,
                    capturePit === idx
                  );
                })}
              <div className="board-divider">
                <span>பல்லாங்குழி</span>
                <span>THE SHARED BOARD</span>
              </div>
              {labels.slice(0, 7).map((n, i) =>
                pitButton(
                  i,
                  n,
                  !isAnimating && side === 0 && current && state?.status === "playing",
                  move,
                  activePit === i,
                  activePit === i ? handCount : 0,
                  pasuPit === i,
                  capturePit === i
                )
              )}
            </div>
          </div>

          {state?.status === "finished" ? (
            <div className="result">
              {state.winner === null
                ? "A thoughtful draw."
                : state.winner === side
                ? "A beautiful win!"
                : "Your opponent wins this round."}
              <button className="primary" onClick={() => void act(() => endpoint("rematch", { code: room.code, playerId: player!.id }))}>
                Play again ↗
              </button>
            </div>
          ) : room.status === "waiting" ? (
            <p className="turnhint">Share the room code above. Your friend can join from any device.</p>
          ) : (
            <p className="turnhint">
              {isAnimating
                ? "Watch the seeds travel anticlockwise…"
                : current
                ? "Choose one of your glowing pits to sow the seeds."
                : "The other player is making their move."}
            </p>
          )}
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          {notice && <p className="notice">{notice}</p>}
          <p className="ruleline">
            5 seeds in each pit <i /> anticlockwise sowing <i /> relay &amp; capture
          </p>
        </section>
      )}

      <footer>
        <span>
          ROOTED IN TAMIL TRADITION <b>·</b> MADE TO BE SHARED
        </span>
        <button onClick={() => setRules(true)}>The rules, simply told ↗</button>
      </footer>

      {rules && (
        <div className="modalback" onClick={() => setRules(false)}>
          <section className="modal" role="dialog" aria-modal="true" aria-labelledby="rules-title" onClick={(e) => e.stopPropagation()}>
            <button className="close" onClick={() => setRules(false)} aria-label="Close">
              ×
            </button>
            <div className="eyebrow">A NOTE ON THE VARIANT</div>
            <h2 id="rules-title">The way we play.</h2>
            <p>Pallanguzhi has regional variations. This table uses one documented five-seed Tamil interpretation on a 14-pit board.</p>
            <ol>
              <li>Each of your seven pits begins with five seeds.</li>
              <li>Choose a non-empty pit on your side. Sow one seed at a time anticlockwise.</li>
              <li>When your hand empties, relay by lifting seeds from the next pit if it contains any.</li>
              <li>If the next pit is empty, capture the seeds in the pit beyond it.</li>
              <li>Four seeds landing in a pit are collected as pasu for that pit’s owner.</li>
              <li>When the other side has no seeds left, remaining seeds are counted. Most captured seeds wins.</li>
            </ol>
            <p className="fine">This version models one round; traditional multi-round refill and burnt-pit phases are not included.</p>
          </section>
        </div>
      )}
    </main>
  );
}

function pitButton(
  index: number,
  count: number,
  enabled: boolean,
  onMove: (pit: number) => void,
  isActive: boolean,
  handCount: number,
  isPasu: boolean,
  isCapture: boolean
) {
  return (
    <button
      key={index}
      className={`pit ${enabled ? "canplay" : ""} ${isActive ? "sowing-active" : ""} ${isPasu ? "pasu-flash" : ""} ${isCapture ? "capture-flash" : ""}`}
      disabled={!enabled}
      onClick={() => onMove(index)}
      aria-label={`Pit ${(index % 7) + 1}, ${count} seeds${enabled ? ", select to play" : ""}`}
    >
      {isActive && handCount > 0 && <span className="hand-badge">✋ {handCount}</span>}
      <span className="pit-index">{(index % 7) + 1}</span>
      <span className="seeds">
        {Array.from({ length: Math.min(count, 16) }, (_, i) => (
          <i key={i} className={`seed seed-${i % 5}`} style={{ transform: `rotate(${((i * 47 + index * 19) % 360)}deg)` }} />
        ))}
      </span>
      <b>{count}</b>
    </button>
  );
}
