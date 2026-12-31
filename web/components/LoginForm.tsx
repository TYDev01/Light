"use client";

import { useState, type FormEvent } from "react";
import { signIn } from "@/lib/api";
import { CONFIG } from "@/lib/config";
import { SecretInput } from "./ui/SecretInput";

const MESSAGES: Record<string, string> = {
  bad_password: "Wrong password. Try again.",
  too_many: "Too many wrong tries. Wait 15 minutes and try again.",
};

export function LoginForm() {
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || !password) return;
    setBusy(true);
    setMessage("");
    const error = await signIn(password);
    if (!error) return location.replace("/");
    setBusy(false);
    setMessage(MESSAGES[error] ?? "Could not reach the server. Try again.");
  }

  return (
    <main className="login">
      <form className="modal" onSubmit={submit}>
        <h1 className="modal-title">{CONFIG.brand}</h1>
        {/* Lets password managers save this under a name. */}
        <input type="text" name="username" autoComplete="username" value={CONFIG.brand} readOnly hidden />
        <label className="modal-label" htmlFor="password">Password</label>
        <SecretInput name="password" id="password" className="modal-input" autoComplete="current-password" autoFocus
          value={password} onChange={(e) => setPassword(e.target.value)} />
        <div className="modal-err" role="alert">{message}</div>
        <div className="modal-btns"><button className="btn" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button></div>
      </form>
    </main>
  );
}
