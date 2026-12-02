"use client";

import { Suspense } from "react";
import { PlayArena } from "@/components/play-arena";

export function GameApp() {
  return (
    <Suspense fallback={<div className="heritage-card p-8 text-center text-sm">Loading…</div>}>
      <PlayArena />
    </Suspense>
  );
}
