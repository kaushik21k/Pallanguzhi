"use client";

import Link from "next/link";
import { HeritageAvatar, KolamCorner } from "@/components/kolam-ornament";
import { usePlayer } from "@/lib/store/player-context";

export default function HistoryPage() {
  const { stats } = usePlayer();

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <section className="teak-panel p-6 sm:p-8">
        <KolamCorner position="tl" />
        <KolamCorner position="tr" />
        <div className="relative z-10 flex items-center justify-between flex-wrap gap-3">
          <div>
            <div className="eyebrow-tag">COURTYARD CHRONICLE</div>
            <h1 className="font-heritage text-3xl text-[#fff5e2] m-0 mt-1">Match History</h1>
          </div>
          <Link href="/play" className="btn-gold">
            New Match →
          </Link>
        </div>
      </section>

      <div className="heritage-card p-6 space-y-3">
        {stats.history.length === 0 ? (
          <div className="text-center py-10 space-y-3">
            <p className="text-sm text-[var(--text-muted)] m-0">
              No completed matches yet. Finish a match in any mode to see your scores and XP log here.
            </p>
            <Link href="/play" className="btn-teak">
              Start Playing
            </Link>
          </div>
        ) : (
          stats.history.map((m) => (
            <div
              key={m.id}
              className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            >
              <div className="flex items-center gap-3">
                <HeritageAvatar role={m.opponentCharacter} size={42} />
                <div>
                  <strong className="text-sm block">vs {m.opponent}</strong>
                  <span className="text-xs text-[var(--text-muted)] capitalize">
                    {m.mode} · {m.rounds} round{m.rounds > 1 ? "s" : ""} · {m.moves} moves ·{" "}
                    {new Date(m.date).toLocaleDateString()}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-right">
                  <strong className="text-base block">
                    {m.playerScore} – {m.opponentScore}
                  </strong>
                  <span className="text-[11px] text-[var(--accent)] font-semibold">
                    +{m.xpEarned} XP
                  </span>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${
                    m.result === "win"
                      ? "bg-[#557a54]/20 text-[#466f45]"
                      : m.result === "loss"
                      ? "bg-[#9c3823]/15 text-[#9c3823]"
                      : "bg-[#d6a24b]/20 text-[#9b6b3b]"
                  }`}
                >
                  {m.result}
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
