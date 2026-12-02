"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { HeritageAvatar, KolamCorner } from "@/components/kolam-ornament";
import type { CharacterRole } from "@/components/character-table";
import { ACHIEVEMENTS } from "@/lib/community";
import { computeLevel, usePlayer } from "@/lib/store/player-context";

export default function ProfilePage() {
  const {
    t,
    profile,
    saveGuestProfile,
    character,
    setCharacter,
    displayName,
    stats,
  } = usePlayer();

  const [name, setName] = useState(profile?.name || displayName);
  const [age, setAge] = useState(profile?.age ? String(profile.age) : "25");
  const [gender, setGender] = useState<"male" | "female">(profile?.gender || "female");
  const [savedMsg, setSavedMsg] = useState("");
  const levelInfo = computeLevel(stats.xp);

  const onSave = (e: FormEvent) => {
    e.preventDefault();
    const parsedAge = Number(age);
    if (!name.trim() || !Number.isInteger(parsedAge) || parsedAge < 1 || parsedAge > 120) return;
    saveGuestProfile({
      name: name.trim(),
      age: parsedAge,
      gender,
      character,
    });
    setSavedMsg("Profile updated on this device.");
    setTimeout(() => setSavedMsg(""), 2500);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <section className="teak-panel p-6 sm:p-8">
        <KolamCorner position="tl" />
        <KolamCorner position="tr" />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <HeritageAvatar role={character} size={76} active />
            <div>
              <span className="heritage-badge">
                Lv. {levelInfo.level} · {levelInfo.title}
              </span>
              <h1 className="font-heritage text-3xl text-[#fff5e2] m-0 mt-1">{displayName}</h1>
              <p className="text-xs text-[#dec49c] m-0">
                {profile ? `${profile.age} yrs · ${profile.gender === "male" ? "Male" : "Female"}` : "Guest Player"} ·{" "}
                {stats.unlockedAchievements.length}/{ACHIEVEMENTS.length} Badges
              </p>
            </div>
          </div>
          <Link href="/play" className="btn-gold">
            Play Match →
          </Link>
        </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <form onSubmit={onSave} className="heritage-card p-6 space-y-4">
          <h2 className="font-heritage text-xl font-semibold m-0">Player Details</h2>
          <div>
            <label htmlFor="profName" className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">
              {t.yourName}
            </label>
            <input
              id="profName"
              className="heritage-input"
              maxLength={24}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="profAge" className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                Age
              </label>
              <input
                id="profAge"
                type="number"
                min={1}
                max={120}
                required
                className="heritage-input"
                value={age}
                onChange={(e) => setAge(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="profGender" className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                Gender
              </label>
              <select
                id="profGender"
                className="heritage-input"
                value={gender}
                onChange={(e) => setGender(e.target.value as "male" | "female")}
              >
                <option value="female">Female</option>
                <option value="male">Male</option>
              </select>
            </div>
          </div>
          <button type="submit" className="btn-gold">
            Save Profile
          </button>
          {savedMsg && <p className="text-xs text-[#466f45] m-0">{savedMsg}</p>}
        </form>

        <div className="heritage-card p-6 space-y-4">
          <h2 className="font-heritage text-xl font-semibold m-0">3D Table Character</h2>
          <p className="text-xs text-[var(--text-muted)] m-0">
            Select which traditional Tamil player sits on your side of the 3D Pallanguzhi board.
          </p>
          <div className="grid grid-cols-1 gap-2.5">
            {(["female", "male", "ammachi"] as const).map((role: CharacterRole) => (
              <button
                key={role}
                type="button"
                onClick={() => setCharacter(role)}
                className={`flex items-center gap-3 p-3 rounded-xl border text-left cursor-pointer transition ${
                  character === role
                    ? "border-[var(--gold-500)] bg-[var(--gold-500)]/15"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                }`}
              >
                <HeritageAvatar role={role} size={44} active={character === role} />
                <div>
                  <strong className="text-sm block">{t.characters[role]}</strong>
                  <span className="text-xs text-[var(--text-muted)]">
                    {character === role ? "Selected for 3D matches" : "Tap to select"}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
