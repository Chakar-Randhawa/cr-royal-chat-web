"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function RegisterForm() {
  const [form, setForm] = useState({ username: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value });

  async function submit() {
    setBusy(true);
    setError("");
    const res = await fetch("/api/auth/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) }).catch(() => null);
    if (res?.ok) {
      if (!(await res.json()).confirmEmail) return window.location.assign("/dashboard/chat");
      return setSent(true); // the button stays disabled: one email per submit
    }
    setError((await res?.json().catch(() => null))?.message ?? "Something went wrong. Please try again.");
    setBusy(false);
  }

  if (sent) {
    return <p role="status" className="text-center text-sm">Check your email and open the confirmation link in this same browser.</p>;
  }

  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <Input aria-label="Username" placeholder="Username" autoComplete="username" required minLength={3} maxLength={20} pattern="[a-zA-Z0-9_]+" value={form.username} onChange={set("username")} />
      <Input type="email" aria-label="Email" placeholder="Email" autoComplete="email" required value={form.email} onChange={set("email")} />
      <Input type="password" aria-label="Password" placeholder="Password (8+ characters)" autoComplete="new-password" required minLength={8} maxLength={72} value={form.password} onChange={set("password")} />
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" className="w-full" disabled={busy}>Create account</Button>
      <p className="text-center text-sm text-muted-foreground">Already have an account? <Link href="/login" className="underline">Log in</Link></p>
    </form>
  );
}
