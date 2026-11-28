"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { applyMove, emptyGame, traceMove, type GameState, type MoveStep, type Player } from "@/lib/game/engine";
import { chooseAiMove, type Difficulty } from "@/lib/game/ai";
import { PixiDemoBoard } from "@/components/pixi-demo-board";
import { TEXT, type Lang } from "@/lib/i18n";
import { sound } from "@/lib/sound";

type Room = {
  id: string;
  code: string;
  status: string;
  game_state: GameState;
  host_name: string;
  guest_name: string | null;
  seat: 0 | 1;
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
  const [localGame, setLocalGame] = useState<GameState | null>(null);
  const [seedType, setSeedType] = useState<"cowrie" | "tamarind" | "manjadi">("cowrie");
  const [animSpeed, setAnimSpeed] = useState<"normal" | "fast" | "skip">("normal");
  const [lang, setLang] = useState<Lang>("en");
  const [tutorialStep, setTutorialStep] = useState<number | null>(null);
  const [reactionBanner, setReactionBanner] = useState<string>("");
  const [aiDifficulty, setAiDifficulty] = useState<Difficulty | null>(null);
  const [theme, setTheme] = useState<"day" | "evening">("day");
  const [showPixiDemo, setShowPixiDemo] = useState(false);
  const t = TEXT[lang];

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
    const params = new URLSearchParams(window.location.search);
    const urlRoom = params.get("room");
    if (urlRoom && urlRoom.length === 8) {
      setCode(urlRoom.toUpperCase());
    }
    // Remove legacy credentials from localStorage
    localStorage.removeItem("pallanguzhi-room");
    const activeCode = localStorage.getItem("pallanguzhi-active-code");
    if (activeCode) {
      fetch(`/api/rooms/state?code=${activeCode}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((x) => {
          if (x?.room) {
            setRoom(x.room);
            prevStateRef.current = x.room.game_state;
          } else {
            localStorage.removeItem("pallanguzhi-active-code");
          }
        })
        .catch(() => {});
    }
    return () => {
      if (animTimerRef.current) clearTimeout(animTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onVis = () => {
      if (document.hidden && isAnimating) {
        if (animTimerRef.current) {
          clearTimeout(animTimerRef.current);
          animTimerRef.current = null;
        }
        setIsAnimating(false);
        setActivePit(null);
        setHandCount(0);
        setPasuPit(null);
        setCapturePit(null);
        setDisplayPits(null);
        setDisplayCaptured(null);
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [isAnimating]);

  const playSteps = useCallback((steps: MoveStep[], finalState: GameState) => {
    if (steps.length === 0 || animSpeed === "skip") {
      setDisplayPits(null);
      setDisplayCaptured(null);
      setIsAnimating(false);
      if (finalState.status === "finished") sound.playWin();
      return;
    }
    if (animTimerRef.current) clearTimeout(animTimerRef.current);
    setIsAnimating(true);
    let idx = 0;
    const mult = animSpeed === "fast" ? 0.45 : 1;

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
      } else if (step.type === "limit") {
        setActivePit(step.pit);
        setHandCount(0);
        setEventBanner("Endless sowing limit (500 drops) reached — turn ended.");
        delay = 650;
      }

      animTimerRef.current = setTimeout(tick, Math.round(delay * mult));
    };

    tick();
  }, [animSpeed]);

  const refresh = useCallback(async () => {
    if (!room || !player || isAnimating) return;
    try {
      await endpoint("heartbeat", { code: room.code });
      const r = await fetch(`/api/rooms/state?code=${room.code}`).then((x) => x.json());
      if (r.room) {
        const nextRoom = r.room as Room;
        const prev = prevStateRef.current;
        if (
          prev &&
          nextRoom.game_state.moves > prev.moves &&
          nextRoom.game_state.lastMove &&
          nextRoom.game_state.lastMove.player !== nextRoom.seat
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
          localStorage.setItem("pallanguzhi-active-code", x.room.code);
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
          localStorage.setItem("pallanguzhi-active-code", x.room.code);
        }
        if (x.queued) setNotice("You’re in the queue. We’ll match you as soon as another player joins.");
      } catch (e) {
        setError(e instanceof Error ? e.message : "Something went wrong.");
      } finally {
        setBusy(false);
      }
    },
    []
  );

  const start = async (kind: "create" | "matchmake") => {
    if (!player) return;
    const p = { ...player, name: name.trim() || "Player" };
    localStorage.setItem("pallanguzhi-name", p.name);
    setPlayer(p);
    await act(async () => {
      const x = await endpoint(kind, { player: { name: p.name } });
      if (x.room) {
        localStorage.setItem("pallanguzhi-active-code", x.room.code);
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

  const startLocal = () => {
    const p1: Player = { id: "local-1", name: name.trim() || "Player 1" };
    const p2: Player = { id: "local-2", name: "Player 2" };
    const g = emptyGame([p1, p2]);
    g.status = "playing";
    setAiDifficulty(null);
    setTutorialStep(null);
    setLocalGame(g);
    setError("");
    setNotice("");
    setEventBanner("");
  };

  const startAi = (diff: Difficulty) => {
    const p1: Player = { id: "human-1", name: name.trim() || "You" };
    const p2: Player = { id: "ai-2", name: `Computer (${diff})` };
    const g = emptyGame([p1, p2]);
    g.status = "playing";
    setAiDifficulty(diff);
    setTutorialStep(null);
    setLocalGame(g);
    setError("");
    setNotice("");
    setEventBanner("");
  };

  const loadTutorialStep = (stepIdx: number) => {
    const p1: Player = { id: "tut-1", name: "You" };
    const p2: Player = { id: "tut-2", name: "Guide" };
    const g = emptyGame([p1, p2]);
    g.status = "playing";
    if (stepIdx === 1) {
      // Pasu setup: Pit 0 has 1 seed, Pit 1 has 3 seeds -> tapping Pit 0 makes Pit 1 = 4 (Pasu!)
      g.pits = [1, 3, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 16];
    } else if (stepIdx === 2) {
      // Capture setup: Pit 0 has 1 seed -> lands in Pit 1, Pit 2 is 0, Pit 3 has 6, opposite Pit 10 has 4
      g.pits = [1, 0, 0, 6, 0, 0, 1, 1, 1, 1, 4, 1, 1, 53];
    }
    setTutorialStep(stepIdx);
    setLocalGame(g);
    setError("");
    setNotice("");
    setEventBanner("");
  };

  // Computer opponent turn
  useEffect(() => {
    if (!localGame || !aiDifficulty || localGame.status !== "playing" || localGame.turn !== 1 || isAnimating) return;
    const id = setTimeout(() => {
      const pit = chooseAiMove(localGame, 1, aiDifficulty);
      if (pit === null) return;
      const res = applyMove(localGame, 1, pit);
      if (!res.ok) return;
      const steps = traceMove(localGame, 1, pit);
      setLocalGame(res.state);
      if (steps.length > 0) playSteps(steps, res.state);
    }, 520);
    return () => clearTimeout(id);
  }, [localGame, aiDifficulty, isAnimating, playSteps]);

  const move = async (pit: number) => {
    if (localGame) {
      if (isAnimating) return;
      const res = applyMove(localGame, localGame.turn, pit);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setError("");
      const steps = traceMove(localGame, localGame.turn, pit);
      setLocalGame(res.state);
      if (steps.length > 0) playSteps(steps, res.state);
      if (res.state.limitReached) {
        setNotice("500-drop endless sowing limit reached; turn ended.");
      } else if (tutorialStep !== null) {
        if (tutorialStep < 2) {
          setTimeout(() => loadTutorialStep(tutorialStep + 1), 1100);
        } else {
          setNotice(t.tutorialDone);
          setTutorialStep(null);
        }
      } else {
        setNotice("");
      }
      return;
    }
    if (!room || !player || isAnimating) return;
    const side: 0 | 1 = room.seat;
    const steps = traceMove(room.game_state, side, pit);
    setEventBanner("");
    if (steps.length > 0) {
      playSteps(steps, room.game_state);
    }
    await act(async () => {
      const x = await endpoint("move", { code: room.code, pit, moveId: crypto.randomUUID() });
      setNotice(x.duplicate ? "Move already saved." : "");
      return x;
    });
  };

  const toggleMute = () => {
    const next = !muted;
    sound.muted = next;
    setMuted(next);
  };

  const state = localGame || room?.game_state;
  const side = localGame ? localGame.turn : room ? room.seat : -1;
  const current = localGame ? true : side >= 0 && state?.turn === side;
  const labels = useMemo(() => displayPits || state?.pits || Array(14).fill(5), [displayPits, state?.pits]);
  const closedPits = useMemo(() => state?.closed || Array(14).fill(false), [state?.closed]);
  const captured = displayCaptured || state?.captured || [0, 0];

  return (
    <main className={`shell ${theme === "evening" ? "theme-evening" : ""}`}>
      <header className="topbar">
        <a className="brand" href="#home">
          <span className="brandmark">ௐ</span>
          <span>
            PALLANGUZHI<small>{t.brandSub}</small>
          </span>
        </a>
        <div className="top-actions">
          <button className="ghost small sound-btn" onClick={() => setTheme(theme === "day" ? "evening" : "day")} aria-label="Switch theme">
            {theme === "day" ? "🪔 Evening" : "☀️ Daytime"}
          </button>
          <button className="ghost small sound-btn" onClick={() => setLang(lang === "en" ? "ta" : "en")} aria-label="Switch language">
            {lang === "en" ? "தமிழ்" : "English"}
          </button>
          <button className="ghost small sound-btn" onClick={toggleMute} aria-label={muted ? "Unmute sound" : "Mute sound"} title={muted ? "Unmute sound" : "Mute sound"}>
            {muted ? t.soundOff : t.soundOn}
          </button>
          <button className="ghost small" onClick={() => setRules(true)}>
            {t.howToPlay} <span>↗</span>
          </button>
        </div>
      </header>

      {showPixiDemo ? (
        <PixiDemoBoard onClose={() => setShowPixiDemo(false)} />
      ) : !room && !localGame ? (
        <section className="hero" id="home">
          <div className="intro">
            <div className="eyebrow">
              <i /> {t.eyebrow}
            </div>
            <h1>
              {t.heroTitle1}
              <br />
              <em>{t.heroTitle2}</em>
            </h1>
            <p className="lede">{t.heroLede}</p>
            <label className="field-label" htmlFor="playerName">
              {t.yourName}
            </label>
            <input
              id="playerName"
              maxLength={24}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.namePlaceholder}
            />
            <div className="actions">
              <button className="primary" disabled={busy || !player} onClick={() => void start("create")}>
                {t.createRoom} <span>↗</span>
              </button>
              <div className="joinrow">
                <input
                  aria-label="Room code"
                  maxLength={8}
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder={t.roomCodePlaceholder}
                />
                <button className="secondary" disabled={busy || code.length !== 8 || !player} onClick={() => void join()}>
                  {t.join}
                </button>
              </div>
              <button className="match" disabled={busy || !player} onClick={() => void start("matchmake")}>
                <span>◉</span> {t.findPlayer} <span className="arrow">→</span>
              </button>
              <button className="match" onClick={startLocal}>
                <span>❖</span> {t.passAndPlay} <span className="arrow">→</span>
              </button>
              <div className="ai-row" aria-label="Play against computer">
                <span>🤖 Computer:</span>
                {(["easy", "medium", "hard"] as const).map((d) => (
                  <button key={d} className="pill" onClick={() => startAi(d)}>
                    {d[0].toUpperCase() + d.slice(1)}
                  </button>
                ))}
              </div>
              <button className="match" onClick={() => loadTutorialStep(0)}>
                <span>✦</span> {t.tutorialBtn} <span className="arrow">→</span>
              </button>
              <button className="match" onClick={() => setShowPixiDemo(true)}>
                <span>★</span> PixiJS 2D Comic Demo Turn <span className="arrow">→</span>
              </button>
            </div>
            {notice && <p className="notice">{notice}</p>}
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            <p className="fine">{t.guestNote}</p>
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
                if (room) {
                  void endpoint("leave", { code: room.code }).catch(() => {});
                }
                setRoom(null);
                setLocalGame(null);
                setTutorialStep(null);
                localStorage.removeItem("pallanguzhi-active-code");
              }}
            >
              {t.leaveTable}
            </button>
            {localGame ? (
              <div className="roomcode">
                PASS &amp; PLAY <b>ROUND {state?.round ?? 1}</b>
              </div>
            ) : (
              <div className="roomcode">
                ROOM CODE <b>{room?.code}</b>
                <button title="Copy room code" onClick={() => room && void navigator.clipboard.writeText(room.code)}>
                  ⧉
                </button>
                {room && (
                  <a
                    className="wa-link"
                    href={`https://wa.me/?text=${encodeURIComponent(
                      `Join my Pallanguzhi game! Room code: ${room.code} — ${typeof window !== "undefined" ? `${window.location.origin}?room=${room.code}` : ""}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Invite via WhatsApp"
                  >
                    WhatsApp ↗
                  </a>
                )}
              </div>
            )}
            <div className="live">
              <i />
              {localGame ? "LOCAL" : room?.status.toUpperCase()}
            </div>
          </div>

          <h1 className="table-title">
            The board is yours<span>.</span>
          </h1>

          <div className="scoreline">
            <div className={`scoreplayer ${state?.turn === 1 ? "active" : ""}`}>
              <span className="avatar" aria-hidden="true">
                <svg viewBox="0 0 36 36" width="28" height="28">
                  <circle cx="18" cy="18" r="16" fill="#f2c29b" stroke="#2a1812" strokeWidth="2.5" />
                  <path d="M8 15 Q18 5 28 15" fill="#2a1812" />
                  <circle cx="13" cy="18" r="2" fill="#2a1812" />
                  <circle cx="23" cy="18" r="2" fill="#2a1812" />
                  <path d="M14 24 Q18 27 22 24" fill="none" stroke="#2a1812" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </span>
              <span>
                {localGame ? "Player 2" : room?.guest_name || "Waiting for player…"}
                <small>PLAYER TWO{!localGame && side === 1 ? " · YOU" : ""}</small>
              </span>
              <b>{captured[1]}</b>
            </div>
            <div className="round">
              {!localGame && room?.status === "waiting"
                ? "WAITING FOR A FRIEND"
                : state?.status === "finished"
                ? "MATCH COMPLETE"
                : isAnimating
                ? "SOWING SEEDS…"
                : localGame
                ? `PLAYER ${state?.turn === 0 ? "1" : "2"}'S TURN`
                : current
                ? "YOUR TURN"
                : "THEIR TURN"}
              <span>
                ROUND {state?.round ?? 1} · {state?.moves ?? 0} MOVES
              </span>
            </div>
            <div className={`scoreplayer right ${state?.turn === 0 ? "active" : ""}`}>
              <b>{captured[0]}</b>
              <span className="avatar" aria-hidden="true">
                <svg viewBox="0 0 36 36" width="28" height="28">
                  <circle cx="18" cy="18" r="16" fill="#e6b08a" stroke="#2a1812" strokeWidth="2.5" />
                  <path d="M7 14 Q18 6 29 14" fill="#d8cfc8" stroke="#2a1812" strokeWidth="1.5" />
                  <circle cx="13" cy="18" r="2" fill="#2a1812" />
                  <circle cx="23" cy="18" r="2" fill="#2a1812" />
                  <path d="M13 24 Q18 26 23 24" fill="none" stroke="#2a1812" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </span>
              <span>
                {localGame ? localGame.players[0].name : room?.host_name}
                <small>PLAYER ONE{!localGame && side === 0 ? " · YOU" : ""}</small>
              </span>
            </div>
          </div>

          {tutorialStep !== null && (
            <div className="tutorial-card" role="status">
              <strong>{t.tutorialSteps[tutorialStep].title}</strong>
              <p>{t.tutorialSteps[tutorialStep].hint}</p>
            </div>
          )}

          <div className="board-controls" aria-label="Board preferences">
            <div className="ctrl-group">
              <span>SEEDS</span>
              {(["cowrie", "tamarind", "manjadi"] as const).map((t) => (
                <button key={t} className={`pill ${seedType === t ? "on" : ""}`} onClick={() => setSeedType(t)}>
                  {t === "cowrie" ? "Cowrie" : t === "tamarind" ? "Tamarind" : "Manjadi"}
                </button>
              ))}
            </div>
            <div className="ctrl-group">
              <span>SPEED</span>
              {(["normal", "fast", "skip"] as const).map((sp) => (
                <button key={sp} className={`pill ${animSpeed === sp ? "on" : ""}`} onClick={() => setAnimSpeed(sp)}>
                  {sp === "normal" ? "Normal" : sp === "fast" ? "Fast" : "Skip"}
                </button>
              ))}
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
                    !isAnimating && !closedPits[idx] && n > 0 && side === 1 && current && state?.status === "playing",
                    move,
                    activePit === idx,
                    activePit === idx ? handCount : 0,
                    pasuPit === idx,
                    capturePit === idx,
                    closedPits[idx],
                    seedType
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
                  !isAnimating && !closedPits[i] && n > 0 && side === 0 && current && state?.status === "playing",
                  move,
                  activePit === i,
                  activePit === i ? handCount : 0,
                  pasuPit === i,
                  capturePit === i,
                  closedPits[i],
                  seedType
                )
              )}
            </div>
          </div>

          {state?.status === "finished" ? (
            <div className="result">
              {state.winner === null
                ? "A thoughtful draw."
                : localGame
                ? `Player ${state.winner + 1} wins the match!`
                : state.winner === side
                ? "A beautiful win!"
                : "Your opponent wins this round."}
              <button
                className="primary"
                onClick={() =>
                  localGame
                    ? startLocal()
                    : room && void act(() => endpoint("rematch", { code: room.code }))
                }
              >
                Play again ↗
              </button>
            </div>
          ) : !localGame && room?.status === "waiting" ? (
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
          {!localGame && room && (
            <div className="reactions-bar" aria-label="Preset reactions">
              {["👏 Nice!", "🙏 Vanakkam", "😮 What a move!", "🍀 Good luck!"].map((rx) => (
                <button
                  key={rx}
                  className="pill"
                  onClick={() => {
                    setReactionBanner(rx);
                    setTimeout(() => setReactionBanner(""), 2200);
                  }}
                >
                  {rx}
                </button>
              ))}
            </div>
          )}
          {reactionBanner && <div className="notice" style={{ textAlign: "center" }}>{reactionBanner}</div>}

          <p className="ruleline">
            5 seeds in each pit <i /> anticlockwise sowing <i /> relay &amp; capture
          </p>
        </section>
      )}

      <footer>
        <span>{t.footerTag}</span>
        <button onClick={() => setRules(true)}>{t.rulesBtn} ↗</button>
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

function handlePitKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, index: number) {
  let nextIndex: number | null = null;
  if (e.key === "ArrowRight") {
    nextIndex = index < 7 ? (index + 1) % 7 : 7 + ((index - 7 + 6) % 7);
  } else if (e.key === "ArrowLeft") {
    nextIndex = index < 7 ? (index + 6) % 7 : 7 + ((index - 7 + 1) % 7);
  } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
    nextIndex = 13 - index;
  }
  if (nextIndex !== null) {
    e.preventDefault();
    const target = document.querySelector<HTMLButtonElement>(`button[data-pit="${nextIndex}"]`);
    target?.focus();
  }
}

function pitButton(
  index: number,
  count: number,
  enabled: boolean,
  onMove: (pit: number) => void,
  isActive: boolean,
  handCount: number,
  isPasu: boolean,
  isCapture: boolean,
  isClosed = false,
  seedType: "cowrie" | "tamarind" | "manjadi" = "cowrie"
) {
  return (
    <button
      key={index}
      data-pit={index}
      className={`pit ${enabled ? "canplay" : ""} ${isActive ? "sowing-active" : ""} ${isPasu ? "pasu-flash" : ""} ${isCapture ? "capture-flash" : ""} ${isClosed ? "pit-closed" : ""}`}
      disabled={!enabled}
      onClick={() => onMove(index)}
      onKeyDown={(e) => handlePitKeyDown(e, index)}
      aria-label={`Pit ${(index % 7) + 1}, ${isClosed ? "closed" : `${count} seeds`}${enabled ? ", select to play" : ""}`}
    >
      {isActive && handCount > 0 && <span className="hand-badge">✋ {handCount}</span>}
      <span className="pit-index">{(index % 7) + 1}</span>
      <span className="seeds">
        {isClosed ? (
          <span style={{ fontSize: "10px", opacity: 0.45 }}>✕</span>
        ) : (
          Array.from({ length: Math.min(count, 16) }, (_, i) => {
            const scale = 0.92 + ((i * 17 + index * 7) % 18) / 100;
            const rot = (i * 47 + index * 19) % 360;
            return (
              <i
                key={i}
                className={`seed seed-${seedType} seed-${i % 5} ${isActive && i === Math.min(count, 16) - 1 ? "seed-drop" : ""}`}
                style={{ transform: `rotate(${rot}deg) scale(${scale})` }}
              />
            );
          })
        )}
      </span>
      <b>{isClosed ? "—" : count}</b>
    </button>
  );
}
