import { NextResponse, type NextRequest } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getAblyKeyEntries, getAblyRestClientFor } from "@/lib/ably/server";
import { pickAblyKey, sanitizeExcludedNames } from "@/lib/ably/key-selection";
import { PRESENCE_CHANNEL, typingChannelName } from "@/lib/chat-types";
import { callChannelName } from "@/lib/call-types";

export async function POST(request: NextRequest) {
  const supabase = createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "not_authenticated" }, { status: 401 });
  }

  const { data: rooms, error } = await supabase
    .from("room_participants")
    .select("room_id")
    .eq("user_id", user.id);

  if (error) {
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }

  // Capability is scoped to exactly: the shared presence channel
  // (subscribe + presence, never publish another identity's status),
  // and per-room channels for each room the user actually belongs to
  // — typing indicators and call signaling both publish+subscribe,
  // scoped identically to room membership so a user can only ring or
  // overhear signaling for conversations they're actually part of.
  const capability: Record<string, string[]> = {
    [PRESENCE_CHANNEL]: ["subscribe", "presence"],
  };

  for (const { room_id } of rooms ?? []) {
    capability[typingChannelName(room_id)] = ["subscribe", "publish"];
    capability[callChannelName(room_id)] = ["subscribe", "publish"];
  }

  // Optional body from newer clients: key names that already failed
  // with a quota error. Older clients send no body — that is fine.
  const body = await request.json().catch(() => null);
  const excludedNames = sanitizeExcludedNames(
    (body as { excludeKeyNames?: unknown } | null)?.excludeKeyNames
  );

  const selection = pickAblyKey(getAblyKeyEntries(), excludedNames);
  if (!selection) {
    return NextResponse.json({ error: "realtime_not_configured" }, { status: 500 });
  }

  try {
    const ably = getAblyRestClientFor(selection.entry);
    const tokenRequest = await ably.auth.createTokenRequest({
      clientId: user.id,
      capability: JSON.stringify(capability),
      ttl: 60 * 60 * 1000, // 1 hour
    });

    return NextResponse.json(tokenRequest, { status: 200 });
  } catch {
    return NextResponse.json({ error: "token_creation_failed" }, { status: 500 });
  }
}
