import type { CSSProperties } from "react";

export function AmmachiPortrait({ className = "paati-portrait", size = 56, mood }: { className?: string; size?: number; mood?: string }) {
  return (
    <svg className={className} data-mood={mood} viewBox="0 0 72 72" width={size} height={size} aria-hidden="true" style={{ flex: "none" } as CSSProperties}>
      <circle cx="36" cy="36" r="34" fill="#f2dfc2" stroke="#a7784f" strokeWidth="1.5" />
      <path d="M13 62 Q15 46 29 44h15q14 2 16 18" fill="#8b4930" stroke="#5c3024" strokeWidth="2" />
      <path d="M23 49q13 8 26 0l-4 13H27z" fill="#d69b5e" />
      <path d="M20 31q-5-19 13-23 18-2 21 15l-4 11H22z" fill="#eee1c9" stroke="#574336" strokeWidth="2" />
      <circle cx="52" cy="16" r="6" fill="#d5c5aa" stroke="#574336" strokeWidth="1.5" />
      <path d="M22 28q1-16 14-16 14 0 15 16l-3 13q-3 10-13 10T22 40z" fill="#b8744c" stroke="#673b2a" strokeWidth="1.5" />
      <path d="M22 27q1-13 14-13 12 0 15 12-8-5-16-3-7 2-13 4" fill="#f0e6d5" stroke="#5a4838" strokeWidth="1.3" />
      <path d="M24 23q11-13 25-3" fill="none" stroke="#fff9eb" strokeWidth="3" strokeLinecap="round" />
      <path d="M27 34q4-3 8 0m6 0q4-3 8 0" fill="none" stroke="#593a2b" strokeWidth="1.8" strokeLinecap="round" />
      <g className="paati-eyes"><circle cx="31" cy="36" r="1.5" fill="#3e2b21" /><circle cx="44" cy="36" r="1.5" fill="#3e2b21" /></g>
      <path d="M32 44q5 4 10 0" fill="none" stroke="#693d2c" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="24" cy="41" r="2.2" fill="#df8f70" opacity=".7" /><circle cx="50" cy="41" r="2.2" fill="#df8f70" opacity=".7" />
      <circle cx="35" cy="22" r="1.2" fill="#b64b36" /><circle cx="39" cy="22" r="1.2" fill="#b64b36" />
    </svg>
  );
}
