"use client";

import Link from "next/link";
import { useMemo } from "react";
import { HeritageAvatar, KolamCorner } from "@/components/kolam-ornament";
import { ACHIEVEMENTS } from "@/lib/community";
import { computeLevel, usePlayer } from "@/lib/store/player-context";

export default function DashboardPage() {
  const { t, displayName, character, stats, profile } = usePlayer();
  const levelInfo = useMemo(() => computeLevel(stats.xp), [stats.xp]);
  const winRate =
    stats.matchesPlayed > 0 ? Math.round((stats.wins / stats.matchesPlayed) * 100) : 0;
  const pct = Math.min(100, Math.round((levelInfo.current / levelInfo.needed) * 100));

  return (
    <div className="space-y-7">
      {/* Player Banner */}
      <section className="teak-panel p-6 sm:p-8">
        <KolamCorner position="tl" />
        <KolamCorner position="tr" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <HeritageAvatar role={character} size={74} active />
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="heritage-badge">
                  Lv. {levelInfo.level} · {levelInfo.title}
                </span>
                <span className="text-xs text-[#cbb08c]">
                  {profile ? `${profile.age} yrs · ${profile.gender === "male" ? "Male" : "Female"}` : "Quick Guest"}
                </span>
              </div>
              <h1 className="font-heritage text-2xl sm:text-3xl font-semibold text-[#fff5e2] m-0">
                Vanakkam, {displayName}
              </h1>
              <div className="w-56 sm:w-72">
                <div className="flex justify-between text-[11px] text-[#dec49c] mb-1">
                  <span>{stats.xp} XP</span>
                  <span>
                    {levelInfo.current}/{levelInfo.needed} to Lv. {levelInfo.level + 1}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-black/40 overflow-hidden border border-[#9b6b3b]/40">
                  <div
                    className="h-full bg-gradient-to-r from-[#d6a24b] to-[#f5dfb0]"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link href="/play" className="btn-gold">
              {t.playNow} →
            </Link>
            <Link href="/play?mode=quick" className="btn-teak">
              {t.quickMatch}
            </Link>
            <Link
              href="/profile"
              className="btn-ivory !bg-transparent !text-[#f5dfb0] !border-[#9b6b3b]"
            >
              {t.nav.profile}
            </Link>
          </div>
        </div>
      </section>

      {/* Stats Grid */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Matches Played", value: stats.matchesPlayed, sub: `${stats.draws} draws` },
          { label: "Wins / Losses", value: `${stats.wins} / ${stats.losses}`, sub: `${winRate}% win rate` },
          { label: "Seeds Captured", value: stats.totalSeedsCaptured, sub: "Lifetime total" },
          { label: "Best Win Streak", value: stats.bestStreak, sub: `Current: ${stats.streak}` },
        ].map((item) => (
          <div key={item.label} className="heritage-card p-5 space-y-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {item.label}
            </span>
            <div className="font-heritage text-2xl sm:text-3xl font-bold text-[var(--accent)]">
              {item.value}
            </div>
            <span className="text-xs text-[var(--text-muted)]">{item.sub}</span>
          </div>
        ))}
      </section>

      {/* Daily Challenges & Shortcuts */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 heritage-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-heritage text-xl font-semibold m-0">Daily Challenges</h2>
            <span className="heritage-badge">Free XP</span>
          </div>

          {[
            {
              title: "Warm up the Board",
              desc: "Play 2 Pallanguzhi matches today",
              progress: Math.min(2, stats.dailyMatchesToday),
              goal: 2,
            },
            {
              title: "Courtyard Triumph",
              desc: "Win 1 match today in any mode",
              progress: Math.min(1, stats.dailyWinsToday),
              goal: 1,
            },
          ].map((ch) => (
            <div
              key={ch.title}
              className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2"
            >
              <div className="flex justify-between items-center text-sm font-semibold">
                <span>{ch.title}</span>
                <span className="text-xs text-[var(--accent)]">
                  {ch.progress}/{ch.goal}
                </span>
              </div>
              <p className="text-xs text-[var(--text-muted)] m-0">{ch.desc}</p>
              <div className="h-1.5 rounded-full bg-[var(--border-subtle)]/40 overflow-hidden">
                <div
                  className="h-full bg-[var(--gold-500)]"
                  style={{ width: `${(ch.progress / ch.goal) * 100}%` }}
                />
              </div>
            </div>
          ))}

          <div className="grid grid-cols-2 gap-2.5 pt-2">
            <Link href="/friends" className="btn-ivory !justify-start">
              🤝 {t.nav.friends}
            </Link>
            <Link href="/leaderboard" className="btn-ivory !justify-start">
              🏆 {t.nav.leaderboard}
            </Link>
            <Link href="/achievements" className="btn-ivory !justify-start">
              ✦ {t.nav.achievements} ({stats.unlockedAchievements.length}/{ACHIEVEMENTS.length})
            </Link>
            <Link href="/tournaments" className="btn-ivory !justify-start">
              🪔 {t.nav.tournaments}
            </Link>
          </div>
        </div>

        {/* Recent Matches */}
        <div className="lg:col-span-7 heritage-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-heritage text-xl font-semibold m-0">Recent Matches</h2>
            <Link href="/history" className="text-xs font-semibold text-[var(--accent)] no-underline">
              Full history →
            </Link>
          </div>

          {stats.history.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-8 text-center space-y-3">
              <p className="text-sm text-[var(--text-muted)] m-0">
                No completed matches recorded yet on this device.
              </p>
              <Link href="/play" className="btn-gold">
                Play Your First Match →
              </Link>
            </div>
          ) : (
            <div className="space-y-2.5">
              {stats.history.slice(0, 5).map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <HeritageAvatar role={m.opponentCharacter} size={36} />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate m-0">vs {m.opponent}</p>
                      <p className="text-xs text-[var(--text-muted)] m-0 capitalize">
                        {m.mode} · {m.rounds} round{m.rounds > 1 ? "s" : ""} · {m.moves} moves
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`text-xs font-bold uppercase px-2 py-0.5 rounded-full ${
                        m.result === "win"
                          ? "bg-[#557a54]/20 text-[#466f45]"
                          : m.result === "loss"
                          ? "bg-[#9c3823]/15 text-[#9c3823]"
                          : "bg-[#d6a24b]/20 text-[#9b6b3b]"
                      }`}
                    >
                      {m.result}
                    </span>
                    <div className="text-xs font-semibold mt-1">
                      {m.playerScore} – {m.opponentScore}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
