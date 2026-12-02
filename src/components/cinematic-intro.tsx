"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { AmmachiPortrait } from "@/components/ammachi-portrait";

export function CinematicIntro({ onDone, dialogueEnabled = true }: { onDone: () => void; dialogueEnabled?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const [finished, setFinished] = useState(false);
  const [started, setStarted] = useState(false);
  const dismissed = useRef(false);
  const dismiss = useCallback(() => {
    if (dismissed.current) return;
    dismissed.current = true;
    setFinished(true);
    onDone();
  }, [onDone]);

  useEffect(() => {
    if (!root.current) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      dismiss();
      return;
    }
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ onComplete: dismiss });
      tl.fromTo(".intro-frame", { opacity: 0.92, scale: 0.985 }, { opacity: 1, scale: 1, duration: 0.45, ease: "power2.out" })
        .fromTo(".intro-title", { y: 12, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, ease: "power2.out" }, 0.1)
        .fromTo(".intro-board", { y: 18, rotate: -4, scale: 0.94, opacity: 0 }, { y: 0, rotate: -3, scale: 1, opacity: 1, duration: 0.55, ease: "back.out(1.2)" }, 0.2)
        .fromTo(".intro-pit", { scale: 0.5, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.25, stagger: 0.025, ease: "back.out(1.6)" }, 0.45)
        .fromTo(".intro-seed", { y: -24, scale: 0.4, opacity: 0 }, { y: 0, scale: 1, opacity: 1, duration: 0.35, stagger: 0.025, ease: "bounce.out" }, 0.75)
        .fromTo(".intro-portrait", { x: 24, scale: 0.8, opacity: 0 }, { x: 0, scale: 1, opacity: 1, duration: 0.45, ease: "back.out(1.5)" }, 0.9)
        .fromTo(".intro-bubble", { scale: 0.85, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.35, ease: "back.out(1.5)" }, 1.15)
        .to(".intro-frame", { opacity: 0, scale: 1.02, duration: 0.45, ease: "power2.inOut" }, 4.55);
    }, root);
    setStarted(true);
    return () => ctx.revert();
  }, [dismiss]);

  if (finished) return null;
  return (
    <div ref={root} className="cinematic-intro" data-intro-ready={started} role="dialog" aria-modal="true" aria-label="Pallanguzhi welcome">
      <div className="intro-frame">
        <div className="intro-ornament" aria-hidden="true">✦　❋　✦</div>
        <div className="intro-title-wrap">
          <p className="intro-kicker">A TRADITIONAL TAMIL BOARD GAME</p>
          <h1 className="intro-title">பல்லாங்குழி</h1>
          <p className="intro-subtitle">A GAME OF SEEDS</p>
        </div>
        <div className="intro-board" aria-label="A Pallanguzhi board with seeds settling into its pits">
          {Array.from({ length: 14 }, (_, i) => (
            <div className="intro-pit" key={i}>
              <i className={`intro-seed seed-${i % 3}`} />
              <i className={`intro-seed seed-${(i + 1) % 3}`} />
            </div>
          ))}
        </div>
        <div className="intro-greeting">
          <AmmachiPortrait className="paati-portrait intro-portrait" size={68} />
          {dialogueEnabled && <div className="intro-bubble">Vanakkam! Welcome to Pallanguzhi!</div>}
        </div>
        <div className="intro-ornament intro-ornament-bottom" aria-hidden="true">❋　·　❋　·　❋</div>
      </div>
      <button type="button" className="intro-skip" onClick={dismiss}>
        Skip intro <span>↗</span>
      </button>
    </div>
  );
}
