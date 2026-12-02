"use client";

import Link from "next/link";
import { KolamCorner } from "@/components/kolam-ornament";
import { ACHIEVEMENTS } from "@/lib/community";
import { usePlayer } from "@/lib/store/player-context";

export default function AchievementsPage() {
  const { stats, lang } = usePlayer();
  const unlockedSet = new Set(stats.unlockedAchievements);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <section className="teak-panel p-6 sm:p-8">
        <KolamCorner position="tl" />
        <KolamCorner position="tr" />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="eyebrow-tag">MILESTONES &amp; HONORS</div>
            <h1 className="font-heritage text-3xl text-[#fff5e2] m-0 mt-1">
              Achievements ({stats.unlockedAchievements.length}/{ACHIEVEMENTS.length})
            </h1>
          </div>
          <Link href="/play" className="btn-gold">
            Earn Badges →
          </Link>
        </div>
      </section>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {ACHIEVEMENTS.map((ach) => {
          const unlocked = unlockedSet.has(ach.id);
          return (
            <div
              key={ach.id}
              className={`heritage-card p-5 flex items-start gap-4 ${
                unlocked ? "border-[var(--gold-500)]" : "opacity-75"
              }`}
            >
              <div
                className={`w-12 h-12 rounded-xl grid place-items-center text-2xl shrink-0 border ${
                  unlocked
                    ? "bg-[#d6a24b]/20 border-[#d6a24b]"
                    : "bg-[var(--bg-surface)] border-[var(--border-subtle)] grayscale"
                }`}
              >
                {ach.icon}
              </div>
              <div className="space-y-1 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <strong className="font-heritage text-lg">
                    {lang === "ta" ? ach.titleTa : ach.titleEn}
                  </strong>
                  <span className="heritage-badge">+{ach.xp} XP</span>
                </div>
                <p className="text-xs text-[var(--text-muted)] m-0">
                  {lang === "ta" ? ach.descTa : ach.descEn}
                </p>
                <span className="inline-block text-[11px] font-bold uppercase tracking-wider pt-1 text-[var(--accent)]">
                  {unlocked ? "✓ Unlocked" : "Locked"}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
