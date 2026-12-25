"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { refreshIdentity } from "@/hooks/use-profile-identity";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Square 256px copy. Re-encoding also drops the photo's location metadata. */
async function toAvatar(file: File): Promise<Blob | null> {
  const image = await createImageBitmap(file);
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  canvas.getContext("2d")?.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 256, 256);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/webp", 0.85));
}

export function PhotoAndNameForm({ username }: { username: string }) {
  const [name, setName] = useState("");
  const [path, setPath] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(true);

  useEffect(() => {
    void createClient()
      .from("profiles")
      .select("display_name, avatar_path")
      .eq("username", username)
      .single()
      .then(({ data, error }) => {
        setName(data?.display_name ?? "");
        setPath(data?.avatar_path ?? null);
        if (error) setStatus("Could not load your profile. Refresh to try again.");
        else setBusy(false);
      });
  }, [username]);

  async function save(changes: { display_name?: string | null; avatar_path?: string | null }) {
    const { error } = await createClient().from("profiles").update(changes).eq("username", username);
    setStatus(error ? "Could not save. Please try again." : "Saved.");
    if (!error) refreshIdentity(username);
    return !error;
  }

  async function changePhoto(file: File | null) {
    setBusy(true);
    setStatus("");
    try {
      const supabase = createClient();
      let next: string | null = null;
      if (file) {
        const blob = await toAvatar(file);
        const { data } = await supabase.auth.getUser();
        if (!blob || !data.user) throw new Error("unavailable");
        next = `${data.user.id}/${crypto.randomUUID()}`;
        const { error } = await supabase.storage.from("avatars").upload(next, blob, { contentType: blob.type });
        if (error) throw error;
      }
      if (await save({ avatar_path: next })) {
        if (path) await supabase.storage.from("avatars").remove([path]);
        setPath(next);
      }
    } catch {
      setStatus("That photo could not be uploaded.");
    }
    setBusy(false);
  }

  return (
    <section className="space-y-3">
      <label className="block space-y-1 text-sm font-medium">
        Display name
        <Input value={name} maxLength={50} disabled={busy} onChange={(e) => setName(e.target.value)} />
      </label>
      <Button size="sm" disabled={busy} onClick={() => void save({ display_name: name.trim() || null })}>
        Save name
      </Button>
      <label className="block space-y-1 text-sm font-medium">
        Profile photo (visible to anyone with its link)
        <input type="file" accept="image/*" disabled={busy} className="block text-sm" onChange={(e) => void changePhoto(e.target.files?.[0] ?? null)} />
      </label>
      {path && (
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void changePhoto(null)}>
          Remove photo
        </Button>
      )}
      {status && <p role="status" className="text-xs text-muted-foreground">{status}</p>}
    </section>
  );
}
