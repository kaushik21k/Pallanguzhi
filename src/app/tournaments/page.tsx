"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { KolamCorner } from "@/components/kolam-ornament";
import { TOURNAMENTS } from "@/lib/community";
import { usePlayer } from "@/lib/store/player-context";

const JOINED_KEY = "pallanguzhi-tournaments-v1";

export default function TournamentsPage() {
  const { lang } = usePlayer();
  const [joined, setJoined] = useState<string[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(JOINED_KEY);
      if (raw) setJoined(JSON.parse(raw) as string[]);
    } catch {}
  }, []);

  const toggleJoin = (id: string) => {
    const next = joined.includes(id) ? joined.filter((x) => x !== id) : [...joined, id];
    setJoined(next);
    try {
      localStorage.setItem(JOINED_KEY, JSON.stringify(next));
    } catch {}
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <section className="teak-panel p-6 sm:p-8">
        <KolamCorner position="tl" />
        <KolamCorner position="tr" />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="eyebrow-tag">FREE COMMUNITY EVENTS</div>
            <h1 className="font-heritage text-3xl text-[#fff5e2] m-0 mt-1">
              Heritage Tournaments
            </h1>
            <p className="text-xs sm:text-sm text-[#dec5a2] m-0 mt-1">
              Open-entry traditional brackets. Zero entry fees, zero pay-to-win advantages.
            </p>
          </div>
          <Link href="/play" className="btn-gold">
            Practice Match →
          </Link>
        </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {TOURNAMENTS.map((item) => {
          const isJoined = joined.includes(item.id);
          return (
            <div key={item.id} className="heritage-card p-6 flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <span className="heritage-badge">{item.status}</span>
                <h2 className="font-heritage text-2xl font-semibold m-0">
                  {lang === "ta" ? item.titleTa : item.titleEn}
                </h2>
                <p className="text-sm text-[var(--text-muted)] m-0">
                  {lang === "ta" ? item.formatTa : item.formatEn}
                </p>
                <p className="text-xs font-semibold text-[var(--accent)] m-0">
                  Reward: {lang === "ta" ? item.prizeTa : item.prizeEn}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => toggleJoin(item.id)}
                  className={isJoined ? "btn-ivory flex-1" : "btn-gold flex-1"}
                >
                  {isJoined ? "✓ Registered (Free)" : "Register Free"}
                </button>
                <Link href="/play" className="btn-teak">
                  Play
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
