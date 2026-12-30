"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CONFIG } from "@/lib/config";

const Icon = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"
    strokeLinejoin="round" aria-hidden="true">{children}</svg>
);

const NAV = [
  { id: "overview", name: "Overview", icon: <path d="M13 3 5 13.5h6L10 21l8-10.5h-6z" /> },
  { id: "trends", name: "Trends", icon: <path d="M5 20v-7M12 20V5M19 20v-10" /> },
  { id: "hours", name: "By hour", icon: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></> },
  { id: "energy", name: "Energy", icon: <path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4" /> },
  { id: "voltage", name: "Voltage", icon: <path d="M3 12h4l3-7 4 14 3-7h4" /> },
  { id: "spend", name: "Spend", icon: <><rect x="3.5" y="6" width="17" height="13" rx="2.5" /><path d="M3.5 10.5h17M7.5 15h3" /></> },
  { id: "events", name: "Events", icon: <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" /> },
];

/** Follows the page as it scrolls. Returns the section in view and a way to jump to one. */
function useSectionInView() {
  const [active, setActive] = useState(NAV[0].id);
  const pausedUntil = useRef(0);
  useEffect(() => {
    const follow = () => {
      if (Date.now() < pausedUntil.current) return;
      const sections = NAV.map((n) => document.getElementById(n.id)).filter((el) => el !== null);
      if (!sections.length) return;
      const atEnd = scrollY > 0 && innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
      const current = atEnd ? sections.at(-1) : sections.findLast((el) => el.getBoundingClientRect().top <= 140);
      setActive((current ?? sections[0]).id);
    };
    addEventListener("scroll", follow, { passive: true });
    return () => removeEventListener("scroll", follow);
  }, []);
  const jump = (id: string) => {
    pausedUntil.current = Date.now() + 900; // let the smooth scroll finish before following it
    setActive(id);
  };
  return { active, jump };
}

/** Sidebar, header and footer. `isOn` is null until the first data arrives. */
export function Shell({ isOn, updated, status, onSignOut, children }: {
  isOn: boolean | null; updated: string; status: string; onSignOut?: () => void; children: ReactNode;
}) {
  const [navOpen, setNavOpen] = useState(false);
  const { active, jump } = useSectionInView();

  useEffect(() => {
    const close = (e: KeyboardEvent) => { if (e.key === "Escape") setNavOpen(false); };
    addEventListener("keydown", close);
    return () => removeEventListener("keydown", close);
  }, []);

  const go = (id: string) => { jump(id); setNavOpen(false); };
  return (
    <div className={[isOn === false && "state-off", navOpen && "nav-open"].filter(Boolean).join(" ")}>
      <aside className="sidebar" id="sidebar">
        <a className="logo" href="#overview" onClick={() => go("overview")}>{CONFIG.brand}</a>
        <nav className="side-nav" aria-label="Dashboard sections">
          {NAV.map(({ id, name, icon }) => (
            <a key={id} href={`#${id}`} className={active === id ? "active" : undefined}
              aria-current={active === id ? "location" : undefined} onClick={() => go(id)}>
              <Icon>{icon}</Icon>{name}
            </a>
          ))}
        </nav>
        {onSignOut && <button className="sign-out" type="button" onClick={onSignOut}>Sign out</button>}
      </aside>
      <div className="scrim" onClick={() => setNavOpen(false)} />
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
