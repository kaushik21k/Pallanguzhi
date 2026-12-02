import { Suspense } from "react";
import { PlayArena } from "@/components/play-arena";

export default function PlayPage() {
  return (
    <Suspense
      fallback={
        <div className="heritage-card p-8 text-center text-sm text-[var(--text-muted)]">
          Loading Pallanguzhi table…
        </div>
      }
    >
      <PlayArena />
    </Suspense>
  );
}
