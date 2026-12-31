"use client";

import { useState, type FormEvent } from "react";
import { signIn } from "@/lib/api";
import { CONFIG } from "@/lib/config";

const MESSAGES: Record<string, string> = {
  bad_password: "Wrong password. Try again.",
  too_many: "Too many wrong tries. Wait 15 minutes and try again.",
};

export function LoginForm() {
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [shown, setShown] = useState(false);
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
        <div className="password-field">
          <input id="password" className="modal-input" type={shown ? "text" : "password"} autoComplete="current-password"
            autoCapitalize="none" autoCorrect="off" spellCheck={false} autoFocus
            value={password} onChange={(e) => setPassword(e.target.value)} />
          <button className="password-eye" type="button" aria-label={shown ? "Hide password" : "Show password"}
            title={shown ? "Hide password" : "Show password"} onClick={() => setShown(!shown)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"
              strokeLinejoin="round" aria-hidden="true">
              <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
              <circle cx="12" cy="12" r="3" />
              {shown && <path d="M4 4l16 16" />}
            </svg>
          </button>
        </div>
        <div className="modal-err" role="alert">{message}</div>
        <div className="modal-btns"><button className="btn" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button></div>
      </form>
    </main>
  );
}
