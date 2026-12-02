import "./globals.css";
import type { Metadata } from "next";
import { SiteShell } from "@/components/site-shell";
import { PlayerProvider } from "@/lib/store/player-context";

export const metadata: Metadata = {
  title: "Pallanguzhi Online · Traditional Tamil 3D Board Game",
  description:
    "Play traditional five-seed Tamil Pallanguzhi online in realistic 3D with animated characters, private friend rooms, and 1v1 matchmaking.",
  icons: { icon: "/icon.svg", shortcut: "/icon.svg" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <PlayerProvider>
          <SiteShell>{children}</SiteShell>
        </PlayerProvider>
      </body>
    </html>
  );
}
