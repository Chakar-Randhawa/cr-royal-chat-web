"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function GroupsPage() {
  const router = useRouter();
  const [groups, setGroups] = useState<{ id: string; name: string; unread: number }[]>([]);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void createClient().rpc("get_my_groups").then(({ data, error }) => {
      setGroups(data ?? []);
      if (error) setError("Could not load your groups.");
    });
  }, []);

  async function create() {
    setBusy(true);
    const { data, error } = await createClient().rpc("create_group", { p_name: name });
    if (data) router.push(`/dashboard/groups/${data}`);
    else {
      setError(error?.message ?? "Could not create the group.");
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-lg space-y-4 overflow-y-auto p-6">
      <h1 className="text-xl font-semibold">Groups</h1>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void create(); }}>
        <Input aria-label="Group name" placeholder="New group name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit" disabled={busy || !name.trim()}>Create</Button>
      </form>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <ul className="space-y-1">
        {groups.map((g) => (
          <li key={g.id}>
            <Link href={`/dashboard/groups/${g.id}`} className="block rounded-lg border border-border px-4 py-3 text-sm hover:bg-secondary">
              {g.name}
              {g.unread > 0 && <span className="float-right rounded-full bg-primary px-2 text-xs text-primary-foreground">{g.unread}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
