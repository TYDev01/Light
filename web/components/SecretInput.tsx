"use client";

import { useState, type ComponentProps } from "react";

/** A password or PIN box with an eye button that shows what was typed. */
export function SecretInput({ name, ...input }: Omit<ComponentProps<"input">, "type" | "name"> & { name: string }) {
  const [shown, setShown] = useState(false);
  const action = `${shown ? "Hide" : "Show"} ${name}`;
  return (
    <div className="secret-field">
      <input {...input} type={shown ? "text" : "password"} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
      <button className="secret-eye" type="button" aria-label={action} title={action} onClick={() => setShown(!shown)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"
          strokeLinejoin="round" aria-hidden="true">
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
          <circle cx="12" cy="12" r="3" />
          {shown && <path d="M4 4l16 16" />}
        </svg>
      </button>
    </div>
  );
}
