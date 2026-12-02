"use client";

import { useEffect, useRef } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export type RoomRealtimeSignal = {
  type: "move" | "joined" | "rematch" | "reaction";
  payload?: string;
};

/**
 * Subscribes to a Supabase Realtime Broadcast channel for instant room wakeups.
 * Authoritative state is always fetched from `/api/rooms/state` (never trusted from broadcast).
 */
export function useRoomRealtime(
  roomCode: string | null | undefined,
  onSignal: (signal: RoomRealtimeSignal) => void
) {
  const onSignalRef = useRef(onSignal);
  onSignalRef.current = onSignal;
  const channelRef = useRef<ReturnType<NonNullable<ReturnType<typeof getSupabaseBrowserClient>>["channel"]> | null>(
    null
  );

  useEffect(() => {
    if (!roomCode) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    const channel = supabase.channel(`pallanguzhi-room-${roomCode.toUpperCase()}`, {
      config: { broadcast: { self: false } },
    });

    channel
      .on("broadcast", { event: "room-signal" }, (msg) => {
        const signal = msg.payload as RoomRealtimeSignal | undefined;
        if (signal?.type) onSignalRef.current(signal);
      })
      .subscribe();

    channelRef.current = channel;

    return () => {
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [roomCode]);

  const sendSignal = (signal: RoomRealtimeSignal) => {
    const ch = channelRef.current;
    if (!ch) return;
    void ch.send({
      type: "broadcast",
      event: "room-signal",
      payload: signal,
    });
  };

  return { sendSignal };
}
