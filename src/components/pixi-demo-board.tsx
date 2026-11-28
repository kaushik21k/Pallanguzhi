"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { applyMove, emptyGame, traceMove, type GameState, type MoveStep } from "@/lib/game/engine";
import { sound } from "@/lib/sound";

type Speed = "normal" | "fast" | "skip";

function makeDemoState(): GameState {
  const g = emptyGame([
    { id: "demo-1", name: "Player 1" },
    { id: "demo-2", name: "Player 2" },
  ]);
  g.status = "playing";
  g.pits = [2, 3, 0, 3, 0, 0, 0, 0, 5, 1, 1, 1, 1, 1];
  g.captured = [26, 26];
  return g;
}

export function PixiDemoBoard({ onClose }: { onClose: () => void }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const appRef = useRef<import("pixi.js").Application | null>(null);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);
  const drawBoardRef = useRef<((pits: number[], highlightPit?: number | null, effectPit?: number | null, effectType?: "pasu" | "capture" | null) => void) | null>(null);
  const handRef = useRef<import("pixi.js").Container | null>(null);
  const pitCentersRef = useRef<{ x: number; y: number }[]>([]);

  const initialState = useMemo(() => makeDemoState(), []);
  const finalResult = useMemo(() => {
    const r = applyMove(initialState, 0, 0);
    return r.ok ? r.state : initialState;
  }, [initialState]);
  const steps = useMemo(() => traceMove(initialState, 0, 0), [initialState]);

  const [pits, setPits] = useState<number[]>(() => [...initialState.pits]);
  const [captured, setCaptured] = useState<[number, number]>(() => [...initialState.captured]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<Speed>("normal");
  const [muted, setMuted] = useState(sound.muted);
  const [statusText, setStatusText] = useState("Tap Play Demo Turn to watch a 70-seed turn with Pasu, Relay, and Opposite-Pit Capture.");
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Initialize PixiJS only on the client, with strict cleanup
  useEffect(() => {
    let destroyed = false;
    let resizeObserver: ResizeObserver | null = null;

    const init = async () => {
      const container = hostRef.current;
      if (!container) return;
      const PIXI = await import("pixi.js");
      if (destroyed) return;

      // Ensure no duplicate canvas
      container.innerHTML = "";

      const app = new PIXI.Application();
      await app.init({
        backgroundAlpha: 0,
        antialias: true,
        autoDensity: true,
        resolution: Math.min(window.devicePixelRatio || 1, 2),
        resizeTo: container,
      });

      if (destroyed) {
        app.destroy(true, { children: true });
        return;
      }

      appRef.current = app;
      container.appendChild(app.canvas);

      const boardLayer = new PIXI.Container();
      const seedLayer = new PIXI.Container();
      const fxLayer = new PIXI.Container();
      const hand = new PIXI.Container();
      handRef.current = hand;

      // Simple original 2D comic hand graphic
      const handG = new PIXI.Graphics();
      handG.roundRect(-16, -14, 32, 26, 12).fill(0xf2c29b).stroke({ width: 3, color: 0x2a1812 });
      handG.circle(-8, -14, 6).fill(0xf2c29b).stroke({ width: 2.5, color: 0x2a1812 });
      handG.circle(0, -16, 6).fill(0xf2c29b).stroke({ width: 2.5, color: 0x2a1812 });
      handG.circle(8, -14, 6).fill(0xf2c29b).stroke({ width: 2.5, color: 0x2a1812 });
      hand.addChild(handG);
      hand.visible = false;

      app.stage.addChild(boardLayer, seedLayer, fxLayer, hand);

      const draw = (
        currentPits: number[],
        highlightPit: number | null = null,
        effectPit: number | null = null,
        effectType: "pasu" | "capture" | null = null
      ) => {
        const w = app.screen.width;
        const h = app.screen.height;
        if (w < 10 || h < 10) return;

        const portrait = w < 520 && h > w;
        boardLayer.removeChildren();
        seedLayer.removeChildren();
        fxLayer.removeChildren();

        // Carved 2D comic wooden board
        const pad = 12;
        const bw = w - pad * 2;
        const bh = h - pad * 2;
        const boardG = new PIXI.Graphics();
        boardG.roundRect(pad, pad + 5, bw, bh, 28).fill(0x2a1812); // drop shadow
        boardG.roundRect(pad, pad, bw, bh, 28).fill(0x7c4328).stroke({ width: 4, color: 0x2a1812 });
        boardG.roundRect(pad + 8, pad + 8, bw - 16, bh - 16, 22).stroke({ width: 2, color: 0xc18a55, alpha: 0.45 });
        boardLayer.addChild(boardG);

        const centers: { x: number; y: number }[] = Array(14);
        const pitRadius = portrait
          ? Math.min(bw * 0.16, bh / 17)
          : Math.min(bw / 18, bh * 0.19);

        for (let i = 0; i < 14; i++) {
          let cx = 0;
          let cy = 0;
          if (portrait) {
            // Rotate layout vertically for narrow phones: Player 0 left (0..6 bottom-to-top), Player 1 right (7..13 top-to-bottom)
            const isTopSide = i >= 7;
            const row = isTopSide ? i - 7 : 6 - i;
            cx = isTopSide ? pad + bw * 0.7 : pad + bw * 0.3;
            cy = pad + 26 + ((bh - 52) / 6) * row;
          } else {
            const isTop = i >= 7;
            const col = isTop ? 13 - i : i;
            cx = pad + 34 + ((bw - 68) / 6) * col;
            cy = isTop ? pad + bh * 0.3 : pad + bh * 0.7;
          }
          centers[i] = { x: cx, y: cy };

          const pitG = new PIXI.Graphics();
          const isHl = highlightPit === i;
          const isFx = effectPit === i;
          pitG.circle(cx, cy, pitRadius).fill(0x3e2119).stroke({
            width: isHl || isFx ? 3.5 : 2.5,
            color: isFx ? (effectType === "pasu" ? 0xffd166 : 0x86a47c) : isHl ? 0xf6d69c : 0x2a1812,
          });
          boardLayer.addChild(pitG);

          // Solid 2D comic seeds
          const count = Math.min(currentPits[i] ?? 0, 12);
          for (let s = 0; s < count; s++) {
            const angle = (s * 2.399) + i * 0.7;
            const r = s === 0 ? 0 : Math.min(pitRadius * 0.55, 4 + Math.sqrt(s) * (pitRadius * 0.17));
            const sx = cx + Math.cos(angle) * r;
            const sy = cy + Math.sin(angle) * r;
            const seedG = new PIXI.Graphics();
            seedG.ellipse(sx, sy, Math.max(4, pitRadius * 0.19), Math.max(3, pitRadius * 0.14))
              .fill(0xf7e4bc)
              .stroke({ width: 1.5, color: 0x2a1812 });
            seedLayer.addChild(seedG);
          }
        }

        pitCentersRef.current = centers;
      };

      drawBoardRef.current = draw;
      draw(pits);

      resizeObserver = new ResizeObserver(() => {
        if (!destroyed && drawBoardRef.current) {
          drawBoardRef.current(pits);
        }
      });
      resizeObserver.observe(container);
    };

    void init();

    return () => {
      destroyed = true;
      if (timelineRef.current) {
        timelineRef.current.kill();
        timelineRef.current = null;
      }
      if (resizeObserver) resizeObserver.disconnect();
      if (appRef.current) {
        appRef.current.destroy(true, { children: true });
        appRef.current = null;
      }
      drawBoardRef.current = null;
      handRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Redraw when pits change outside of GSAP or on resize
  useEffect(() => {
    if (drawBoardRef.current) drawBoardRef.current(pits);
  }, [pits]);

  const snapToFinal = useCallback(() => {
    if (timelineRef.current) {
      timelineRef.current.kill();
      timelineRef.current = null;
    }
    if (handRef.current) handRef.current.visible = false;
    setPits([...finalResult.pits]);
    setCaptured([...finalResult.captured]);
    setIsPlaying(false);
    setStatusText("Demo complete: Pasu (+4), Relay pickup, and Opposite-Pit Capture (+6) finished. Total: 70 seeds.");
    drawBoardRef.current?.(finalResult.pits);
  }, [finalResult]);

  // If browser tab is hidden during animation, snap immediately to final state
  useEffect(() => {
    if (typeof document === "undefined") return;
    const onVis = () => {
      if (document.hidden && isPlaying) {
        snapToFinal();
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [isPlaying, snapToFinal]);

  const playDemo = useCallback(async () => {
    if (isPlaying) return;
    if (speed === "skip" || reducedMotion) {
      snapToFinal();
      return;
    }

    const { default: gsap } = await import("gsap");
    if (timelineRef.current) timelineRef.current.kill();

    setIsPlaying(true);
    setPits([...initialState.pits]);
    setCaptured([...initialState.captured]);
    setStatusText("Starting demo turn from Pit 1…");

    const mult = speed === "fast" ? 0.45 : 1;
    const tl = gsap.timeline({
      onComplete: () => {
        if (handRef.current) handRef.current.visible = false;
        setPits([...finalResult.pits]);
        setCaptured([...finalResult.captured]);
        setIsPlaying(false);
        setStatusText("Demo complete: Pasu (+4), Relay pickup, and Opposite-Pit Capture (+6) finished. Total: 70 seeds.");
      },
    });
    timelineRef.current = tl;

    const hand = handRef.current;
    const centers = pitCentersRef.current;

    steps.forEach((step: MoveStep, idx: number) => {
      const targetPit =
        step.type === "capture" ? step.capturePit : step.type === "limit" ? step.pit : step.pit;
      const pos = centers[targetPit] || { x: 100, y: 100 };

      tl.call(() => {
        setPits([...step.pits]);
        setCaptured([...step.captured]);
        drawBoardRef.current?.(
          step.pits,
          targetPit,
          step.type === "pasu" || step.type === "capture" ? targetPit : null,
          step.type === "pasu" ? "pasu" : step.type === "capture" ? "capture" : null
        );

        if (step.type === "pickup") {
          sound.playPickup();
          setStatusText(`Picked up ${step.hand} seeds from Pit ${step.pit + 1}.`);
        } else if (step.type === "sow") {
          sound.playSow(idx);
        } else if (step.type === "pasu") {
          sound.playCapture(true);
          setStatusText(`Pasu! Pit ${step.pit + 1} reached 4 seeds — +4 captured immediately.`);
        } else if (step.type === "relay") {
          sound.playPickup();
          setStatusText(`Relay! Hand emptied, picked up ${step.hand} seeds from Pit ${step.pit + 1}.`);
        } else if (step.type === "capture") {
          sound.playCapture(false);
          setStatusText(
            `Capture! Pit ${step.emptyPit + 1} was empty — captured Pit ${step.capturePit + 1} + opposite Pit ${(step.oppositePit ?? 0) + 1} (+${step.count} seeds).`
          );
        }
      });

      if (hand) {
        tl.set(hand, { visible: true });
        tl.to(hand, {
          x: pos.x,
          y: pos.y - 26,
          duration: (step.type === "sow" ? 0.16 : 0.24) * mult,
          ease: "power2.out",
        });
        // Squash and stretch on the hand (seeds stay solid)
        tl.to(hand.scale, {
          x: 1.18,
          y: 0.84,
          duration: 0.07 * mult,
          yoyo: true,
          repeat: 1,
          ease: "power1.inOut",
        });
      }

      if (step.type === "pasu" || step.type === "capture") {
        tl.to({}, { duration: 0.45 * mult });
      }
    });
  }, [isPlaying, speed, reducedMotion, snapToFinal, initialState, finalResult, steps]);

  const handleSpeed = (next: Speed) => {
    setSpeed(next);
    if (next === "skip" && isPlaying) {
      snapToFinal();
    }
  };

  const toggleMute = () => {
    const next = !muted;
    sound.muted = next;
    setMuted(next);
  };

  return (
    <section className="demo-shell" aria-label="PixiJS 2D Comic Demo Turn">
      <div className="game-head">
        <button
          className="ghost"
          onClick={() => {
            if (timelineRef.current) timelineRef.current.kill();
            onClose();
          }}
        >
          ← Back
        </button>
        <div className="roomcode">
          PIXIS + GSAP <b>DEMO TURN</b>
        </div>
        <button className="ghost small sound-btn" onClick={toggleMute}>
          {muted ? "🔇 Muted" : "🔊 Sound"}
        </button>
      </div>

      <div className="scoreline" style={{ margin: "8px auto" }}>
        <div className="scoreplayer">
          <span>Player 2 Store</span>
          <b>{captured[1]}</b>
        </div>
        <div className="round">
          TOTAL SEEDS: {pits.reduce((a, b) => a + b, 0) + captured[0] + captured[1]}
        </div>
        <div className="scoreplayer right">
          <b>{captured[0]}</b>
          <span>Player 1 Store</span>
        </div>
      </div>

      <div className="pixi-stage" ref={hostRef} />

      <div className="tutorial-card" role="status" style={{ marginTop: 10 }}>
        <strong>Demo Narration</strong>
        <p>{statusText}</p>
      </div>

      <div className="board-controls">
        <button className="primary" style={{ height: 38, padding: "0 16px" }} disabled={isPlaying} onClick={() => void playDemo()}>
          {isPlaying ? "Playing…" : "Play Demo Turn"}
        </button>
        <button
          className="secondary"
          style={{ height: 38 }}
          disabled={isPlaying}
          onClick={() => {
            setPits([...initialState.pits]);
            setCaptured([...initialState.captured]);
            void playDemo();
          }}
        >
          Replay
        </button>
        <div className="ctrl-group">
          <span>SPEED</span>
          {(["normal", "fast", "skip"] as const).map((sp) => (
            <button key={sp} className={`pill ${speed === sp ? "on" : ""}`} onClick={() => handleSpeed(sp)}>
              {sp[0].toUpperCase() + sp.slice(1)}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
