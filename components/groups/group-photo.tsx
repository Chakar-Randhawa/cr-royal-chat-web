"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export function GroupPhoto({ groupId, canChange }: { groupId: string; canChange: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const supabase = createClient();
    void supabase.from("groups").select("avatar_path").eq("id", groupId).single().then(({ data }) => {
      if (data?.avatar_path) setUrl(supabase.storage.from("avatars").getPublicUrl(data.avatar_path).data.publicUrl);
    });
  }, [groupId]);

  async function change(file: File) {
    setError("");
    const supabase = createClient();
    const path = `${groupId}/${crypto.randomUUID()}`;
    const upload = await supabase.storage.from("avatars").upload(path, file, { contentType: file.type });
    const failed = upload.error ?? (await supabase.rpc("set_group_photo", { p_group: groupId, p_path: path })).error;
    if (failed) return setError("Use a JPG, PNG or WebP under 1 MB.");
    setUrl(supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl);
  }

  return (
    <label className="flex items-center gap-2 text-xs">
      {url && (
        // eslint-disable-next-line @next/next/no-img-element -- Supabase Storage URL
        <img src={url} alt="Group photo" className="h-9 w-9 rounded-full object-cover" />
      )}
      {canChange && (
        <>
          <span className="cursor-pointer underline">Photo</span>
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => e.target.files?.[0] && void change(e.target.files[0])} />
        </>
      )}
      {error && <span role="alert" className="text-destructive">{error}</span>}
    </label>
  );
}
