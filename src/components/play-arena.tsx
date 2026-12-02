"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { HeritageAvatar, KolamCorner } from "@/components/kolam-ornament";
import type { SpeechLine, SpeechMood } from "@/components/manga-speech";
import type { CameraPreset, CharacterRole } from "@/components/three/pallanguzhi-3d-board";
import { chooseAiMove, type Difficulty } from "@/lib/game/ai";
import { applyMove, emptyGame, traceMove, type GameState, type MoveStep, type Player } from "@/lib/game/engine";
import { useRoomRealtime } from "@/lib/game/realtime";
import { sound } from "@/lib/sound";
import { usePlayer } from "@/lib/store/player-context";

const Pallanguzhi3DScene = dynamic(
  () => import("@/components/three/pallanguzhi-3d-board").then((m) => m.Pallanguzhi3DScene),
  {
    ssr: false,
    loading: () => (
      <div className="character-table-loading" role="status">
        Preparing the 3D teakwood table &amp; players…
      </div>
    ),
  }
);

const MangaSpeech = dynamic(
  () => import("@/components/manga-speech").then((m) => m.MangaSpeech),
  { ssr: false }
);

const PixiBoard = dynamic(
  () => import("@/components/pixi-board").then((m) => m.PixiBoard),
  { ssr: false }
);

const PixiDemoBoard = dynamic(
  () => import("@/components/pixi-demo-board").then((m) => m.PixiDemoBoard),
  { ssr: false }
);

type Room = {
  id: string;
  code: string;
  status: string;
  game_state: GameState;
  host_name: string;
  guest_name: string | null;
  seat: 0 | 1;
  version: number;
  opponent_online?: boolean;
  opponent_last_seen_ms?: number | null;
  rematch_host?: boolean;
  rematch_guest?: boolean;
};

type ApiResponse = {
  room?: Room;
  queued?: boolean;
  duplicate?: boolean;
  ok?: boolean;
  cancelled?: boolean;
  rematchPending?: boolean;
  rematchReady?: boolean;
  error?: string;
};

async function postRoomApi(path: string, data: unknown): Promise<ApiResponse> {
  const controller = path === "move" ? new AbortController() : null;
  const timeout = controller
    ? window.setTimeout(() => controller.abort(), 2800)
    : null;
  const res = await fetch(`/api/rooms/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
    signal: controller?.signal,
  });
  if (timeout) window.clearTimeout(timeout);
  const payload = (await res.json()) as ApiResponse;
  if (!res.ok) throw new Error(payload.error || "Request failed");
  return payload;
}

export function PlayArena() {
  const searchParams = useSearchParams();
  const {
    t,
    profile,
    saveGuestProfile,
    displayName,
    character,
    seedType,
    setSeedType,
    animSpeed,
    setAnimSpeed,
    renderMode,
    setRenderMode,
    volume,
    setVolume,
    muted,
    toggleMute,
    dialogueEnabled,
    toggleDialogue,
    recordMatchResult,
  } = usePlayer();

  // Guest quick setup if visiting /play directly without profile
  const [quickName, setQuickName] = useState(profile?.name || displayName || "");
  const [quickAge, setQuickAge] = useState(profile?.age ? String(profile.age) : "24");
  const [quickGender, setQuickGender] = useState<"male" | "female">(profile?.gender || "female");

  useEffect(() => {
    if (profile) {
      setQuickName(profile.name);
      setQuickAge(String(profile.age));
      setQuickGender(profile.gender);
    }
  }, [profile]);

  const [room, setRoom] = useState<Room | null>(null);
  const [queued, setQueued] = useState(false);
  const [codeInput, setCodeInput] = useState("");
  const [copiedCode, setCopiedCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [rulesModal, setRulesModal] = useState(false);
  const [showPixiDemo, setShowPixiDemo] = useState(false);

  // Local / AI / Tutorial state
  const [localGame, setLocalGame] = useState<GameState | null>(null);
  const [aiDifficulty, setAiDifficulty] = useState<Difficulty | null>(null);
  const [tutorialStep, setTutorialStep] = useState<number | null>(null);
  const [tutorialGuide, setTutorialGuide] = useState("");
  const [showTactics, setShowTactics] = useState(false);

  // 3D Camera & Avatar Role state
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("overview");
  const [opponentCharacter, setOpponentCharacter] = useState<CharacterRole>("ammachi");
  const seat0Character = character;

  // Step-by-step sowing animation state
  const [isAnimating, setIsAnimating] = useState(false);
  const [displayPits, setDisplayPits] = useState<number[] | null>(null);
  const [displayCaptured, setDisplayCaptured] = useState<[number, number] | null>(null);
  const [activePit, setActivePit] = useState<number | null>(null);
  const [activeStepType, setActiveStepType] = useState<MoveStep["type"] | null>(null);
  const [handCount, setHandCount] = useState(0);
  const [pasuPit, setPasuPit] = useState<number | null>(null);
  const [capturePit, setCapturePit] = useState<number | null>(null);
  const [eventBanner, setEventBanner] = useState("");
  const [reducedMotion, setReducedMotion] = useState(false);
  const [reactionBanner, setReactionBanner] = useState("");
  const [lastXpEarned, setLastXpEarned] = useState<number | null>(null);

  const [dialogue, setDialogue] = useState<SpeechLine>({
    text: "Vanakkam! Choose a mode to take your seat.",
    mood: "normal",
    sequence: 0,
  });

  const dialogueSeqRef = useRef(0);
  const prevStateRef = useRef<GameState | null>(null);
  const animTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fastForwardRef = useRef<(() => void) | null>(null);
  const isFastForwardingRef = useRef(false);
  const recordedMatchKeyRef = useRef<string | null>(null);
  const syncInFlightRef = useRef(false);

  const tutorialTargetPit = useMemo(() => {
    if (tutorialStep === null || !localGame || localGame.turn !== 0 || localGame.status !== "playing") return null;
    return chooseAiMove(localGame, 0, "hard");
  }, [tutorialStep, localGame]);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  const speak = useCallback((text: string, mood: SpeechMood = "normal") => {
    dialogueSeqRef.current += 1;
    setDialogue({ text, mood, sequence: dialogueSeqRef.current });
  }, []);

  const reactToMove = useCallback(
    (before: GameState, after: GameState, steps: MoveStep[], movingSide: 0 | 1, humanSide: 0 | 1) => {
      const humanMove = movingSide === humanSide;
      if (after.status === "finished") {
        const won = after.winner === humanSide;
        speak(
          won ? "Well played! You deserve this victory." : "Experience matters, kanna! Come again.",
          won ? "victory" : "surprise"
        );
      } else if ((after.round ?? 1) > (before.round ?? 1)) {
        speak("A new round! Let us count the refilled pits.", "excited");
      } else if (steps.some((step) => step.type === "pasu" || step.type === "capture")) {
        speak(humanMove ? "Aha! What a timely capture!" : "Hehehe! My turn! Gotcha!", "excited");
      } else {
        speak(
          humanMove ? (after.moves % 2 ? "Nalla move!" : "Thoughtful play!") : "Hmm… let me count.",
          humanMove ? "normal" : "thinking"
        );
      }
    },
    [speak]
  );

  const playSteps = useCallback(
    (steps: MoveStep[], finalState: GameState) => {
      if (steps.length === 0 || animSpeed === "skip" || reducedMotion) {
        setDisplayPits(null);
        setDisplayCaptured(null);
        setIsAnimating(false);
        if (finalState.status === "finished") sound.playWin();
        return;
      }
      if (animTimerRef.current) clearTimeout(animTimerRef.current);
      isFastForwardingRef.current = false;
      setIsAnimating(true);
      let idx = 0;
      const mult = animSpeed === "fast" ? 0.45 : 1;

      const tick = () => {
        if (idx >= steps.length) {
          isFastForwardingRef.current = false;
          fastForwardRef.current = null;
          setIsAnimating(false);
          setActivePit(null);
          setActiveStepType(null);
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
        setActiveStepType(step.type);
        setPasuPit(null);
        setCapturePit(null);

        let delay = 165;
        if (step.type === "pickup") {
          setActivePit(step.pit);
          setHandCount(step.hand);
          setEventBanner(`Lifted ${step.hand} seeds`);
          sound.playPickup();
          delay = 280;
        } else if (step.type === "sow") {
          setActivePit(step.pit);
          setHandCount(step.hand);
          sound.playSow(idx);
          delay = 165;
        } else if (step.type === "relay") {
          setActivePit(step.pit);
          setHandCount(step.hand);
          setEventBanner(`Relay! Lifted ${step.hand} seeds`);
          sound.playPickup();
          delay = 280;
        } else if (step.type === "pasu") {
          setActivePit(step.pit);
          setPasuPit(step.pit);
          setHandCount(0);
          setEventBanner("Pasu! +4 seeds collected");
          sound.playCapture(true);
          delay = 420;
        } else if (step.type === "capture") {
          setActivePit(step.capturePit);
          setCapturePit(step.capturePit);
          setHandCount(0);
          setEventBanner(`Captured ${step.count} seeds!`);
          sound.playCapture(false);
          delay = 500;
        } else if (step.type === "limit") {
          setActivePit(step.pit);
          setHandCount(0);
          setEventBanner("500-drop endless sowing limit reached — turn ended.");
          delay = 450;
        }

        animTimerRef.current = setTimeout(tick, isFastForwardingRef.current ? 0 : Math.round(delay * mult));
      };

      fastForwardRef.current = () => {
        isFastForwardingRef.current = true;
        if (animTimerRef.current) clearTimeout(animTimerRef.current);
        tick();
      };

      tick();
    },
    [animSpeed, reducedMotion]
  );

  // Restore active online room & read URL query room code
  useEffect(() => {
    const urlRoom = searchParams.get("room");
    if (urlRoom && urlRoom.trim().length === 8) {
      setCodeInput(urlRoom.trim().toUpperCase());
    }
    try {
      const activeCode = localStorage.getItem("pallanguzhi-active-code");
      if (activeCode) {
        fetch(`/api/rooms/state?code=${activeCode}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((data: ApiResponse | null) => {
            if (data?.room) {
              setRoom(data.room);
              prevStateRef.current = data.room.game_state;
            } else {
              localStorage.removeItem("pallanguzhi-active-code");
            }
          })
          .catch(() => {});
      }
    } catch {}
    return () => {
      if (animTimerRef.current) clearTimeout(animTimerRef.current);
    };
  }, [searchParams]);

  // Snap animations cleanly if tab becomes hidden
  useEffect(() => {
    const onVis = () => {
      if (document.hidden && isAnimating) {
        if (animTimerRef.current) {
          clearTimeout(animTimerRef.current);
          animTimerRef.current = null;
        }
        setIsAnimating(false);
        setActivePit(null);
        setActiveStepType(null);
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

  const ensurePlayerName = useCallback((): string | null => {
    const effectiveName = (profile?.name || quickName || displayName).trim();
    const effectiveAge = profile?.age ?? Number(quickAge);
    if (!effectiveName || !Number.isInteger(effectiveAge) || effectiveAge < 1 || effectiveAge > 120) {
      setError("Enter your name and age (1–120) first.");
      return null;
    }
    if (!profile) {
      saveGuestProfile({
        name: effectiveName,
        age: effectiveAge,
        gender: quickGender,
        character,
      });
    }
    return effectiveName.slice(0, 24);
  }, [character, displayName, profile, quickAge, quickGender, quickName, saveGuestProfile]);

  // Fetch latest room state (used by polling + Realtime wakeups)
  const syncRoomState = useCallback(
    async (withHeartbeat = true) => {
      if (!room || isAnimating || syncInFlightRef.current) return;
      syncInFlightRef.current = true;
      try {
        const [, res] = await Promise.all([
          withHeartbeat ? postRoomApi("heartbeat", { code: room.code }).catch(() => null) : Promise.resolve(null),
          fetch(`/api/rooms/state?code=${room.code}`),
        ]);
        if (!res.ok) return;
        const data = (await res.json()) as ApiResponse;
        if (!data.room) return;
        const nextRoom = data.room;
        const prev = prevStateRef.current;
        if (
          prev &&
          nextRoom.game_state.moves > prev.moves &&
          nextRoom.game_state.lastMove &&
          nextRoom.game_state.lastMove.player !== nextRoom.seat
        ) {
          const lm = nextRoom.game_state.lastMove;
          const steps = traceMove(prev, lm.player, lm.pit);
          reactToMove(prev, nextRoom.game_state, steps, lm.player, nextRoom.seat);
          playSteps(steps, nextRoom.game_state);
        }
        prevStateRef.current = nextRoom.game_state;
        setRoom(nextRoom);
      } catch {}
      finally {
        syncInFlightRef.current = false;
      }
    },
    [isAnimating, playSteps, reactToMove, room]
  );

  // Supabase Realtime instant signal wakeup + heartbeat polling fallback
  const { sendSignal } = useRoomRealtime(room?.code, (signal) => {
    if (signal.type === "reaction" && signal.payload) {
      setReactionBanner(signal.payload);
      setTimeout(() => setReactionBanner(""), 2600);
      return;
    }
    void syncRoomState(false);
  });

  useEffect(() => {
    if (!room) return;
    const id = setInterval(() => {
      void syncRoomState(false);
    }, 1500);
    return () => clearInterval(id);
  }, [room, syncRoomState]);

  useEffect(() => {
    if (!room) return;
    const id = setInterval(() => {
      void postRoomApi("heartbeat", { code: room.code }).catch(() => null);
    }, 15000);
    return () => clearInterval(id);
  }, [room]);

  // Matchmaking queue polling
  useEffect(() => {
    if (!queued) return;
    let active = true;
    const poll = async () => {
      try {
        const playerName = (profile?.name || quickName || displayName).trim() || "Player";
        const x = await postRoomApi("matchmake", { player: { name: playerName } });
        if (active && x.room) {
          setQueued(false);
          setNotice("");
          prevStateRef.current = x.room.game_state;
          setRoom(x.room);
          localStorage.setItem("pallanguzhi-active-code", x.room.code);
          sound.startMusic();
        }
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "Queue check failed");
      }
    };
    const id = setInterval(() => void poll(), 2800);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [displayName, profile?.name, queued, quickName]);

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
          setQueued(false);
          localStorage.setItem("pallanguzhi-active-code", x.room.code);
        }
        if (x.queued) {
          setQueued(true);
          setNotice("Searching for an online opponent…");
        }
        if (x.rematchPending) setNotice("Rematch requested. Waiting for your opponent to agree.");
        if (x.rematchReady) setNotice("Rematch accepted! A fresh round begins.");
      } catch (e) {
        setError(e instanceof Error ? e.message : "Something went wrong.");
      } finally {
        setBusy(false);
      }
    },
    []
  );

  const startOnline = async (kind: "create" | "matchmake") => {
    const pName = ensurePlayerName();
    if (!pName) return;
    recordedMatchKeyRef.current = null;
    setLastXpEarned(null);
    await act(async () => {
      const x = await postRoomApi(kind, { player: { name: pName } });
      if (x.room) {
        sound.startMusic();
      }
      return x;
    });
  };

  const joinPrivateRoom = async () => {
    const pName = ensurePlayerName();
    if (!pName) return;
    const cleanCode = codeInput.trim().toUpperCase();
    if (cleanCode.length !== 8) {
      setError("Enter a valid 8-character room code.");
      return;
    }
    recordedMatchKeyRef.current = null;
    setLastXpEarned(null);
    await act(async () => {
      const x = await postRoomApi("join", { code: cleanCode, player: { name: pName } });
      if (x.room) {
        sound.startMusic();
        sendSignal({ type: "joined" });
      }
      return x;
    });
  };

  const cancelMatchmaking = async () => {
    setBusy(true);
    try {
      await postRoomApi("cancel", {});
      setQueued(false);
      setNotice("Matchmaking cancelled.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to cancel search.");
    } finally {
      setBusy(false);
    }
  };

  const startLocal = () => {
    const pName = ensurePlayerName();
    if (!pName) return;
    sound.startMusic();
    recordedMatchKeyRef.current = null;
    setLastXpEarned(null);
    const p1: Player = { id: "local-1", name: pName };
    const p2: Player = { id: "local-2", name: "Player 2" };
    const g = emptyGame([p1, p2]);
    g.status = "playing";
    setAiDifficulty(null);
    setTutorialStep(null);
    setOpponentCharacter("male");
    setLocalGame(g);
    setError("");
    setNotice("");
    setEventBanner("");
    speak("Shall we begin? Let's count our seeds!", "excited");
  };

  const startAi = (diff: Difficulty) => {
    const pName = ensurePlayerName();
    if (!pName) return;
    sound.startMusic();
    recordedMatchKeyRef.current = null;
    setLastXpEarned(null);
    const p1: Player = { id: "human-1", name: pName };
    const p2: Player = { id: "ai-2", name: "Ammachi" };
    const g = emptyGame([p1, p2]);
    g.status = "playing";
    setAiDifficulty(diff);
    setTutorialStep(null);
    setOpponentCharacter("ammachi");
    setLocalGame(g);
    setError("");
    setNotice("");
    setEventBanner("");
    speak("Come, kanna! Let us see how wise your moves are.", "normal");
  };

  const loadTutorial = (stepIdx = 0) => {
    const pName = ensurePlayerName();
    if (!pName) return;
    sound.startMusic();
    recordedMatchKeyRef.current = null;
    setLastXpEarned(null);
    const p1: Player = { id: "tut-1", name: pName };
    const p2: Player = { id: "tut-2", name: "Ammachi (Coach)" };
    const g = emptyGame([p1, p2]);
    g.status = "playing";
    if (stepIdx === 1) g.pits = [1, 3, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 16];
    else if (stepIdx === 2) g.pits = [1, 0, 0, 6, 0, 0, 1, 1, 1, 1, 4, 1, 1, 53];
    setTutorialStep(stepIdx);
    setAiDifficulty(null);
    setOpponentCharacter("ammachi");
    const rec = chooseAiMove(g, 0, "hard");
    setTutorialGuide(
      rec === null ? "Choose a glowing pit to begin." : explainRecommendedMove(g, rec)
    );
    setShowTactics(true);
    setLocalGame(g);
    setError("");
    setNotice("");
    setEventBanner("");
    speak("Let's learn the secrets of the board!", "normal");
  };

  // Handle ?mode=quick | private | ai | tutorial | local deep links
  const modeHandledRef = useRef<string | null>(null);
  useEffect(() => {
    const mode = searchParams.get("mode");
    if (!mode || modeHandledRef.current === mode || room || localGame || queued) return;
    if (!profile) return;
    modeHandledRef.current = mode;
    if (mode === "tutorial") loadTutorial(0);
    else if (mode === "ai") startAi("casual");
    else if (mode === "local") startLocal();
    else if (mode === "quick") void startOnline("matchmake");
    else if (mode === "private") void startOnline("create");
  });

  // AI & Tutorial opponent turn
  useEffect(() => {
    const coaching = tutorialStep !== null;
    if (!localGame || (!aiDifficulty && !coaching) || localGame.status !== "playing" || localGame.turn !== 1 || isAnimating) {
      return;
    }
    speak("Hmm… let me count the pits.", "thinking");
    const id = setTimeout(() => {
      const pit = chooseAiMove(localGame, 1, coaching ? "casual" : aiDifficulty!);
      if (pit === null) return;
      const res = applyMove(localGame, 1, pit);
      if (!res.ok) return;
      const steps = traceMove(localGame, 1, pit);
      reactToMove(localGame, res.state, steps, 1, 0);
      setLocalGame(res.state);
      if (coaching && res.state.turn === 0 && res.state.status === "playing") {
        const rec = chooseAiMove(res.state, 0, "hard");
        setTutorialGuide(
          rec === null
            ? "Choose a glowing pit to continue."
            : `Ammachi played Pit ${(pit % 7) + 1}. Now tap the highlighted pit. ${explainRecommendedMove(res.state, rec)}`
        );
      }
      if (steps.length > 0) playSteps(steps, res.state);
    }, 260);
    return () => clearTimeout(id);
  }, [aiDifficulty, isAnimating, localGame, playSteps, reactToMove, speak, tutorialStep]);

  // Execute move (local or authoritative server)
  const makeMove = async (pit: number) => {
    sound.startMusic();
    if (localGame) {
      if (isAnimating || busy) return;
      const res = applyMove(localGame, localGame.turn, pit);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setError("");
      const steps = traceMove(localGame, localGame.turn, pit);
      const nextState = res.state;
      reactToMove(localGame, nextState, steps, localGame.turn, aiDifficulty === null && tutorialStep === null ? localGame.turn : 0);
      setLocalGame(nextState);
      if (steps.length > 0) playSteps(steps, nextState);
      if (tutorialStep !== null) {
        setTutorialGuide(
          nextState.turn === 1
            ? "Good move! Watch Ammachi's reply, then follow the highlighted best pit."
            : explainMoveOutcome(localGame, nextState, steps)
        );
      }
      if (res.state.limitReached) setNotice("500-drop endless sowing limit reached; turn ended.");
      else setNotice("");
      return;
    }

    if (!room || isAnimating || busy) return;
    const side: 0 | 1 = room.seat;
    const projection = applyMove(room.game_state, side, pit);
    if (!projection.ok) {
      setError(projection.error);
      return;
    }
    const steps = traceMove(room.game_state, side, pit);
    setEventBanner("");
    const previousRoom = room;
    const optimisticRoom = {
      ...room,
      game_state: projection.state,
    };
    prevStateRef.current = projection.state;
    setRoom(optimisticRoom);
    reactToMove(previousRoom.game_state, projection.state, steps, side, side);
    if (steps.length > 0) playSteps(steps, projection.state);

    void act(async () => {
      try {
        const x = await postRoomApi("move", { code: room.code, pit, moveId: crypto.randomUUID() });
        if (x.ok) {
          sendSignal({ type: "move" });
        }
        setNotice(x.duplicate ? "Move already saved." : "");
        return x;
      } catch (error) {
        setRoom(previousRoom);
        prevStateRef.current = previousRoom.game_state;
        throw error;
      }
    });
  };

  // Record finished match once to local history/XP
  const activeState = localGame || room?.game_state;

  useEffect(() => {
    if (!activeState || activeState.status !== "finished") return;
    const key = room ? `${room.code}-${room.version}` : `local-${activeState.moves}-${activeState.captured.join("-")}`;
    if (recordedMatchKeyRef.current === key) return;
    recordedMatchKeyRef.current = key;

    const mySeat: 0 | 1 = localGame ? 0 : room ? room.seat : 0;
    const oppSeat: 0 | 1 = (1 - mySeat) as 0 | 1;
    const result: "win" | "loss" | "draw" =
      activeState.winner === null ? "draw" : activeState.winner === mySeat ? "win" : "loss";

    const rec = recordMatchResult({
      mode: room
        ? room.status === "finished" && !room.guest_name
          ? "private"
          : "online"
        : tutorialStep !== null
        ? "tutorial"
        : aiDifficulty
        ? "ai"
        : "local",
      opponent: activeState.players[oppSeat]?.name || "Opponent",
      opponentCharacter,
      result,
      playerScore: activeState.captured[mySeat],
      opponentScore: activeState.captured[oppSeat],
      moves: activeState.moves,
      rounds: activeState.round ?? 1,
    });
    setLastXpEarned(rec.xpEarned);
  }, [activeState, aiDifficulty, localGame, opponentCharacter, recordMatchResult, room, tutorialStep]);

  const leaveTable = () => {
    sound.stopMusic();
    if (room) void postRoomApi("leave", { code: room.code }).catch(() => {});
    setRoom(null);
    setLocalGame(null);
    setAiDifficulty(null);
    setTutorialStep(null);
    setEventBanner("");
    setNotice("");
    setError("");
    recordedMatchKeyRef.current = null;
    try {
      localStorage.removeItem("pallanguzhi-active-code");
    } catch {}
    speak("Vanakkam! Ready for another match whenever you are.", "normal");
  };

  if (showPixiDemo) {
    return (
      <div className="game-arena">
        <PixiDemoBoard onClose={() => setShowPixiDemo(false)} />
      </div>
    );
  }

  // LOBBY SCREEN (Matchmaking Queue OR Private Room Waiting for Guest)
  if (queued || (room && room.status === "waiting")) {
    const shareUrl =
      typeof window !== "undefined" && room ? `${window.location.origin}/play?room=${room.code}` : "";

    return (
      <div className="max-w-3xl mx-auto py-4">
        <div className="teak-panel p-6 sm:p-10 space-y-6">
          <KolamCorner position="tl" />
          <KolamCorner position="tr" />
          <KolamCorner position="bl" />
          <KolamCorner position="br" />

          <div className="relative z-10 flex items-center justify-between flex-wrap gap-3">
            <span className="eyebrow-tag">
              <span className="eyebrow-dot" />
              {queued ? t.lobby.searchingTitle : t.lobby.waitingTitle}
            </span>
            <span className="heritage-badge">{t.lobby.connected}</span>
          </div>

          <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-[#d6a24b]/60 bg-black/25 p-5 flex items-center gap-4">
              <HeritageAvatar role={seat0Character} size={58} active />
              <div>
                <p className="text-[11px] uppercase tracking-wider text-[#e7c278] m-0">
                  {t.lobby.seatHost}
                </p>
                <strong className="font-heritage text-xl text-[#fff5e2]">
                  {room ? room.host_name : profile?.name || quickName || displayName}
                </strong>
                <p className="text-xs text-[#cbb08c] m-0">Ready at the board</p>
              </div>
            </div>

            <div className="rounded-2xl border border-dashed border-[#9b6b3b] bg-black/20 p-5 flex items-center gap-4">
              <div className="w-[58px] h-[58px] rounded-full border-2 border-dashed border-[#d6a24b]/60 grid place-items-center text-xl animate-pulse text-[#e7c278]">
                🪔
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-[#cbb08c] m-0">
                  {t.lobby.seatGuest}
                </p>
                <strong className="font-heritage text-lg text-[#e8d5b8]">
                  {queued ? "Finding opponent…" : "Waiting for friend…"}
                </strong>
                <p className="text-xs text-[#a98f70] m-0">
                  {queued ? "Matching 1v1 player" : "Share the room code below"}
                </p>
              </div>
            </div>
          </div>

          {room && (
            <div className="relative z-10 rounded-2xl border border-[#d6a24b]/45 bg-black/30 p-5 text-center space-y-3">
              <p className="text-xs uppercase tracking-[0.2em] text-[#dec29a] m-0">
                {t.lobby.roomCode}
              </p>
              <div className="font-heritage text-3xl sm:text-4xl font-bold tracking-[0.24em] text-[#f5dfb0]">
                {room.code}
              </div>
              <div className="flex flex-wrap justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  className="btn-gold !py-2 !px-4 !text-xs"
                  onClick={() => {
                    void navigator.clipboard.writeText(room.code);
                    setCopiedCode(true);
                    setTimeout(() => setCopiedCode(false), 1800);
                  }}
                >
                  {copiedCode ? t.lobby.copied : t.lobby.copyCode}
                </button>
                <button
                  type="button"
                  className="btn-ivory !py-2 !px-4 !text-xs !bg-transparent !text-[#f5dfb0] !border-[#9b6b3b]"
                  onClick={() => {
                    void navigator.clipboard.writeText(shareUrl);
                    setNotice("Invite link copied to clipboard!");
                  }}
                >
                  Copy Invite Link
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `Join my Pallanguzhi match! Code: ${room.code} — ${shareUrl}`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-teak !py-2 !px-4 !text-xs"
                >
                  {t.lobby.inviteWa} ↗
                </a>
              </div>
            </div>
          )}

          {notice && <p className="relative z-10 text-center text-sm text-[#e7c278] m-0">{notice}</p>}
          {error && <p className="relative z-10 text-center text-sm text-[#ff9b87] m-0">{error}</p>}

          <div className="relative z-10 flex justify-center gap-3">
            {queued ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void cancelMatchmaking()}
                className="btn-teak"
              >
                {t.lobby.cancelSearch}
              </button>
            ) : (
              <button type="button" onClick={leaveTable} className="btn-teak">
                {t.leaveTable}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // GAMEPLAY + RESULTS SCREEN
  if (room || localGame) {
    const state = activeState!;
    const side = localGame ? localGame.turn : room ? room.seat : 0;
    const isMyTurn = localGame ? true : side === state.turn;
    const activeMoveStep = activePit === null ? null : activeStepType ?? (handCount > 0 ? "sow" : "pickup");
    const labels = displayPits || state.pits;
    const closedPits = state.closed || Array(14).fill(false);
    const captured = displayCaptured || state.captured;
    const playableFlags = labels.map(
      (n, idx) =>
        !isAnimating &&
        !busy &&
        !closedPits[idx] &&
        n > 0 &&
        isMyTurn &&
        state.status === "playing" &&
        ((idx < 7 && side === 0) || (idx >= 7 && side === 1))
    );

    const player0Name = localGame ? state.players[0].name : room?.host_name || "Player 1";
    const player1Name = localGame ? state.players[1]?.name || "Player 2" : room?.guest_name || "Opponent";

    return (
      <section className="game-arena space-y-3" aria-label="Pallanguzhi Gameplay Arena">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#e8cfa9]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={leaveTable}
              className="util-btn !bg-[#351f16] !text-[#f5dfb0] !border-[#855a3b]"
            >
              {t.leaveTable}
            </button>
            <Link
              href="/settings"
              className="util-btn !bg-[#351f16] !text-[#f5dfb0] !border-[#855a3b] no-underline"
            >
              ⚙ {t.nav.settings}
            </Link>
          </div>

          <div className="flex items-center gap-3">
            {room ? (
              <>
                <span className="tracking-wider uppercase text-[11px]">
                  Room <strong className="text-[#f5dfb0] tracking-widest">{room.code}</strong>
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                    room.opponent_online
                      ? "border-[#77a875]/60 bg-[#77a875]/15 text-[#b5e4b3]"
                      : "border-[#e7c278]/50 bg-[#e7c278]/10 text-[#f3dba4]"
                  }`}
                >
                  ● {room.opponent_online ? t.lobby.connected : t.lobby.reconnecting}
                </span>
              </>
            ) : (
              <span className="uppercase tracking-widest text-[11px]">
                {tutorialStep !== null
                  ? "COACHED TUTORIAL"
                  : aiDifficulty
                  ? `VS AMMACHI (${aiDifficulty.toUpperCase()})`
                  : "PASS & PLAY"}
              </span>
            )}
          </div>
        </div>

        {/* Scoreline */}
        <div className="scoreline">
          <div className={`scoreplayer ${state.turn === 1 ? "active" : ""}`}>
            <HeritageAvatar role={opponentCharacter} size={38} active={state.turn === 1} />
            <div>
              <strong>{player1Name}</strong>
              <small>
                NORTH ROW{!localGame && room?.seat === 1 ? " · YOU" : ""}
              </small>
            </div>
            <b>{captured[1]}</b>
          </div>

          <div className="round-pill">
            {state.status === "finished"
              ? t.matchComplete
              : isAnimating
              ? t.sowing
              : localGame
              ? `PLAYER ${state.turn === 0 ? "1" : "2"}'S TURN`
              : isMyTurn
              ? t.yourTurn
              : t.theirTurn}
            <span>
              ROUND {state.round ?? 1} · {state.moves} MOVES
            </span>
          </div>

          <div className={`scoreplayer ${state.turn === 0 ? "active" : ""}`}>
            <b>{captured[0]}</b>
            <div className="text-right">
              <strong>{player0Name}</strong>
              <small>
                SOUTH ROW{!localGame && room?.seat === 0 ? " · YOU" : ""}
              </small>
            </div>
            <HeritageAvatar role={seat0Character} size={38} active={state.turn === 0} />
          </div>
        </div>

        {/* Tutorial Coach Card */}
        {tutorialStep !== null && (
          <div className="max-w-3xl mx-auto rounded-xl border border-[#d6a24b] bg-[#fbf2df] text-[#3c2317] p-3.5 text-xs space-y-2">
            <div className="flex items-center justify-between gap-2">
              <strong className="uppercase tracking-wider text-[#8c3420]">
                Coached Match · {localGame?.moves ?? 0} moves
              </strong>
              <button
                type="button"
                onClick={() => setShowTactics((s) => !s)}
                className="util-btn !py-1 !px-2.5 !text-[11px]"
              >
                {showTactics ? "Hide Tactics" : "Show Tactics"}
              </button>
            </div>
            <p className="m-0 text-sm">{tutorialGuide}</p>
            {showTactics && (
              <ul className="m-0 pl-5 space-y-1 text-xs text-[#5d4232]">
                <li>Aim to drop your final seed before an empty pit to capture across the board.</li>
                <li>Four seeds in any pit score an immediate Pasu for that pit’s owner.</li>
                <li>Keep at least 5 captured seeds per pit to reopen your row next round.</li>
              </ul>
            )}
          </div>
        )}

        {/* Elder Speech Bubble */}
        <div className="elder-panel" role="status" aria-label="Character commentary">
          <MangaSpeech line={dialogue} enabled={dialogueEnabled} />
          {!dialogueEnabled && <span className="text-xs">Character commentary muted</span>}
          <button
            type="button"
            onClick={toggleDialogue}
            className="util-btn !py-1 !px-2.5 !text-[11px] ml-auto"
          >
            {dialogueEnabled ? "💬 On" : "💬 Off"}
          </button>
        </div>

        {/* Controls Bar */}
        <div className="board-controls" aria-label="Board preferences">
          <div className="ctrl-group">
            <span>VIEW</span>
            <button
              type="button"
              className={`pill ${renderMode === "2d" ? "on" : ""}`}
              onClick={() => setRenderMode("2d")}
            >
              2D Craft
            </button>
            <button
              type="button"
              className={`pill ${renderMode === "3d" ? "on" : ""}`}
              onClick={() => setRenderMode("3d")}
            >
              3D Heritage
            </button>
          </div>

          {renderMode === "3d" && (
            <div className="ctrl-group">
              <span>CAMERA</span>
              {(["overview", "overhead", "player"] as const).map((cam) => (
                <button
                  key={cam}
                  type="button"
                  className={`pill ${cameraPreset === cam ? "on" : ""}`}
                  onClick={() => setCameraPreset(cam)}
                >
                  {cam[0].toUpperCase() + cam.slice(1)}
                </button>
              ))}
            </div>
          )}

          <div className="ctrl-group">
            <span>SEEDS</span>
            {(["manjadi", "cowrie", "tamarind"] as const).map((st) => (
              <button
                key={st}
                type="button"
                className={`pill ${seedType === st ? "on" : ""}`}
                onClick={() => setSeedType(st)}
              >
                {st === "cowrie" ? "Sozhi" : st === "tamarind" ? "Puli Kottai" : "Manjadi"}
              </button>
            ))}
          </div>

          <div className="ctrl-group">
            <span>SPEED</span>
            {(["normal", "fast", "skip"] as const).map((sp) => (
              <button
                key={sp}
                type="button"
                className={`pill ${animSpeed === sp ? "on" : ""}`}
                onClick={() => setAnimSpeed(sp)}
              >
                {sp[0].toUpperCase() + sp.slice(1)}
              </button>
            ))}
            {isAnimating && (
              <button
                type="button"
                className="pill on"
                onClick={() => fastForwardRef.current?.()}
                aria-label="Fast-forward current move"
              >
                ⏩
              </button>
            )}
          </div>

          <div className="ctrl-group">
            <span>SOUND</span>
            <button
              type="button"
              className="pill"
              onClick={toggleMute}
              aria-label={muted ? "Unmute sound" : "Mute sound"}
            >
              {muted ? "🔇" : "🔊"}
            </button>
            <input
              aria-label="Sound volume"
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="w-16 accent-[#e7c278]"
            />
          </div>
        </div>

        {/* Board Stage (2D PixiJS Craft default OR optional 3D Teakwood Board + Accessible Pit Strip) */}
        <div className="board-stage">
          {eventBanner && <div className="event-banner">{eventBanner}</div>}

          {renderMode === "3d" ? (
            <Pallanguzhi3DScene
              pits={labels}
              closed={closedPits}
              playable={playableFlags}
              captured={captured}
              leftRole={seat0Character}
              rightRole={opponentCharacter}
              activePit={activePit}
              handCount={handCount}
              moveStep={activeMoveStep}
              pasuPit={pasuPit}
              capturePit={capturePit}
              recommendedPit={tutorialTargetPit}
              seedType={seedType}
              cameraPreset={cameraPreset}
              turn={state.turn}
              winner={state.winner}
              status={state.status}
              seat={room ? room.seat : 0}
              showCharacters={false}
              reducedMotion={reducedMotion}
              onSelectPit={(pit) => void makeMove(pit)}
            />
          ) : (
            <PixiBoard
              pits={labels}
              closed={closedPits}
              playable={playableFlags}
              activePit={activePit}
              handCount={handCount}
              pasuPit={pasuPit}
              capturePit={capturePit}
              seedType={seedType}
              reducedMotion={reducedMotion}
              onSelectPit={(pit) => void makeMove(pit)}
            />
          )}

          {/* Keyboard-accessible Pit Strip synchronized with 3D/2D canvas */}
          <div className="playboard" aria-label="Pallanguzhi pit controls">
            {labels
              .slice(7, 14)
              .reverse()
              .map((n, i) => {
                const idx = 13 - i;
                return renderPitButton(
                  idx,
                  n,
                  playableFlags[idx],
                  makeMove,
                  activePit === idx,
                  activePit === idx ? handCount : 0,
                  pasuPit === idx,
                  capturePit === idx,
                  closedPits[idx],
                  tutorialStep !== null && tutorialTargetPit === idx
                );
              })}
            <div className="board-divider">
              <span>பல்லாங்குழி</span>
              <span>TAP A GLOWING PIT ON THE 3D BOARD OR BELOW</span>
            </div>
            {labels.slice(0, 7).map((n, i) =>
              renderPitButton(
                i,
                n,
                playableFlags[i],
                makeMove,
                activePit === i,
                activePit === i ? handCount : 0,
                pasuPit === i,
                capturePit === i,
                closedPits[i],
                tutorialStep !== null && tutorialTargetPit === i
              )
            )}
          </div>
        </div>

        {/* Results OR Turn Guidance */}
        {state.status === "finished" ? (
          <div className="result" role="status" aria-live="polite">
            <div className="result-kicker">MATCH COMPLETE · ROUND {state.round ?? 1}</div>
            <h2>
              {state.winner === null
                ? "A Thoughtful Draw"
                : localGame && !aiDifficulty && tutorialStep === null
                ? `Player ${state.winner + 1} Wins`
                : state.winner === (room ? room.seat : 0)
                ? "A Glorious Victory!"
                : "Your Opponent Wins"}
            </h2>
            <div className="result-score">
              <span>
                {player0Name}
                <b>{state.captured[0]}</b>
              </span>
              <span>—</span>
              <span>
                {player1Name}
                <b>{state.captured[1]}</b>
              </span>
            </div>
            <div className="result-stats">
              <span>
                Total Seeds<b>{state.captured[0] + state.captured[1]}</b>
              </span>
              <span>
                Moves Played<b>{state.moves}</b>
              </span>
              <span>
                Rounds<b>{state.round ?? 1}</b>
              </span>
              {lastXpEarned !== null && (
                <span>
                  XP Earned<b>+{lastXpEarned}</b>
                </span>
              )}
            </div>
            <div className="result-actions">
              <button
                type="button"
                className="btn-gold"
                disabled={busy}
                onClick={() => {
                  if (localGame) {
                    if (aiDifficulty) startAi(aiDifficulty);
                    else if (tutorialStep !== null) loadTutorial(0);
                    else startLocal();
                  } else if (room) {
                    void act(async () => {
                      const x = await postRoomApi("rematch", { code: room.code });
                      sendSignal({ type: "rematch" });
                      return x;
                    });
                  }
                }}
              >
                {room && ((room.seat === 0 && room.rematch_host) || (room.seat === 1 && room.rematch_guest))
                  ? "Waiting for opponent…"
                  : `${t.playAgain} ↗`}
              </button>
              <Link href="/dashboard" className="btn-teak no-underline" onClick={leaveTable}>
                {t.returnDashboard}
              </Link>
              <button type="button" className="btn-ivory" onClick={leaveTable}>
                Change Mode
              </button>
            </div>
          </div>
        ) : (
          <p className="text-center font-heritage text-sm text-[#e8cfab] m-0 pt-1">
            {isAnimating ? t.sowingHint : isMyTurn ? t.selectPitHint : t.waitOpponentHint}
          </p>
        )}

        {/* Online Reactions */}
        {room && (
          <div className="flex flex-wrap justify-center gap-2 pt-1" aria-label="Preset reactions">
            {["👏 Nice!", "🙏 Vanakkam", "😮 What a move!", "🍀 Good luck!"].map((rx) => (
              <button
                key={rx}
                type="button"
                className="pill !bg-[#3b2218] !border !border-[#785337]"
                onClick={() => {
                  setReactionBanner(rx);
                  sendSignal({ type: "reaction", payload: rx });
                  setTimeout(() => setReactionBanner(""), 2200);
                }}
              >
                {rx}
              </button>
            ))}
          </div>
        )}

        {reactionBanner && (
          <p className="text-center text-sm font-semibold text-[#f5dfb0] m-0">{reactionBanner}</p>
        )}
        {notice && <p className="text-center text-xs text-[#b5e4b3] m-0">{notice}</p>}
        {error && (
          <p role="alert" className="text-center text-xs text-[#ff9b87] m-0">
            {error}
          </p>
        )}
      </section>
    );
  }

  // GAME SELECTION HUB
  return (
    <div className="space-y-7">
      <section className="teak-panel p-6 sm:p-8">
        <KolamCorner position="tl" />
        <KolamCorner position="tr" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="eyebrow-tag">CHOOSE YOUR TABLE · 100% FREE TO PLAY</div>
            <h1 className="font-heritage text-3xl sm:text-4xl font-semibold text-[#fff5e2] m-0">
              Game Selection &amp; Lobby
            </h1>
            <p className="text-sm text-[#dec5a2] max-w-2xl m-0">
              Select 1v1 online matchmaking, create a private friend room, challenge Ammachi in 3D, or learn the traditional rules.
            </p>
          </div>
          <button
            type="button"
            className="btn-ivory !bg-transparent !text-[#f5dfb0] !border-[#9b6b3b]"
            onClick={() => setRulesModal(true)}
          >
            📜 {t.modes.rulesTitle}
          </button>
        </div>
      </section>

      {/* Quick Guest Name Bar if no profile saved yet */}
      {!profile && (
        <div className="heritage-card p-5 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-5">
            <label htmlFor="playGuestName" className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">
              {t.yourName}
            </label>
            <input
              id="playGuestName"
              className="heritage-input"
              maxLength={24}
              value={quickName}
              onChange={(e) => setQuickName(e.target.value)}
              placeholder={t.namePlaceholder}
            />
          </div>
          <div className="md:col-span-3">
            <label htmlFor="playGuestAge" className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">
              Age
            </label>
            <input
              id="playGuestAge"
              type="number"
              min={1}
              max={120}
              className="heritage-input"
              value={quickAge}
              onChange={(e) => setQuickAge(e.target.value)}
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="playGuestGender" className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">
              Gender
            </label>
            <select
              id="playGuestGender"
              className="heritage-input"
              value={quickGender}
              onChange={(e) => setQuickGender(e.target.value as "male" | "female")}
            >
              <option value="female">Female</option>
              <option value="male">Male</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <button
              type="button"
              onClick={() => void ensurePlayerName()}
              className="btn-gold w-full h-[44px]"
            >
              Save
            </button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-[#b93221] bg-[#b93221]/10 border border-[#b93221]/30 rounded-xl p-3 m-0">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm text-[#3d6b3b] bg-[#3d6b3b]/10 border border-[#3d6b3b]/30 rounded-xl p-3 m-0">
          {notice}
        </p>
      )}

      {/* Mode Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {/* Quick Match */}
        <div className="heritage-card p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <span className="heritage-badge">Online 1v1</span>
            <h2 className="font-heritage text-2xl font-semibold m-0">{t.modes.quickTitle}</h2>
            <p className="text-sm text-[var(--text-muted)] m-0">{t.modes.quickDesc}</p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void startOnline("matchmake")}
            className="btn-gold w-full"
          >
            {t.findPlayer} →
          </button>
        </div>

        {/* Create Private Room */}
        <div className="heritage-card p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <span className="heritage-badge">Invite Link</span>
            <h2 className="font-heritage text-2xl font-semibold m-0">{t.modes.friendTitle}</h2>
            <p className="text-sm text-[var(--text-muted)] m-0">{t.modes.friendDesc}</p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void startOnline("create")}
            className="btn-teak w-full"
          >
            {t.createRoom} ↗
          </button>
        </div>

        {/* Join Private Room */}
        <div className="heritage-card p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <span className="heritage-badge">8-Char Code</span>
            <h2 className="font-heritage text-2xl font-semibold m-0">{t.modes.privateTitle}</h2>
            <p className="text-sm text-[var(--text-muted)] m-0">{t.modes.privateDesc}</p>
          </div>
          <div className="flex gap-2">
            <input
              aria-label="Room code"
              maxLength={8}
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
              placeholder={t.roomCodePlaceholder}
              className="heritage-input tracking-widest uppercase"
            />
            <button
              type="button"
              disabled={busy || codeInput.trim().length !== 8}
              onClick={() => void joinPrivateRoom()}
              className="btn-gold shrink-0"
            >
              {t.join}
            </button>
          </div>
        </div>

        {/* Challenge Ammachi AI */}
        <div className="heritage-card p-6 flex flex-col justify-between space-y-4 md:col-span-2">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-2">
              <span className="heritage-badge">5 Strengths · Alpha-Beta AI</span>
              <h2 className="font-heritage text-2xl font-semibold m-0">{t.modes.aiTitle}</h2>
              <p className="text-sm text-[var(--text-muted)] m-0">{t.modes.aiDesc}</p>
            </div>
            <HeritageAvatar role="ammachi" size={56} active />
          </div>
          <div className="flex flex-wrap gap-2">
            {(["easy", "casual", "medium", "hard", "expert"] as const).map((diff) => (
              <button
                key={diff}
                type="button"
                onClick={() => startAi(diff)}
                className="btn-ivory capitalize"
              >
                {diff}
              </button>
            ))}
          </div>
        </div>

        {/* Pass & Play + Tutorial */}
        <div className="heritage-card p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <span className="heritage-badge">Local &amp; Learning</span>
            <h2 className="font-heritage text-2xl font-semibold m-0">{t.modes.localTitle}</h2>
            <p className="text-sm text-[var(--text-muted)] m-0">{t.modes.localDesc}</p>
          </div>
          <div className="grid gap-2">
            <button type="button" onClick={startLocal} className="btn-teak w-full">
              {t.passAndPlay} →
            </button>
            <button type="button" onClick={() => loadTutorial(0)} className="btn-ivory w-full">
              ✦ {t.tutorialBtn}
            </button>
            <button type="button" onClick={() => setShowPixiDemo(true)} className="btn-ivory w-full">
              ★ 2D Animated Demo Turn
            </button>
          </div>
        </div>
      </div>

      {/* Rules Modal */}
      {rulesModal && (
        <div className="modalback" onClick={() => setRulesModal(false)}>
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="rules-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="close"
              onClick={() => setRulesModal(false)}
              aria-label="Close"
            >
              ×
            </button>
            <div className="eyebrow-tag">TRADITIONAL TAMIL FIVE-SEED VARIANT</div>
            <h2 id="rules-modal-title" className="font-heritage text-2xl mt-2 mb-3">
              The way we play.
            </h2>
            <ol className="pl-5 space-y-2 text-sm text-[var(--text-muted)]">
              <li>Each of the 14 pits begins with 5 seeds (70 seeds total).</li>
              <li>Pick any non-empty pit on your side and sow one seed anticlockwise.</li>
              <li>When your hand empties, relay by lifting seeds from the next pit if non-empty.</li>
              <li>If the next pit is empty, capture the pit beyond it AND its opposite pit.</li>
              <li>Whenever 4 seeds land in a pit, they are captured immediately as Pasu.</li>
              <li>Rounds refill 5 seeds per pit from reserves; unfilled pits close until one side has under 5 seeds.</li>
            </ol>
          </section>
        </div>
      )}
    </div>
  );
}

function handlePitKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, index: number) {
  let nextIndex: number | null = null;
  if (e.key === "ArrowRight") nextIndex = index < 7 ? (index + 1) % 7 : 7 + ((index - 7 + 6) % 7);
  else if (e.key === "ArrowLeft") nextIndex = index < 7 ? (index + 6) % 7 : 7 + ((index - 7 + 1) % 7);
  else if (e.key === "ArrowUp" || e.key === "ArrowDown") nextIndex = 13 - index;

  if (nextIndex !== null) {
    e.preventDefault();
    document.querySelector<HTMLButtonElement>(`button[data-pit="${nextIndex}"]`)?.focus();
  }
}

function renderPitButton(
  index: number,
  count: number,
  enabled: boolean,
  onMove: (pit: number) => void,
  isActive: boolean,
  handCount: number,
  isPasu: boolean,
  isCapture: boolean,
  isClosed: boolean,
  recommended: boolean
) {
  return (
    <button
      key={index}
      type="button"
      data-pit={index}
      className={`pit ${enabled ? "canplay" : ""} ${recommended ? "coach-recommended" : ""} ${
        isActive ? "sowing-active" : ""
      } ${isPasu ? "pasu-flash" : ""} ${isCapture ? "capture-flash" : ""} ${
        isClosed ? "pit-closed" : ""
      }`}
      disabled={!enabled}
      onClick={() => void onMove(index)}
      onKeyDown={(e) => handlePitKeyDown(e, index)}
      aria-label={`Pit ${(index % 7) + 1}, ${isClosed ? "closed" : `${count} seeds`}${
        enabled ? ", select to play" : ""
      }`}
    >
      {recommended && <span className="coach-badge">BEST MOVE</span>}
      {isActive && handCount > 0 && <span className="hand-badge">✋ {handCount}</span>}
      <span className="pit-index">P{(index % 7) + 1}</span>
      <b>{isClosed ? "✕" : count}</b>
    </button>
  );
}

function explainRecommendedMove(state: GameState, pit: number): string {
  const steps = traceMove(state, state.turn, pit);
  const capture = steps.find((step) => step.type === "capture" && step.actor === state.turn);
  if (capture?.type === "capture") {
    return `Tap Pit ${(pit % 7) + 1} to capture ${capture.count} seeds across the board.`;
  }
  const pasu = steps.find((step) => step.type === "pasu" && step.owner === state.turn);
  if (pasu?.type === "pasu") {
    return `Tap Pit ${(pit % 7) + 1} to trigger a 4-seed Pasu at Pit ${(pasu.pit % 7) + 1}.`;
  }
  const relay = steps.find((step) => step.type === "relay");
  if (relay?.type === "relay") {
    return `Tap Pit ${(pit % 7) + 1} to start a relay chain at Pit ${(relay.pit % 7) + 1}.`;
  }
  return `Tap Pit ${(pit % 7) + 1} to sow its ${state.pits[pit]} seeds anticlockwise.`;
}

function explainMoveOutcome(before: GameState, after: GameState, steps: MoveStep[]): string {
  const capture = steps.find((step) => step.type === "capture" && step.actor === before.turn);
  if (capture?.type === "capture") return `Great capture! You collected ${capture.count} seeds.`;
  const pasu = steps.find((step) => step.type === "pasu" && step.owner === before.turn);
  if (pasu?.type === "pasu") return `Four seeds formed a Pasu at Pit ${(pasu.pit % 7) + 1}!`;
  const gained = after.captured[before.turn] - before.captured[before.turn];
  if (gained > 0) return `Nice! This move added ${gained} seeds to your reserve.`;
  return "Seeds sown cleanly. Watch Ammachi's reply!";
}
