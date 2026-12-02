"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { HeritageAvatar, KolamCorner } from "@/components/kolam-ornament";
import { HERITAGE_LEADERBOARD } from "@/lib/community";
import { usePlayer } from "@/lib/store/player-context";

export default function LeaderboardPage() {
  const { displayName, character, stats } = usePlayer();
  const [sortBy, setSortBy] = useState<"xp" | "wins" | "seeds">("xp");

  const rows = useMemo(() => {
    const all = [
      ...HERITAGE_LEADERBOARD,
      {
        id: "local-you",
        name: `${displayName} (You)`,
        character,
        xp: stats.xp,
        wins: stats.wins,
        matches: stats.matchesPlayed,
        seedsCaptured: stats.totalSeedsCaptured,
      },
    ];
    return all.sort((a, b) =>
      sortBy === "xp"
        ? b.xp - a.xp
        : sortBy === "wins"
        ? b.wins - a.wins
        : b.seedsCaptured - a.seedsCaptured
    );
  }, [character, displayName, sortBy, stats]);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <section className="teak-panel p-6 sm:p-8">
        <KolamCorner position="tl" />
        <KolamCorner position="tr" />
        <div className="relative z-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="eyebrow-tag">GLOBAL SABAI STANDINGS</div>
            <h1 className="font-heritage text-3xl sm:text-4xl text-[#fff5e2] m-0 mt-1">
              Heritage Leaderboard
            </h1>
            <p className="text-xs sm:text-sm text-[#dec5a2] m-0 mt-1">
              Rankings earned purely through matches, captures, and wins—never paid boosts.
            </p>
          </div>
          <div className="flex gap-2">
            {(
              [
                ["xp", "XP"],
                ["wins", "Wins"],
                ["seeds", "Seeds"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setSortBy(k)}
                className={`pill ${sortBy === k ? "on" : "!bg-black/30"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="heritage-card p-4 sm:p-6 space-y-3">
        {rows.map((entry, idx) => (
          <div
            key={entry.id}
            className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border ${
              entry.id === "local-you"
                ? "border-[var(--gold-500)] bg-[var(--gold-500)]/15"
                : "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            }`}
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="w-7 text-center font-heritage text-lg font-bold text-[var(--accent)]">
                #{idx + 1}
              </span>
              <HeritageAvatar role={entry.character} size={42} active={idx < 3} />
              <div className="min-w-0">
                <strong className="text-sm block truncate">{entry.name}</strong>
                <span className="text-xs text-[var(--text-muted)]">
                  {entry.wins}W / {entry.matches}M
                </span>
              </div>
            </div>

            <div className="flex items-center gap-5 shrink-0 text-right">
              <div className="hidden sm:block">
                <span className="block text-[10px] uppercase text-[var(--text-muted)]">Seeds</span>
                <strong className="text-sm">{entry.seedsCaptured}</strong>
              </div>
              <div>
                <span className="block text-[10px] uppercase text-[var(--text-muted)]">XP</span>
                <strong className="text-sm text-[var(--accent)]">{entry.xp}</strong>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="text-center">
        <Link href="/play" className="btn-gold">
          Play a Match to Climb Ranks →
        </Link>
      </div>
    </div>
  );
}
