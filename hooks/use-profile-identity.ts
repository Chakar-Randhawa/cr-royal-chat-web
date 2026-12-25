"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

interface Identity {
  displayName: string | null;
  photoUrl: string | null;
}

const cache = new Map<string, Identity>();
const listeners = new Set<() => void>();
let pending = new Set<string>();

/** One query for every username asked for in the same tick. */
function request(username: string) {
  if (cache.has(username) || pending.has(username)) return;
  if (pending.size === 0) setTimeout(flush, 0);
  pending.add(username);
}

async function flush() {
  const names = [...pending];
  pending = new Set();
  const supabase = createClient();
  const { data } = await supabase.from("profiles").select("username, display_name, avatar_path").in("username", names);
  for (const row of data ?? []) {
    cache.set(row.username as string, {
      displayName: row.display_name,
      photoUrl: row.avatar_path ? supabase.storage.from("avatars").getPublicUrl(row.avatar_path).data.publicUrl : null,
    });
  }
  listeners.forEach((notify) => notify());
}

export function refreshIdentity(username: string) {
  cache.delete(username);
  request(username);
}

export function useProfileIdentity(username: string): Identity | undefined {
  const [, setVersion] = useState(0);
  useEffect(() => {
    const notify = () => setVersion((v) => v + 1);
    listeners.add(notify);
    request(username);
    notify();
    return () => void listeners.delete(notify);
  }, [username]);
  return cache.get(username);
}
