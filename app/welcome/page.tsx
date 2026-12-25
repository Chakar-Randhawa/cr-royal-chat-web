"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** First visit after Google sign-in: pick a username. */
export default function WelcomePage() {
  const [username, setUsername] = useState("");
  const [error, setError] = useState("");

  async function save() {
    if (/^pending_/i.test(username)) return setError("Choose a different username.");
    const res = await fetch("/api/auth/claim-username", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username }) }).catch(() => null);
    if (res?.ok) window.location.assign("/dashboard/chat");
    else setError(res?.status === 409 ? "That username is taken." : "Use 3–20 letters, numbers or underscores.");
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-3 px-4">
      <h1 className="text-xl font-semibold">Choose your username</h1>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <Input aria-label="Username" value={username} minLength={3} maxLength={20} onChange={(e) => setUsername(e.target.value)} />
        <Button type="submit" className="w-full" disabled={username.length < 3}>Continue</Button>
      </form>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </main>
  );
}
