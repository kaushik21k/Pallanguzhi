"use client";

import { KolamCorner } from "@/components/kolam-ornament";
import { usePlayer } from "@/lib/store/player-context";

export default function SettingsPage() {
  const {
    lang,
    setLang,
    theme,
    setTheme,
    muted,
    toggleMute,
    volume,
    setVolume,
    dialogueEnabled,
    toggleDialogue,
    seedType,
    setSeedType,
    animSpeed,
    setAnimSpeed,
    renderMode,
    setRenderMode,
    t,
  } = usePlayer();

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <section className="teak-panel p-6 sm:p-8">
        <KolamCorner position="tl" />
        <KolamCorner position="tr" />
        <div className="relative z-10">
          <div className="eyebrow-tag">PREFERENCES &amp; ACCESSIBILITY</div>
          <h1 className="font-heritage text-3xl text-[#fff5e2] m-0 mt-1">{t.nav.settings}</h1>
        </div>
      </section>

      <div className="heritage-card p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
          <div>
            <strong className="block text-sm">Language / மொழி</strong>
            <span className="text-xs text-[var(--text-muted)]">Switch between English and Tamil</span>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setLang("en")}
              className={lang === "en" ? "btn-gold !py-2 !px-4 !text-xs" : "btn-ivory !py-2 !px-4 !text-xs"}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLang("ta")}
              className={lang === "ta" ? "btn-gold !py-2 !px-4 !text-xs" : "btn-ivory !py-2 !px-4 !text-xs"}
            >
              தமிழ்
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
          <div>
            <strong className="block text-sm">Visual Atmosphere</strong>
            <span className="text-xs text-[var(--text-muted)]">Warm Ivory Courtyard or Lamp-lit Evening Teak</span>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTheme("day")}
              className={theme === "day" ? "btn-gold !py-2 !px-4 !text-xs" : "btn-ivory !py-2 !px-4 !text-xs"}
            >
              ☀️ Daytime Ivory
            </button>
            <button
              type="button"
              onClick={() => setTheme("evening")}
              className={theme === "evening" ? "btn-gold !py-2 !px-4 !text-xs" : "btn-ivory !py-2 !px-4 !text-xs"}
            >
              🪔 Evening Lamp
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
          <div>
            <strong className="block text-sm">Board Renderer</strong>
            <span className="text-xs text-[var(--text-muted)]">Realistic 3D Teakwood &amp; Characters or 2D PixiJS</span>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setRenderMode("2d")}
              className={renderMode === "2d" ? "btn-gold !py-2 !px-4 !text-xs" : "btn-ivory !py-2 !px-4 !text-xs"}
            >
              2D Craft Mode (Default)
            </button>
            <button
              type="button"
              onClick={() => setRenderMode("3d")}
              className={renderMode === "3d" ? "btn-gold !py-2 !px-4 !text-xs" : "btn-ivory !py-2 !px-4 !text-xs"}
            >
              3D Heritage
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
          <div>
            <strong className="block text-sm">Traditional Seed Style</strong>
            <span className="text-xs text-[var(--text-muted)]">Choose Manjadi, Sozhi (cowrie), or Puli Kottai</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {(["manjadi", "cowrie", "tamarind"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSeedType(s)}
                className={seedType === s ? "btn-gold !py-2 !px-3 !text-xs" : "btn-ivory !py-2 !px-3 !text-xs"}
              >
                {t.seeds[s]}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
          <div>
            <strong className="block text-sm">Sowing Animation Speed</strong>
            <span className="text-xs text-[var(--text-muted)]">Adjust seed-by-seed playback speed</span>
          </div>
          <div className="flex gap-2">
            {(["normal", "fast", "skip"] as const).map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => setAnimSpeed(sp)}
                className={
                  animSpeed === sp ? "btn-gold !py-2 !px-3 !text-xs capitalize" : "btn-ivory !py-2 !px-3 !text-xs capitalize"
                }
              >
                {sp}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <strong className="block text-sm">Audio &amp; Character Commentary</strong>
            <span className="text-xs text-[var(--text-muted)]">Wooden percussion, chimes, and Ammachi dialogue</span>
          </div>
          <div className="flex items-center gap-3">
            <button type="button" onClick={toggleMute} className="btn-ivory !py-2 !px-3 !text-xs">
              {muted ? "🔇 Muted" : "🔊 Unmuted"}
            </button>
            <input
              type="range"
              aria-label="Volume"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="w-24 accent-[#d6a24b]"
            />
            <button type="button" onClick={toggleDialogue} className="btn-ivory !py-2 !px-3 !text-xs">
              {dialogueEnabled ? "💬 Dialogue On" : "💬 Dialogue Off"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
