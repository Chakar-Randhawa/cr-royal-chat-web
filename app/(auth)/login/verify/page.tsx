"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function VerifyPage() {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");

  async function verify() {
    const supabase = createClient();
    const { data } = await supabase.auth.mfa.listFactors();
    const factorId = data?.totp[0]?.id;
    if (!factorId) return window.location.assign("/dashboard");
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
    if (error) setError("That code did not work.");
    else window.location.assign("/dashboard");
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-3 px-4">
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void verify(); }}>
        <label className="block space-y-2 text-sm">
          Enter the code from your authenticator app
          <Input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} />
        </label>
        <Button type="submit" className="w-full" disabled={code.length < 6}>Verify</Button>
      </form>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </main>
  );
}
