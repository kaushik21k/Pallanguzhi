"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { CharacterRole } from "@/components/character-table";
import { computeLevel } from "@/lib/community";
import { TEXT, type Lang } from "@/lib/i18n";
import { sound } from "@/lib/sound";

export { computeLevel };

export type SeedStyle = "manjadi" | "cowrie" | "tamarind";
export type AnimSpeed = "normal" | "fast" | "skip";
export type RenderMode = "3d" | "2d";

export type GuestProfile = {
  name: string;
  age: number;
  gender: "male" | "female";
  character?: CharacterRole;
};

export type MatchRecord = {
  id: string;
  date: string;
  mode: "online" | "private" | "ai" | "local" | "tutorial";
  opponent: string;
  opponentCharacter: CharacterRole;
  result: "win" | "loss" | "draw";
  playerScore: number;
  opponentScore: number;
  moves: number;
  rounds: number;
  xpEarned: number;
};

export type PlayerStats = {
  xp: number;
  matchesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  totalSeedsCaptured: number;
  pasuCount: number;
  streak: number;
  bestStreak: number;
  unlockedAchievements: string[];
  dailyMatchesToday: number;
  dailyWinsToday: number;
  dailyDate: string;
  history: MatchRecord[];
};

const PROFILE_COOKIE = "pallanguzhi-profile";
const PROFILE_MAX_AGE = 60 * 60 * 24 * 30;
const STATS_STORAGE_KEY = "pallanguzhi-stats-v1";
const PREFS_STORAGE_KEY = "pallanguzhi-prefs-v1";

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

const DEFAULT_STATS: PlayerStats = {
  xp: 0,
  matchesPlayed: 0,
  wins: 0,
  losses: 0,
  draws: 0,
  totalSeedsCaptured: 0,
  pasuCount: 0,
  streak: 0,
  bestStreak: 0,
  unlockedAchievements: [],
  dailyMatchesToday: 0,
  dailyWinsToday: 0,
  dailyDate: "",
  history: [],
};

function readProfileCookie(): GuestProfile | null {
  if (typeof document === "undefined") return null;
  const entry = document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith(`${PROFILE_COOKIE}=`));
  if (!entry) return null;
  try {
    const value = JSON.parse(decodeURIComponent(entry.slice(PROFILE_COOKIE.length + 1))) as Partial<GuestProfile>;
    if (
      typeof value.name === "string" &&
      value.name.trim() &&
      Number.isInteger(value.age) &&
      value.age! >= 1 &&
      value.age! <= 120 &&
      (value.gender === "male" || value.gender === "female")
    ) {
      const character: CharacterRole =
        value.character === "male" || value.character === "female" || value.character === "ammachi"
          ? value.character
          : value.gender === "male"
          ? "male"
          : "female";
      return { name: value.name.slice(0, 24), age: value.age!, gender: value.gender, character };
    }
  } catch {
    return null;
  }
  return null;
}

function writeProfileCookie(profile: GuestProfile) {
  if (typeof document === "undefined") return;
  document.cookie = `${PROFILE_COOKIE}=${encodeURIComponent(JSON.stringify(profile))}; Max-Age=${PROFILE_MAX_AGE}; Path=/; SameSite=Lax`;
  try {
    localStorage.setItem("pallanguzhi-name", profile.name);
  } catch {}
}

type PlayerContextValue = {
  ready: boolean;
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (typeof TEXT)[Lang];
  theme: "day" | "evening";
  setTheme: (theme: "day" | "evening") => void;
  muted: boolean;
  toggleMute: () => void;
  volume: number;
  setVolume: (v: number) => void;
  dialogueEnabled: boolean;
  toggleDialogue: () => void;
  seedType: SeedStyle;
  setSeedType: (s: SeedStyle) => void;
  animSpeed: AnimSpeed;
  setAnimSpeed: (a: AnimSpeed) => void;
  renderMode: RenderMode;
  setRenderMode: (m: RenderMode) => void;
  profile: GuestProfile | null;
  saveGuestProfile: (p: GuestProfile) => void;
  character: CharacterRole;
  setCharacter: (c: CharacterRole) => void;
  stats: PlayerStats;
  recordMatchResult: (entry: Omit<MatchRecord, "id" | "date" | "xpEarned">) => MatchRecord;
  playerId: string;
  displayName: string;
};

const PlayerContext = createContext<PlayerContextValue | null>(null);

export function PlayerProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [lang, setLangState] = useState<Lang>("en");
  const [theme, setThemeState] = useState<"day" | "evening">("day");
  const [muted, setMutedState] = useState(false);
  const [volume, setVolumeState] = useState(0.65);
  const [dialogueEnabled, setDialogueState] = useState(true);
  const [seedType, setSeedTypeState] = useState<SeedStyle>("manjadi");
  const [animSpeed, setAnimSpeedState] = useState<AnimSpeed>("normal");
  const [renderMode, setRenderModeState] = useState<RenderMode>("2d");
  const [profile, setProfile] = useState<GuestProfile | null>(null);
  const [character, setCharacterState] = useState<CharacterRole>("female");
  const [stats, setStats] = useState<PlayerStats>(DEFAULT_STATS);
  const [playerId, setPlayerId] = useState("guest-local");

  useEffect(() => {
    const savedProfile = readProfileCookie();
    if (savedProfile) {
      setProfile(savedProfile);
      setCharacterState(savedProfile.character || (savedProfile.gender === "male" ? "male" : "female"));
    }

    try {
      const rawPrefs = localStorage.getItem(PREFS_STORAGE_KEY);
      if (rawPrefs) {
        const p = JSON.parse(rawPrefs) as Partial<{
          lang: Lang;
          theme: "day" | "evening";
          muted: boolean;
          volume: number;
          seedType: SeedStyle;
          animSpeed: AnimSpeed;
          renderMode: RenderMode;
          character: CharacterRole;
        }>;
        if (p.lang === "en" || p.lang === "ta") setLangState(p.lang);
        if (p.theme === "day" || p.theme === "evening") setThemeState(p.theme);
        if (typeof p.muted === "boolean") {
          setMutedState(p.muted);
          sound.muted = p.muted;
        }
        if (typeof p.volume === "number") {
          setVolumeState(p.volume);
          sound.volume = p.volume;
        }
        if (p.seedType === "manjadi" || p.seedType === "cowrie" || p.seedType === "tamarind") setSeedTypeState(p.seedType);
        if (p.animSpeed === "normal" || p.animSpeed === "fast" || p.animSpeed === "skip") setAnimSpeedState(p.animSpeed);
        if (p.renderMode === "3d" || p.renderMode === "2d") setRenderModeState(p.renderMode);
        if (p.character === "male" || p.character === "female" || p.character === "ammachi") setCharacterState(p.character);
      }

      const savedDiag = localStorage.getItem("pallanguzhi-dialogue");
      if (savedDiag !== null) setDialogueState(savedDiag !== "off");

      const rawStats = localStorage.getItem(STATS_STORAGE_KEY);
      if (rawStats) {
        const parsed = JSON.parse(rawStats) as Partial<PlayerStats>;
        const today = todayKey();
        const sameDay = parsed.dailyDate === today;
        setStats({
          ...DEFAULT_STATS,
          ...parsed,
          dailyDate: today,
          dailyMatchesToday: sameDay ? parsed.dailyMatchesToday ?? 0 : 0,
          dailyWinsToday: sameDay ? parsed.dailyWinsToday ?? 0 : 0,
          history: Array.isArray(parsed.history) ? parsed.history : [],
          unlockedAchievements: Array.isArray(parsed.unlockedAchievements) ? parsed.unlockedAchievements : [],
        });
      }

      let id = localStorage.getItem("pallanguzhi-device-id");
      if (!id) {
        id = crypto.randomUUID();
        localStorage.setItem("pallanguzhi-device-id", id);
      }
      setPlayerId(id);
    } catch {
      // Safe local storage fallback
    }

    setReady(true);
  }, []);

  const persistPrefs = useCallback(
    (patch: Record<string, unknown>) => {
      try {
        const existing = JSON.parse(localStorage.getItem(PREFS_STORAGE_KEY) || "{}") as Record<string, unknown>;
        localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify({ ...existing, ...patch }));
      } catch {}
    },
    []
  );

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    persistPrefs({ lang: next });
  }, [persistPrefs]);

  const setTheme = useCallback((next: "day" | "evening") => {
    setThemeState(next);
    persistPrefs({ theme: next });
  }, [persistPrefs]);

  const toggleMute = useCallback(() => {
    setMutedState((prev) => {
      const next = !prev;
      sound.muted = next;
      persistPrefs({ muted: next });
      return next;
    });
  }, [persistPrefs]);

  const setVolume = useCallback((v: number) => {
    setVolumeState(v);
    sound.volume = v;
    persistPrefs({ volume: v });
  }, [persistPrefs]);

  const toggleDialogue = useCallback(() => {
    setDialogueState((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("pallanguzhi-dialogue", next ? "on" : "off");
      } catch {}
      return next;
    });
  }, []);

  const setSeedType = useCallback((s: SeedStyle) => {
    setSeedTypeState(s);
    persistPrefs({ seedType: s });
  }, [persistPrefs]);

  const setAnimSpeed = useCallback((a: AnimSpeed) => {
    setAnimSpeedState(a);
    persistPrefs({ animSpeed: a });
  }, [persistPrefs]);

  const setRenderMode = useCallback((m: RenderMode) => {
    setRenderModeState(m);
    persistPrefs({ renderMode: m });
  }, [persistPrefs]);

  const setCharacter = useCallback((c: CharacterRole) => {
    setCharacterState(c);
    persistPrefs({ character: c });
    if (profile) {
      const updated = { ...profile, character: c };
      setProfile(updated);
      writeProfileCookie(updated);
    }
  }, [persistPrefs, profile]);

  const saveGuestProfile = useCallback((p: GuestProfile) => {
    const char = p.character ?? (p.gender === "male" ? "male" : "female");
    const clean: GuestProfile = {
      name: p.name.trim().slice(0, 24),
      age: p.age,
      gender: p.gender,
      character: char,
    };
    setProfile(clean);
    setCharacterState(char);
    writeProfileCookie(clean);
    persistPrefs({ character: char });
  }, [persistPrefs]);

  const recordMatchResult = useCallback((entry: Omit<MatchRecord, "id" | "date" | "xpEarned">): MatchRecord => {
    const xpEarned = entry.result === "win" ? 65 : entry.result === "draw" ? 35 : 20;
    const record: MatchRecord = {
      ...entry,
      id: crypto.randomUUID(),
      date: new Date().toISOString(),
      xpEarned,
    };

    setStats((prev) => {
      const today = todayKey();
      const sameDay = prev.dailyDate === today;
      const nextMatches = prev.matchesPlayed + 1;
      const nextWins = prev.wins + (entry.result === "win" ? 1 : 0);
      const nextLosses = prev.losses + (entry.result === "loss" ? 1 : 0);
      const nextDraws = prev.draws + (entry.result === "draw" ? 1 : 0);
      const nextStreak = entry.result === "win" ? prev.streak + 1 : 0;
      const nextBest = Math.max(prev.bestStreak, nextStreak);
      const nextSeeds = prev.totalSeedsCaptured + entry.playerScore;
      const nextXp = prev.xp + xpEarned;

      const unlocked = new Set(prev.unlockedAchievements);
      if (nextMatches >= 1) unlocked.add("first_sow");
      if (nextWins >= 1) unlocked.add("first_victory");
      if (entry.playerScore >= 45) unlocked.add("bountiful_harvest");
      if (nextStreak >= 3) unlocked.add("three_streak");
      if (nextSeeds >= 250) unlocked.add("seed_keeper");
      if (entry.mode === "online" || entry.mode === "private") unlocked.add("sabai_duelist");

      const next: PlayerStats = {
        ...prev,
        xp: nextXp,
        matchesPlayed: nextMatches,
        wins: nextWins,
        losses: nextLosses,
        draws: nextDraws,
        totalSeedsCaptured: nextSeeds,
        streak: nextStreak,
        bestStreak: nextBest,
        unlockedAchievements: Array.from(unlocked),
        dailyDate: today,
        dailyMatchesToday: (sameDay ? prev.dailyMatchesToday : 0) + 1,
        dailyWinsToday: (sameDay ? prev.dailyWinsToday : 0) + (entry.result === "win" ? 1 : 0),
        history: [record, ...prev.history].slice(0, 40),
      };

      try {
        localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });

    return record;
  }, []);

  const displayName = useMemo(() => {
    if (profile?.name?.trim()) return profile.name.trim();
    return "Guest Player";
  }, [profile]);

  const value = useMemo<PlayerContextValue>(
    () => ({
      ready,
      lang,
      setLang,
      t: TEXT[lang],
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
      profile,
      saveGuestProfile,
      character,
      setCharacter,
      stats,
      recordMatchResult,
      playerId,
      displayName,
    }),
    [
      ready,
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
      profile,
      saveGuestProfile,
      character,
      setCharacter,
      stats,
      recordMatchResult,
      playerId,
      displayName,
    ]
  );

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error("usePlayer must be used within PlayerProvider");
  return ctx;
}
