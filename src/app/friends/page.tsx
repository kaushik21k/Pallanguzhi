"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { HeritageAvatar, KolamCorner } from "@/components/kolam-ornament";
import type { CharacterRole } from "@/components/character-table";

type FriendEntry = {
  id: string;
  name: string;
  code: string;
  character: CharacterRole;
};

const FRIENDS_KEY = "pallanguzhi-friends-v1";

export default function FriendsPage() {
  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [friendName, setFriendName] = useState("");
  const [friendCode, setFriendCode] = useState("");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(FRIENDS_KEY);
      if (raw) setFriends(JSON.parse(raw) as FriendEntry[]);
    } catch {}
  }, []);

  const saveFriends = (next: FriendEntry[]) => {
    setFriends(next);
    try {
      localStorage.setItem(FRIENDS_KEY, JSON.stringify(next));
    } catch {}
  };

  const addFriend = (e: FormEvent) => {
    e.preventDefault();
    if (!friendName.trim()) return;
    const roles: CharacterRole[] = ["female", "male", "ammachi"];
    const entry: FriendEntry = {
      id: crypto.randomUUID(),
      name: friendName.trim().slice(0, 24),
      code: (friendCode.trim() || `PAL-${Math.floor(1000 + Math.random() * 9000)}`).toUpperCase(),
      character: roles[friends.length % roles.length],
    };
    saveFriends([entry, ...friends]);
    setFriendName("");
    setFriendCode("");
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <section className="teak-panel p-6 sm:p-8">
        <KolamCorner position="tl" />
        <KolamCorner position="tr" />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="eyebrow-tag">CIRCLE OF PLAYERS</div>
            <h1 className="font-heritage text-3xl text-[#fff5e2] m-0 mt-1">Friends &amp; Invites</h1>
          </div>
          <Link href="/play" className="btn-gold">
            Create Private Room →
          </Link>
        </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        <form onSubmit={addFriend} className="md:col-span-5 heritage-card p-6 space-y-4">
          <h2 className="font-heritage text-xl font-semibold m-0">Add a Friend</h2>
          <div>
            <label htmlFor="frName" className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">
              Friend Name
            </label>
            <input
              id="frName"
              className="heritage-input"
              maxLength={24}
              required
              value={friendName}
              onChange={(e) => setFriendName(e.target.value)}
              placeholder="e.g. Arun"
            />
          </div>
          <div>
            <label htmlFor="frCode" className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">
              Friend Tag / Note (Optional)
            </label>
            <input
              id="frCode"
              className="heritage-input"
              maxLength={16}
              value={friendCode}
              onChange={(e) => setFriendCode(e.target.value)}
              placeholder="e.g. PAL-1024"
            />
          </div>
          <button type="submit" className="btn-teak w-full">
            Save to Friends List
          </button>
        </form>

        <div className="md:col-span-7 heritage-card p-6 space-y-3">
          <h2 className="font-heritage text-xl font-semibold m-0">Saved Friends ({friends.length})</h2>
          {friends.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)] py-6 text-center m-0">
              Add friends here to quickly invite them to private teakwood rooms via WhatsApp or invite link.
            </p>
          ) : (
            friends.map((fr) => (
              <div
                key={fr.id}
                className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              >
                <div className="flex items-center gap-3">
                  <HeritageAvatar role={fr.character} size={40} />
                  <div>
                    <strong className="text-sm block">{fr.name}</strong>
                    <span className="text-xs text-[var(--text-muted)]">{fr.code}</span>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Link href="/play" className="btn-gold !py-1.5 !px-3 !text-xs">
                    Invite
                  </Link>
                  <button
                    type="button"
                    onClick={() => saveFriends(friends.filter((f) => f.id !== fr.id))}
                    className="btn-ivory !py-1.5 !px-2.5 !text-xs"
                    aria-label={`Remove ${fr.name}`}
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
