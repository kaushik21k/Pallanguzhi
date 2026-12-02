import type { CharacterRole } from "@/components/character-table";

export function KolamDivider({ className = "" }: { className?: string }) {
  return (
    <div className={`kolam-divider ${className}`} aria-hidden="true">
      <span className="kolam-line" />
      <svg viewBox="0 0 64 24" width="64" height="24" className="kolam-motif">
        <path
          d="M8 12 Q16 4 24 12 T40 12 T56 12"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
        />
        <path
          d="M8 12 Q16 20 24 12 T40 12 T56 12"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          opacity="0.7"
        />
        <circle cx="32" cy="12" r="2.6" fill="currentColor" />
        <circle cx="16" cy="12" r="1.4" fill="currentColor" />
        <circle cx="48" cy="12" r="1.4" fill="currentColor" />
      </svg>
      <span className="kolam-line" />
    </div>
  );
}

export function KolamCorner({ position }: { position: "tl" | "tr" | "bl" | "br" }) {
  const rot =
    position === "tl" ? "0" : position === "tr" ? "90" : position === "br" ? "180" : "270";
  return (
    <svg
      viewBox="0 0 36 36"
      width="28"
      height="28"
      aria-hidden="true"
      className={`kolam-corner kolam-${position}`}
      style={{ transform: `rotate(${rot}deg)` }}
    >
      <path d="M2 24 L2 2 L24 2" fill="none" stroke="currentColor" strokeWidth="1.5" opacity="0.65" />
      <path d="M6 16 Q6 6 16 6" fill="none" stroke="currentColor" strokeWidth="1.2" opacity="0.8" />
      <circle cx="6" cy="6" r="2" fill="currentColor" opacity="0.85" />
      <circle cx="13" cy="6" r="1.1" fill="currentColor" opacity="0.6" />
      <circle cx="6" cy="13" r="1.1" fill="currentColor" opacity="0.6" />
    </svg>
  );
}

export function HeritageAvatar({
  role,
  size = 44,
  active = false,
}: {
  role: CharacterRole;
  size?: number;
  active?: boolean;
}) {
  if (role === "ammachi") {
    return (
      <svg
        viewBox="0 0 72 72"
        width={size}
        height={size}
        aria-hidden="true"
        className={`heritage-avatar ${active ? "is-active" : ""}`}
      >
        <circle cx="36" cy="36" r="34" fill="#f3dfc0" stroke={active ? "#e7c278" : "#9b6b3b"} strokeWidth="2.5" />
        <path d="M14 62 Q17 45 30 44h12q13 1 16 18" fill="#8d3f28" />
        <path d="M21 31q-4-19 15-22 17-2 19 15l-4 10H22z" fill="#e5dfd5" />
        <circle cx="52" cy="17" r="6" fill="#d3cbc0" />
        <path d="M23 28q1-15 13-15 13 0 14 15l-3 13q-3 9-12 9T23 39z" fill="#b4734d" />
        <path d="M23 27q2-12 13-12 11 0 14 11-7-4-15-2-7 1-12 3" fill="#eae4da" />
        <circle cx="31" cy="35" r="4.5" fill="none" stroke="#5b3d26" strokeWidth="1.3" />
        <circle cx="43" cy="35" r="4.5" fill="none" stroke="#5b3d26" strokeWidth="1.3" />
        <line x1="35.5" y1="35" x2="38.5" y2="35" stroke="#5b3d26" strokeWidth="1.3" />
        <circle cx="31" cy="35" r="1.4" fill="#2c1b12" />
        <circle cx="43" cy="35" r="1.4" fill="#2c1b12" />
        <circle cx="37" cy="24" r="1.5" fill="#9c3823" />
        <path d="M32 43q5 3.5 10 0" fill="none" stroke="#613322" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }

  if (role === "male") {
    return (
      <svg
        viewBox="0 0 72 72"
        width={size}
        height={size}
        aria-hidden="true"
        className={`heritage-avatar ${active ? "is-active" : ""}`}
      >
        <circle cx="36" cy="36" r="34" fill="#ecd5b2" stroke={active ? "#e7c278" : "#9b6b3b"} strokeWidth="2.5" />
        <path d="M13 62 Q17 45 30 44h12q13 1 17 18" fill="#f5ebd9" />
        <path d="M22 44 L29 62 M43 44 L37 62" stroke="#c79548" strokeWidth="3" />
        <path d="M23 29q0-16 13-16 13 0 13 16l-2 12q-3 9-11 9t-11-9z" fill="#9d6342" />
        <path d="M22 25q1-14 14-14 13 0 14 14-6-6-14-6t-14 6z" fill="#211612" />
        <line x1="32" y1="22" x2="40" y2="22" stroke="#f5ebd9" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="31" cy="33" r="1.6" fill="#211612" />
        <circle cx="41" cy="33" r="1.6" fill="#211612" />
        <path d="M29 40q7-2 14 0" fill="#211612" opacity="0.85" />
        <path d="M32 43q4 2.5 8 0" fill="none" stroke="#5b3120" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 72 72"
      width={size}
      height={size}
      aria-hidden="true"
      className={`heritage-avatar ${active ? "is-active" : ""}`}
    >
      <circle cx="36" cy="36" r="34" fill="#f3dfc0" stroke={active ? "#e7c278" : "#9b6b3b"} strokeWidth="2.5" />
      <path d="M14 62 Q17 45 30 44h12q13 1 16 18" fill="#174c47" />
      <path d="M23 45 L39 62" stroke="#d8a956" strokeWidth="3.5" />
      <path d="M20 27q2-17 16-17 14 0 16 17l-2 14H22z" fill="#1b1412" />
      <circle cx="36" cy="11" r="4" fill="#f8eedc" />
      <path d="M24 28q0-14 12-14 12 0 12 14l-2 12q-3 9-10 9t-10-9z" fill="#b47551" />
      <path d="M24 25q6-6 12-3 6-3 12 3-5-11-12-11t-12 11z" fill="#1b1412" />
      <circle cx="36" cy="24" r="1.7" fill="#9c3823" />
      <circle cx="31" cy="34" r="1.5" fill="#211612" />
      <circle cx="41" cy="34" r="1.5" fill="#211612" />
      <circle cx="24" cy="39" r="2" fill="#d8a956" />
      <circle cx="48" cy="39" r="2" fill="#d8a956" />
      <path d="M32 42q4 3 8 0" fill="none" stroke="#613322" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}
