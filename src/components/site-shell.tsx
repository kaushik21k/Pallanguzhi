"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { HeritageAvatar } from "@/components/kolam-ornament";
import { sound } from "@/lib/sound";
import { usePlayer } from "@/lib/store/player-context";

export function SiteShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const {
    lang,
    setLang,
    t,
    theme,
    setTheme,
    muted,
    toggleMute,
    character,
    displayName,
    profile,
  } = usePlayer();
  const [menuOpen, setMenuOpen] = useState(false);

  const isFixture = pathname?.startsWith("/phase-3-fixtures");

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onControlClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const btn = target.closest("button");
      if (btn && !btn.classList.contains("pit") && !btn.disabled) {
        sound.playButton();
      }
    };
    document.addEventListener("click", onControlClick);
    return () => document.removeEventListener("click", onControlClick);
  }, []);

  if (isFixture) {
    return <>{children}</>;
  }

  const navLinks = [
    { href: "/", label: t.nav.home },
    { href: "/play", label: t.nav.play },
    { href: "/dashboard", label: t.nav.dashboard },
    { href: "/leaderboard", label: t.nav.leaderboard },
    { href: "/how-to-play", label: t.nav.howToPlay },
    { href: "/achievements", label: t.nav.achievements },
  ];

  const isSignedIn = Boolean(profile);

  return (
    <div className={`heritage-shell ${theme === "evening" ? "theme-evening" : ""}`}>
      <header className="heritage-topbar">
        <div className="heritage-topbar-inner">
          <Link href="/" className="brand-link">
            <span className="brand-medallion" aria-hidden="true">
              ௐ
            </span>
            <span className="brand-text">
              <strong>{t.brandTitle}</strong>
              <small>{t.brandSub}</small>
            </span>
          </Link>

          <nav className="nav-links" aria-label="Primary navigation">
            {navLinks.map((item) => {
              const active =
                item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`nav-item ${active ? "active" : ""}`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="top-utility">
            <button
              type="button"
              className="util-btn"
              onClick={() => setTheme(theme === "day" ? "evening" : "day")}
              aria-label="Switch theme"
              title="Switch theme"
            >
              {theme === "day" ? "🪔" : "☀️"}
            </button>
            <button
              type="button"
              className="util-btn"
              onClick={() => setLang(lang === "en" ? "ta" : "en")}
              aria-label="Switch language"
            >
              {lang === "en" ? "தமிழ்" : "EN"}
            </button>
            <button
              type="button"
              className="util-btn"
              onClick={toggleMute}
              aria-label={muted ? "Unmute sound" : "Mute sound"}
              title={muted ? t.soundOff : t.soundOn}
            >
              {muted ? "🔇" : "🔊"}
            </button>

            <Link
              href={isSignedIn ? "/profile" : "/auth"}
              className="profile-pill"
              title={isSignedIn ? displayName : t.nav.signIn}
            >
              <HeritageAvatar role={character} size={26} active />
              <span className="hidden sm:inline max-w-[100px] truncate">
                {isSignedIn ? displayName : t.nav.signIn}
              </span>
            </Link>

            <button
              type="button"
              className="util-btn mobile-menu-btn"
              aria-expanded={menuOpen}
              aria-label="Toggle navigation menu"
              onClick={() => setMenuOpen((o) => !o)}
            >
              {menuOpen ? "✕" : "☰"}
            </button>
          </div>
        </div>

        {menuOpen && (
          <nav
            className="px-4 pb-4 pt-2 border-t border-[var(--border-subtle)] grid grid-cols-2 gap-2"
            aria-label="Mobile navigation"
          >
            {[
              ...navLinks,
              { href: "/history", label: t.nav.history },
              { href: "/friends", label: t.nav.friends },
              { href: "/tournaments", label: t.nav.tournaments },
              { href: "/profile", label: t.nav.profile },
              { href: "/settings", label: t.nav.settings },
              { href: "/auth", label: t.nav.signIn },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`nav-item ${pathname === item.href ? "active" : ""}`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        )}
      </header>

      <main className={`heritage-main ${pathname?.startsWith("/play") ? "full-bleed" : ""}`}>
        {children}
      </main>

      <footer className="heritage-footer">
        <div className="heritage-footer-inner">
          <div>
            <div className="flex items-center gap-2.5 mb-2">
              <span className="brand-medallion !w-8 !h-8 !text-base" aria-hidden="true">
                ௐ
              </span>
              <strong className="font-heritage text-base tracking-wider">
                PALLANGUZHI · பல்லாங்குழி
              </strong>
            </div>
            <p className="text-xs leading-relaxed text-[var(--text-muted)] max-w-xs m-0">
              {t.heroLede}
            </p>
          </div>

          <div className="footer-col">
            <h4>{t.nav.play}</h4>
            <Link href="/play">{t.modes.quickTitle}</Link>
            <Link href="/play?mode=private">{t.modes.friendTitle}</Link>
            <Link href="/play?mode=ai">{t.modes.aiTitle}</Link>
            <Link href="/play?mode=tutorial">{t.modes.tutorialTitle}</Link>
          </div>

          <div className="footer-col">
            <h4>Community</h4>
            <Link href="/dashboard">{t.nav.dashboard}</Link>
            <Link href="/leaderboard">{t.nav.leaderboard}</Link>
            <Link href="/achievements">{t.nav.achievements}</Link>
            <Link href="/friends">{t.nav.friends}</Link>
            <Link href="/tournaments">{t.nav.tournaments}</Link>
          </div>

          <div className="footer-col">
            <h4>Heritage</h4>
            <Link href="/how-to-play">{t.nav.howToPlay}</Link>
            <Link href="/history">{t.nav.history}</Link>
            <Link href="/profile">{t.nav.profile}</Link>
            <Link href="/settings">{t.nav.settings}</Link>
            <Link href="/auth">{t.nav.signIn}</Link>
          </div>
        </div>
        <div className="footer-bottom">
          <span>{t.footerTag}</span>
          <span>100% Free-to-Play Core Experience · Five-Seed Tamil Rules</span>
        </div>
      </footer>
    </div>
  );
}
