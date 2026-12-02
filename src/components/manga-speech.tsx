"use client";
import { useEffect, useMemo, useRef } from "react";
import { gsap } from "gsap";
import { AmmachiPortrait } from "@/components/ammachi-portrait";

export type SpeechMood = "normal" | "thinking" | "excited" | "surprise" | "victory";
export type SpeechLine = { text: string; mood: SpeechMood; sequence: number };

export function MangaSpeech({ line, enabled = true, className = "" }: { line: SpeechLine | null; enabled?: boolean; className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const text = useMemo(() => line?.text ?? "", [line?.text]);
  useEffect(() => {
    if (!line || !enabled || !root.current) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ctx = gsap.context(() => {
      const bubble = root.current?.querySelector(".manga-bubble");
      const portrait = root.current?.querySelector(".paati-portrait");
      if (!bubble || !portrait) return;
      if (reduce) {
        gsap.set([bubble, portrait], { clearProps: "all" });
        return;
      }
      const tl = gsap.timeline();
      tl.fromTo(portrait, { scale: 0.86, y: 5 }, { scale: 1, y: 0, duration: 0.34, ease: "back.out(2)" })
        .fromTo(bubble, { scale: 0.78, y: 7, opacity: 0, transformOrigin: "12% 100%" }, { scale: 1, y: 0, opacity: 1, duration: 0.42, ease: "back.out(1.65)" }, "-=0.12")
        .fromTo(root.current?.querySelectorAll(".speech-letter") ?? [], { opacity: 0.12 }, { opacity: 1, duration: 0.12, stagger: 0.012, ease: "none" }, "-=0.18");
    }, root);
    return () => ctx.revert();
  }, [line, enabled]);
  if (!line || !enabled) return null;
  return (
    <div ref={root} className={`manga-speech ${className} mood-${line.mood}`} aria-live="polite" aria-atomic="true">
      <AmmachiPortrait mood={line.mood} />
      <div className="manga-bubble"><span className="speech-copy" aria-label={text}>{Array.from(text).map((char, index) => <span className="speech-letter" aria-hidden="true" key={`${line.sequence}-${index}`}>{char === " " ? "\u00a0" : char}</span>)}</span></div>
    </div>
  );
}
