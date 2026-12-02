import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

/** Deterministic visual QA only. This route is unavailable unless explicitly enabled on a test server. */
export default function PhaseThreeFixtures() {
  if (process.env.PHASE3_VISUAL_FIXTURES !== "1") notFound();
  return (
    <main className="fixture-page">
      <p className="fixture-label">VISUAL QA FIXTURE · NOT A COMPLETED MATCH</p>
      <section className="fixture-result" aria-label="Deterministic victory screen fixture">
        <div className="fixture-laurel" aria-hidden="true">✦</div>
        <p className="fixture-kicker">PALLANGUZHI · MATCH COMPLETE</p>
        <h1>A beautiful victory</h1>
        <p className="fixture-subtitle">A patient final round, played with care.</p>
        <div className="fixture-score">
          <div><span className="fixture-avatar">வ</span><b>Meena</b><strong>42</strong><small>WINNER · 3 ROUNDS</small></div>
          <i>—</i>
          <div><span className="fixture-avatar opponent">ஆ</span><b>Arun</b><strong>28</strong><small>GOOD GAME</small></div>
        </div>
        <div className="fixture-stats"><span>Seeds collected <b>70</b></span><span>Moves played <b>36</b></span><span>Rounds <b>3</b></span></div>
        <button type="button">Play again <span>↗</span></button>
        <p className="fixture-caption">Preview fixture · values are illustrative and do not come from gameplay</p>
      </section>
    </main>
  );
}
