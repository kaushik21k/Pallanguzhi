"use client";

import Link from "next/link";
import { KolamCorner, KolamDivider } from "@/components/kolam-ornament";
import { usePlayer } from "@/lib/store/player-context";

export default function HowToPlayPage() {
  const { lang } = usePlayer();

  return (
    <div className="max-w-4xl mx-auto space-y-7">
      <section className="teak-panel p-6 sm:p-10">
        <KolamCorner position="tl" />
        <KolamCorner position="tr" />
        <div className="relative z-10 space-y-3">
          <div className="eyebrow-tag">TRADITIONAL TAMIL FIVE-SEED RULES</div>
          <h1 className="font-heritage text-3xl sm:text-5xl text-[#fff5e2] m-0">
            {lang === "ta" ? "பல்லாங்குழி விளையாட்டு விதிகள்" : "The Rules of Pallanguzhi"}
          </h1>
          <p className="text-sm text-[#dec5a2] max-w-2xl m-0">
            Pallanguzhi is an ancient South Indian mancala tradition played on a 14-pit teakwood board with 70 seeds. This platform enforces the authentic five-seed Tamil rule set server-side.
          </p>
          <div className="pt-2 flex flex-wrap gap-3">
            <Link href="/play?mode=tutorial" className="btn-gold">
              Try Interactive Coached Tutorial →
            </Link>
            <Link href="/play" className="btn-teak">
              Play Now
            </Link>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {[
          {
            num: "01",
            title: "Setup · 14 Pits, 70 Seeds",
            body: "Two players sit facing each other with 7 pits on each side. Every pit begins with 5 seeds (Manjadi, Sozhi cowrie shells, or Puli Kottai tamarind seeds).",
          },
          {
            num: "02",
            title: "Anticlockwise Sowing & Relay",
            body: "On your turn, scoop all seeds from any non-empty open pit on your row and drop them one per pit anticlockwise. When your hand empties, pick up the seeds from the very next pit if it has any and keep sowing.",
          },
          {
            num: "03",
            title: "Pasu · Four Seeds",
            body: "Whenever any pit reaches exactly 4 seeds during sowing, it is a Pasu. Mid-sowing Pasu is collected immediately by that pit's owner; if your final seed creates 4, you collect the Pasu and your turn ends.",
          },
          {
            num: "04",
            title: "Empty-Pit & Opposite Capture",
            body: "If your hand runs out and the next open pit is empty, your turn ends and you capture all seeds from the pit immediately beyond it—plus any seeds in the pit directly opposite across the board.",
          },
          {
            num: "05",
            title: "Round End & Closed Pits",
            body: "When the next player has no seeds on their side, remaining seeds on the board belong to their row's owner. Both players refill as many pits as their reserve allows (5 seeds each); unfilled pits stay closed.",
          },
          {
            num: "06",
            title: "Winning the Match",
            body: "The starter alternates each round. The match concludes when either player has fewer than 5 captured seeds at round end and cannot open even a single pit. Highest total captured seeds wins!",
          },
        ].map((rule) => (
          <div key={rule.num} className="heritage-card p-6 space-y-2">
            <span className="heritage-badge">Rule {rule.num}</span>
            <h2 className="font-heritage text-xl font-semibold m-0">{rule.title}</h2>
            <p className="text-sm leading-relaxed text-[var(--text-muted)] m-0">{rule.body}</p>
          </div>
        ))}
      </div>

      <KolamDivider />
    </div>
  );
}
