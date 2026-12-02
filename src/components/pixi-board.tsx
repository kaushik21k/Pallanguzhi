"use client";
import { useEffect, useRef } from "react";

export type SeedType = "manjadi" | "cowrie" | "tamarind";

interface PixiBoardProps {
  pits: number[];
  closed: boolean[];
  playable: boolean[];
  activePit: number | null;
  handCount: number;
  pasuPit: number | null;
  capturePit: number | null;
  seedType: SeedType;
  reducedMotion?: boolean;
  onSelectPit: (pit: number) => void;
}

/** Original, resolution-aware 2D craft board. Game state and legal moves always come from the engine. */
export function PixiBoard({
  pits, closed, playable, activePit, handCount, pasuPit, capturePit, seedType,
  reducedMotion = false, onSelectPit,
}: PixiBoardProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const appRef = useRef<import("pixi.js").Application | null>(null);
  const drawRef = useRef<(() => void) | null>(null);
  const handRef = useRef<import("pixi.js").Container | null>(null);
  const gsapRef = useRef<typeof import("gsap").default | null>(null);
  const destroyedRef = useRef(false);
  const centersRef = useRef<{ x: number; y: number }[]>([]);
  const propsRef = useRef({ pits, closed, playable, activePit, handCount, pasuPit, capturePit, seedType, onSelectPit });
  propsRef.current = { pits, closed, playable, activePit, handCount, pasuPit, capturePit, seedType, onSelectPit };

  useEffect(() => {
    let destroyed = false;
    destroyedRef.current = false;
    let resizeObserver: ResizeObserver | null = null;
    let seedTextures: Record<SeedType, import("pixi.js").Texture> | null = null;

    const init = async () => {
      const container = hostRef.current;
      if (!container) return;
      const PIXI = await import("pixi.js");
      if (destroyed) return;
      container.replaceChildren();
      const app = new PIXI.Application();
      await app.init({
        backgroundAlpha: 0, antialias: true, autoDensity: true,
        resolution: Math.min(window.devicePixelRatio || 1, 1.75), resizeTo: container,
      });
      if (destroyed) { app.destroy(true, { children: true }); return; }
      appRef.current = app;
      container.appendChild(app.canvas);
      app.canvas.setAttribute("aria-hidden", "true");

      // Bake the three original seed illustrations once. Reuse their textures for all pits and redraws.
      const makeSeed = async (kind: SeedType) => {
        const art = new PIXI.Graphics();
        if (kind === "manjadi") {
          art.ellipse(13, 10, 10.8, 8.3).fill(0x8f1d24);
          art.ellipse(12, 9, 8.7, 7).fill({ color: 0xd64237, alpha: 0.95 });
          art.ellipse(13, 10, 10.8, 8.3).stroke({ width: 1.1, color: 0x48131a, alpha: 0.9 });
          art.ellipse(8.5, 6, 3.1, 1.8).fill({ color: 0xffd3a0, alpha: 0.68 });
          art.circle(18, 13, 1.1).fill({ color: 0x4c1519, alpha: 0.7 });
        } else if (kind === "tamarind") {
          art.roundRect(3, 2, 20, 15, 5).fill(0x25140f);
          art.roundRect(3, 1, 19, 14, 5).fill(0x63351f);
          art.roundRect(4, 2, 16, 11, 4).fill({ color: 0x945a32, alpha: 0.82 });
          art.ellipse(8, 5, 4, 1.7).fill({ color: 0xd09a60, alpha: 0.6 });
          art.roundRect(3, 1, 19, 14, 5).stroke({ width: 0.9, color: 0x321a12 });
          for (let i = 0; i < 4; i++) art.circle(8 + i * 3, 11 + (i % 2), 0.55).fill({ color: 0x351c12, alpha: 0.72 });
        } else {
          // Cream cowrie with raised rim and a dark toothed slit.
          art.ellipse(13, 10, 10.4, 8.7).fill(0x8f7957);
          art.ellipse(12.5, 8.8, 9, 7.4).fill(0xf0dfb8);
          art.ellipse(10, 6, 4.1, 2).fill({ color: 0xfff7de, alpha: 0.86 });
          art.ellipse(14, 11.5, 6.5, 3.1).fill({ color: 0xc3a97e, alpha: 0.72 });
          art.ellipse(13, 9.6, 4.7, 1.7).fill(0x634c35);
          for (let i = -2; i <= 2; i++) art.roundRect(12 + i * 1.6, 8.6, 0.8, 2, 0.4).fill(0xf0dfb8);
          art.ellipse(13, 10, 10.4, 8.7).stroke({ width: 1.1, color: 0x806d4f });
        }
        const texture = app.renderer.generateTexture({ target: art, resolution: 2 });
        art.destroy();
        return texture;
      };
      seedTextures = {
        manjadi: await makeSeed("manjadi"),
        tamarind: await makeSeed("tamarind"),
        cowrie: await makeSeed("cowrie"),
      };
      if (destroyed) { Object.values(seedTextures).forEach((t) => t.destroy(true)); app.destroy(true, { children: true }); return; }

      const boardLayer = new PIXI.Container();
      const seedLayer = new PIXI.Container();
      const labelLayer = new PIXI.Container();
      const hand = new PIXI.Container();
      handRef.current = hand;
      const handG = new PIXI.Graphics();
      handG.roundRect(-13, -10, 26, 21, 10).fill(0xe5ad80).stroke({ width: 1.5, color: 0x5c321f });
      handG.circle(-7, -10, 4.6).fill(0xe5ad80).stroke({ width: 1, color: 0x5c321f });
      handG.circle(0, -12, 4.6).fill(0xe5ad80).stroke({ width: 1, color: 0x5c321f });
      handG.circle(7, -10, 4.6).fill(0xe5ad80).stroke({ width: 1, color: 0x5c321f });
      hand.addChild(handG);
      hand.visible = false;
      app.stage.addChild(boardLayer, seedLayer, labelLayer, hand);

      const draw = () => {
        const w = app.screen.width, h = app.screen.height;
        if (w < 10 || h < 10 || !seedTextures) return;
        const { pits: curPits, closed: curClosed, playable: curPlay, activePit: curActive,
          pasuPit: curPasu, capturePit: curCap, seedType: curSeed, onSelectPit: select } = propsRef.current;
        boardLayer.removeChildren(); seedLayer.removeChildren(); labelLayer.removeChildren();
        const pad = 13, bw = w - pad * 2, bh = h - pad * 2;
        const boardG = new PIXI.Graphics();
        // Layered beveled rosewood with hand-drawn grain and brass inlay.
        boardG.roundRect(pad + 4, pad + 8, bw, bh, 37).fill({ color: 0x0d0908, alpha: 0.55 });
        boardG.roundRect(pad, pad + 5, bw, bh, 35).fill(0x321811).stroke({ width: 2, color: 0x21110d });
        boardG.roundRect(pad, pad, bw, bh, 34).fill(0x51291c).stroke({ width: 2, color: 0x28140f });
        boardG.roundRect(pad + 3, pad + 3, bw - 6, bh - 6, 31).fill(0x713b27).stroke({ width: 1.5, color: 0xb17b50, alpha: 0.85 });
        boardG.roundRect(pad + 8, pad + 8, bw - 16, bh - 16, 27).fill(0x693622).stroke({ width: 1, color: 0x3c1d14, alpha: 0.9 });
        // Grain follows the board's long axis and is clipped by the inset visually through low contrast.
        for (let i = 0; i < 17; i++) {
          const yy = pad + 14 + (bh - 28) * i / 16;
          boardG.moveTo(pad + 13, yy).bezierCurveTo(w * 0.32, yy + Math.sin(i * 1.7) * 4, w * 0.66, yy - Math.cos(i) * 4, w - pad - 13, yy + Math.sin(i) * 2).stroke({ width: i % 4 === 0 ? 1.2 : 0.65, color: i % 3 === 0 ? 0xc1875d : 0x351a12, alpha: i % 3 === 0 ? 0.19 : 0.26 });
        }
        // Twin inner pinstripes and small corner rosettes evoke traditional carved joinery.
        boardG.roundRect(pad + 11, pad + 11, bw - 22, bh - 22, 24).stroke({ width: 0.75, color: 0xe0b875, alpha: 0.6 });
        boardG.roundRect(pad + 14, pad + 14, bw - 28, bh - 28, 21).stroke({ width: 0.55, color: 0x2d170f, alpha: 0.7 });
        const mx = w / 2, my = h / 2;
        for (const x of [pad + 22, w - pad - 22]) for (const y of [pad + 22, h - pad - 22]) {
          boardG.circle(x, y, 4.5).stroke({ width: 0.8, color: 0xe3b972, alpha: 0.72 });
          boardG.circle(x, y, 1.1).fill({ color: 0xe3b972, alpha: 0.8 });
        }
        // A compact kolam medallion in the centre rail.
        boardG.circle(mx, my, 10).stroke({ width: 1, color: 0xe3bf8a, alpha: 0.62 });
        boardG.circle(mx, my, 4.2).stroke({ width: 0.8, color: 0xe3bf8a, alpha: 0.75 });
        for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; boardG.circle(mx + Math.cos(a) * 14, my + Math.sin(a) * 14, 1.35).fill({ color: 0xe3bf8a, alpha: 0.7 }); }
        boardLayer.addChild(boardG);

        const style = { fontFamily: "serif", fontSize: Math.max(8, Math.min(11, w / 58)), fill: 0xe1c39c, alpha: 0.72, letterSpacing: 1 };
        const upper = new PIXI.Text({ text: "←  SOWING PATH", style }); upper.anchor.set(0.5); upper.x = mx - Math.min(105, w * .15); upper.y = my;
        const lower = new PIXI.Text({ text: "SOWING PATH  →", style }); lower.anchor.set(0.5); lower.x = mx + Math.min(105, w * .15); lower.y = my;
        labelLayer.addChild(upper, lower);

        const pitRadius = Math.max(18, Math.min(bw / 19, bh * 0.17));
        const centers: { x: number; y: number }[] = Array(14);
        for (let i = 0; i < 14; i++) {
          const isTop = i >= 7, col = isTop ? 13 - i : i;
          const cx = pad + 42 + ((bw - 84) / 6) * col;
          const cy = isTop ? pad + bh * 0.285 : pad + bh * 0.715;
          centers[i] = { x: cx, y: cy };
          const isClosed = Boolean(curClosed[i]), isPlay = Boolean(curPlay[i]) && !isClosed;
          const isActive = curActive === i, isFx = curPasu === i || curCap === i;
          const pitG = new PIXI.Graphics();
          // Recessed carving: outer bevel, occlusion shadow, dark bowl, warm reflected rim.
          pitG.ellipse(cx, cy + 3, pitRadius + 2, pitRadius * .82 + 2).fill({ color: 0x26130f, alpha: 0.78 });
          pitG.ellipse(cx, cy, pitRadius + 1.5, pitRadius * .8 + 1.5).fill(0x3b1e16).stroke({ width: isFx || isActive || isPlay ? 2.6 : 1.3, color: isFx ? 0xf2c36d : isActive ? 0xffe7b7 : isPlay ? 0xdcb36e : 0x371b13 });
          pitG.ellipse(cx, cy - 1, pitRadius - 2, pitRadius * .8 - 2).fill({ color: isClosed ? 0x75452d : 0x24130f, alpha: 1 });
          pitG.ellipse(cx - pitRadius * .16, cy - pitRadius * .2, pitRadius * .52, pitRadius * .19).fill({ color: 0xe1ae76, alpha: 0.12 });
          pitG.ellipse(cx, cy, pitRadius - 4, pitRadius * .8 - 4).stroke({ width: 0.7, color: 0x946044, alpha: 0.4 });
          if (isClosed) {
            pitG.ellipse(cx, cy, pitRadius - 3, pitRadius * .78 - 3).fill(0x72432e).stroke({ width: 1.2, color: 0xc28b58 });
            pitG.ellipse(cx, cy, pitRadius * .55, pitRadius * .39).stroke({ width: 0.7, color: 0x412419 });
          }
          if (isPlay) {
            pitG.eventMode = "static"; pitG.cursor = "pointer";
            pitG.on("pointertap", () => select(i));
            pitG.on("pointerover", () => { pitG.alpha = 0.88; });
            pitG.on("pointerout", () => { pitG.alpha = 1; });
            pitG.circle(cx, cy + pitRadius * .65, 2.2).fill(0xf4d28d);
          }
          boardLayer.addChild(pitG);

          if (!isClosed) {
            const count = Math.min(curPits[i] ?? 0, 14), texture = seedTextures[curSeed];
            for (let s = 0; s < count; s++) {
              const angle = s * 2.399 + i * .7;
              const r = s === 0 ? 0 : Math.min(pitRadius * .48, 3 + Math.sqrt(s) * (pitRadius * .13));
              const sprite = new PIXI.Sprite(texture);
              sprite.anchor.set(.5);
              const size = pitRadius * .69;
              sprite.width = size * (curSeed === "cowrie" ? 1 : .96);
              sprite.height = size * .72;
              sprite.x = cx + Math.cos(angle) * r;
              sprite.y = cy + Math.sin(angle) * r * .73 - 1;
              sprite.rotation = (Math.sin(s * 4.17 + i * 2.3) * .72) + (s % 2 ? .12 : -.08);
              sprite.zIndex = s;
              seedLayer.addChild(sprite);
            }
          }
          const badgeY = isTop ? cy - pitRadius - 12 : cy + pitRadius + 12;
          const badge = new PIXI.Graphics();
          badge.roundRect(cx - 12, badgeY - 8, 24, 16, 8).fill({ color: 0x2b1711, alpha: .88 }).stroke({ width: .7, color: 0xc69b61, alpha: .64 });
          boardLayer.addChild(badge);
          const countText = new PIXI.Text({ text: isClosed ? "•" : String(curPits[i] ?? 0), style: { fontFamily: "sans-serif", fontSize: 10, fontWeight: "600", fill: isClosed ? 0xb08967 : 0xf1d6ae } });
          countText.anchor.set(.5); countText.x = cx; countText.y = badgeY; labelLayer.addChild(countText);
        }
        centersRef.current = centers;
      };
      drawRef.current = draw;
      draw();
      resizeObserver = new ResizeObserver(() => { if (!destroyed) drawRef.current?.(); });
      resizeObserver.observe(container);
    };
    void init();
    return () => {
      destroyed = true;
      destroyedRef.current = true;
      resizeObserver?.disconnect();
      const g = gsapRef.current;
      const h = handRef.current;
      if (g) {
        if (h) {
          g.killTweensOf(h);
          if (h.scale) g.killTweensOf(h.scale);
        }
        if (appRef.current?.stage) {
          appRef.current.stage.children.forEach((child) => g.killTweensOf(child));
        }
      }
      if (appRef.current) { appRef.current.destroy(true, { children: true }); appRef.current = null; }
      if (seedTextures) Object.values(seedTextures).forEach((texture) => texture.destroy(true));
      drawRef.current = null; handRef.current = null;
    };
  }, []);

  useEffect(() => { drawRef.current?.(); }, [pits, closed, playable, activePit, pasuPit, capturePit, seedType]);

  useEffect(() => {
    const hand = handRef.current;
    if (!hand || hand.destroyed) return;
    if (activePit === null || reducedMotion) { hand.visible = false; return; }
    const pos = centersRef.current[activePit];
    if (!pos) return;
    hand.visible = true;
    void import("gsap").then(({ default: gsap }) => {
      gsapRef.current = gsap;
      if (destroyedRef.current || hand.destroyed || handRef.current !== hand) return;
      gsap.to(hand, { x: pos.x, y: pos.y - 22, duration: .16, ease: "power2.out", overwrite: true });
      if (hand.scale) gsap.to(hand.scale, { x: 1.08, y: .9, duration: .08, yoyo: true, repeat: 1, overwrite: true });
    });
  }, [activePit, handCount, reducedMotion]);

  useEffect(() => {
    const pit = pasuPit ?? capturePit;
    if (pit === null || pit === undefined || reducedMotion) return;
    const app = appRef.current, pos = centersRef.current[pit];
    if (!app || !pos) return;
    void Promise.all([import("gsap"), import("pixi.js")]).then(([{ default: gsap }, { Graphics }]) => {
      gsapRef.current = gsap;
      if (destroyedRef.current || appRef.current !== app || !app.stage) return;
      const burst = new Graphics();
      for (let n = 0; n < 10; n++) {
        const a = n * Math.PI * 2 / 10, r = 2 + (n % 3) * 2;
        burst.circle(pos.x + Math.cos(a) * r, pos.y + Math.sin(a) * r, n % 2 ? 1.8 : 2.4).fill(pasuPit !== null ? 0xf4cd70 : 0xdca878);
      }
      app.stage.addChild(burst);
      const toX = pos.x + 1, toY = pos.y - 17;
      gsap.to(burst, {
        x: toX - pos.x,
        y: toY - pos.y,
        alpha: 0,
        duration: .45,
        ease: "power2.out",
        onComplete: () => { if (!burst.destroyed) burst.destroy(); },
      });
    });
  }, [pasuPit, capturePit, reducedMotion]);

  return <div className="pixi-stage" ref={hostRef} aria-hidden="true" />;
}

