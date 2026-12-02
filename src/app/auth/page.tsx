"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { HeritageAvatar, KolamCorner, KolamDivider } from "@/components/kolam-ornament";
import type { CharacterRole } from "@/components/character-table";
import { usePlayer } from "@/lib/store/player-context";

export default function AuthPage() {
  const router = useRouter();
  const { t, profile, saveGuestProfile, character } = usePlayer();

  const [guestName, setGuestName] = useState(profile?.name || "");
  const [guestAge, setGuestAge] = useState(profile?.age ? String(profile.age) : "");
  const [guestGender, setGuestGender] = useState<"male" | "female">(profile?.gender || "female");
  const [selectedChar, setSelectedChar] = useState<CharacterRole>(character);
  const [error, setError] = useState("");

  useEffect(() => {
    if (profile) {
      setGuestName(profile.name);
      setGuestAge(String(profile.age));
      setGuestGender(profile.gender);
      setSelectedChar(profile.character || (profile.gender === "male" ? "male" : "female"));
    }
  }, [profile]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError("");
    const trimmed = guestName.trim();
    const parsedAge = Number(guestAge);
    if (!trimmed || trimmed.length > 24) {
      setError("Please enter your name (1–24 characters).");
      return;
    }
    if (!Number.isInteger(parsedAge) || parsedAge < 1 || parsedAge > 120) {
      setError("Please enter a valid age between 1 and 120.");
      return;
    }
    saveGuestProfile({
      name: trimmed,
      age: parsedAge,
      gender: guestGender,
      character: selectedChar,
    });
    router.push("/play");
  };

  return (
    <div className="max-w-xl mx-auto py-4">
      <div className="heritage-card p-6 sm:p-10 space-y-6">
        <KolamCorner position="tl" />
        <KolamCorner position="tr" />

        <div className="text-center space-y-2">
          <div className="eyebrow-tag justify-center">PALLANGUZHI SABAI · PLAYER DETAILS</div>
          <h1 className="font-heritage text-3xl sm:text-4xl font-semibold m-0">{t.auth.title}</h1>
          <p className="text-sm text-[var(--text-muted)] m-0">{t.auth.subtitle}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="guestName"
              className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1.5"
            >
              {t.yourName}
            </label>
            <input
              id="guestName"
              className="heritage-input"
              maxLength={24}
              required
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder={t.namePlaceholder}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="guestAge"
                className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1.5"
              >
                Age
              </label>
              <input
                id="guestAge"
                type="number"
                min={1}
                max={120}
                required
                className="heritage-input"
                value={guestAge}
                onChange={(e) => setGuestAge(e.target.value)}
                placeholder="Your age"
              />
            </div>
            <div>
              <label
                htmlFor="guestGender"
                className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1.5"
              >
                Gender
              </label>
              <select
                id="guestGender"
                className="heritage-input"
                value={guestGender}
                onChange={(e) => {
                  const g = e.target.value as "male" | "female";
                  setGuestGender(g);
                  if (selectedChar !== "ammachi") {
                    setSelectedChar(g === "male" ? "male" : "female");
                  }
                }}
              >
                <option value="female">Female</option>
                <option value="male">Male</option>
              </select>
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Choose Your 3D Character
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {(["female", "male", "ammachi"] as const).map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => {
                    setSelectedChar(role);
                    setGuestGender(role === "male" ? "male" : "female");
                  }}
                  className={`p-3 rounded-xl border text-center flex flex-col items-center gap-1.5 cursor-pointer transition ${
                    selectedChar === role
                      ? "border-[var(--gold-500)] bg-[var(--gold-500)]/15"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                  }`}
                >
                  <HeritageAvatar role={role} size={46} active={selectedChar === role} />
                  <span className="text-xs font-semibold capitalize">{role}</span>
                </button>
              ))}
            </div>
          </div>

          <button type="submit" className="btn-gold w-full">
            {t.auth.continueGuest} →
          </button>
          <p className="text-xs text-[var(--text-muted)] text-center m-0">{t.auth.upgradeHint}</p>
        </form>

        {error && (
          <p
            role="alert"
            className="text-sm text-[#b93221] bg-[#b93221]/10 border border-[#b93221]/30 rounded-xl p-3 m-0"
          >
            {error}
          </p>
        )}

        <KolamDivider />
        <div className="text-center text-xs text-[var(--text-muted)]">
          No sign-in or password required. All core game modes are 100% free.
        </div>
      </div>
    </div>
  );
}
