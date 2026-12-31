"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { CONFIG } from "@/lib/config";

const Icon = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"
    strokeLinejoin="round" aria-hidden="true">{children}</svg>
);

const NAV = [
  { href: "/", name: "Overview", icon: <path d="M13 3 5 13.5h6L10 21l8-10.5h-6z" /> },
  { href: "/trends", name: "Trends", icon: <path d="M5 20v-7M12 20V5M19 20v-10" /> },
  { href: "/energy", name: "Energy", icon: <path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4" /> },
  { href: "/voltage", name: "Voltage", icon: <path d="M3 12h4l3-7 4 14 3-7h4" /> },
  { href: "/spend", name: "Spend", icon: <><rect x="3.5" y="6" width="17" height="13" rx="2.5" /><path d="M3.5 10.5h17M7.5 15h3" /></> },
];

/** Sidebar, header and footer. `isOn` is null until the first data arrives. */
export function Shell({ isOn, updated, status, onSignOut, children }: {
  isOn: boolean | null; updated: string; status: string; onSignOut?: () => void; children: ReactNode;
}) {
  const [navOpen, setNavOpen] = useState(false);
  const path = usePathname();

  useEffect(() => {
    const close = (e: KeyboardEvent) => { if (e.key === "Escape") setNavOpen(false); };
    addEventListener("keydown", close);
    return () => removeEventListener("keydown", close);
  }, []);

  const close = () => setNavOpen(false);
  return (
    <div className={[isOn === false && "state-off", navOpen && "nav-open"].filter(Boolean).join(" ")}>
      <aside className="sidebar" id="sidebar">
        <Link className="logo" href="/" onClick={close}>{CONFIG.brand}</Link>
        <nav className="side-nav" aria-label="Dashboard pages">
          {NAV.map(({ href, name, icon }) => (
            <Link key={href} href={href} className={path === href ? "active" : undefined}
              aria-current={path === href ? "page" : undefined} onClick={close}>
              <Icon>{icon}</Icon>{name}
            </Link>
          ))}
        </nav>
        {onSignOut && <button className="sign-out" type="button" onClick={onSignOut}>Sign out</button>}
      </aside>
      <div className="scrim" onClick={close} />
      <div className="page">
        <header className="topbar">
          <button className="menu-btn" type="button" aria-label="Menu" aria-controls="sidebar" aria-expanded={navOpen}
            onClick={() => setNavOpen(!navOpen)}>
            <Icon><path d="M4 7h16M4 12h16M4 17h16" /></Icon>
          </button>
          {isOn !== null && (
            <div className="status-tag"><div className={`live-dot ${isOn ? "on" : ""}`} />{isOn ? "NEPA on" : "No power"}</div>
          )}
          <div className="header-meta"><strong>{CONFIG.location}</strong><span>{updated}</span></div>
        </header>
        <main className="content">{children}</main>
        <footer className="site-footer">
          <span>{CONFIG.brand} · {CONFIG.location}</span>
          <span>{status}</span>
        </footer>
      </div>
    </div>
  );
}
