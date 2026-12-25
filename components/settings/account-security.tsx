"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function AccountSecurity() {
  const supabase = createClient();
  const [password, setPassword] = useState("");
  const [factorId, setFactorId] = useState<string | null>(null);
  const [enrolling, setEnrolling] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    void createClient().auth.mfa.listFactors().then(({ data }) => setFactorId(data?.totp[0]?.id ?? null));
  }, []);

  async function post(url: string, body: object, done: () => void) {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (res.ok) done();
    else setStatus((await res.json().catch(() => null))?.error ?? "Something went wrong.");
  }



  async function startMfa() {
    // Remove half-finished attempts so enrolling again works.
    const { data: list } = await supabase.auth.mfa.listFactors();
    for (const f of list?.all.filter((f) => f.status === "unverified") ?? []) {
      await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp" });
    if (error) return setStatus(error.message);
    setEnrolling({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  }

  async function verifyMfa(id: string, enable: boolean) {
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: id, code: code.trim() });
    if (error) return setStatus(error.message);
    if (!enable) {
      const { error: removeError } = await supabase.auth.mfa.unenroll({ factorId: id });
      if (removeError) return setStatus(removeError.message);
    }
    setFactorId(enable ? id : null);
    setEnrolling(null);
    setCode("");
    setStatus(enable ? "Two-factor login is on." : "Two-factor login is off.");
  }


  return (
    <section className="space-y-6 text-sm">
      {status && <p role="status" className="text-muted-foreground">{status}</p>}

      <div className="space-y-2">
        <h2 className="font-medium">Two-factor login</h2>
        {enrolling && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- QR data URI from Supabase */}
            <img src={enrolling.qr} alt="QR code for your authenticator app" className="h-40 w-40 bg-white" />
            <p className="break-all">Or enter this key: {enrolling.secret}</p>
          </>
        )}
        {(enrolling || factorId) && (
          <>
            <Input inputMode="numeric" aria-label="Authenticator code" placeholder="6-digit code" value={code} onChange={(e) => setCode(e.target.value)} />
            <Button size="sm" disabled={code.length < 6} onClick={() => void verifyMfa(enrolling?.id ?? factorId!, Boolean(enrolling))}>
              {enrolling ? "Turn on" : "Turn off"}
            </Button>
          </>
        )}
        {!enrolling && !factorId && <Button size="sm" onClick={() => void startMfa()}>Set up</Button>}
      </div>

      <div className="space-y-2">
        <h2 className="font-medium">Your data</h2>
        <a href="/api/account/export" download className="underline">Download my data (JSON)</a>
      </div>

      <div className="space-y-2">
        <h2 className="font-medium">Delete account</h2>
        <Input type="password" autoComplete="current-password" aria-label="Current password" placeholder="Password (Google users: your email)" value={password} onChange={(e) => setPassword(e.target.value)} />
        <p className="text-muted-foreground">Deleting your account removes your messages and files. It cannot be undone.</p>
        <Button
          size="sm"
          variant="destructive"
          disabled={!password || status === "confirm-delete"}
          onClick={() => setStatus("confirm-delete")}
        >
          Delete account
        </Button>
        {status === "confirm-delete" && (
          <Button size="sm" variant="destructive" onClick={() => void post("/api/account/delete", { password }, () => window.location.assign("/login"))}>
            Yes, permanently delete
          </Button>
        )}
      </div>
    </section>
  );
}
