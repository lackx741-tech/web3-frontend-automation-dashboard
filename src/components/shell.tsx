"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

const LINKS = [
  { href: "/", label: "Desk" },
  { href: "/forge", label: "Forge" },
  { href: "/studio", label: "Studio" },
  { href: "/assistant", label: "Assistant" },
  { href: "/clones", label: "Clones" },
  { href: "/reviews", label: "Reviews" },
  { href: "/clients", label: "Clients" },
  { href: "/library", label: "Library" },
  { href: "/pipeline", label: "Pipeline" },
];

export function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [clock, setClock] = useState("");

  useEffect(() => {
    const tick = () => {
      setClock(
        new Intl.DateTimeFormat("en", {
          hour: "2-digit",
          minute: "2-digit",
          month: "short",
          day: "numeric",
        }).format(new Date()),
      );
    };
    tick();
    const id = window.setInterval(tick, 30000);
    return () => window.clearInterval(id);
  }, []);

  const current = LINKS.find((link) => (link.href === "/" ? pathname === "/" : pathname.startsWith(link.href)));

  return (
    <div className="shell">
      <aside className="side">
        <Link href="/" className="brand">
          <div className="brand-mark">{">_"}</div>
          <div>
            <strong>NEXUS</strong>
            <small>skills desk</small>
          </div>
        </Link>
        <nav className="nav">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={link.href === "/" ? (pathname === "/" ? "active" : "") : pathname.startsWith(link.href) ? "active" : ""}
            >
              {link.label}
              {(link.href === "/reviews" || link.href === "/studio") && <span className="dot" />}
            </Link>
          ))}
        </nav>
        <div className="side-foot">
          <p>compile · clone · review — never silent-deploy</p>
        </div>
      </aside>
      <div className="canvas">
        <div className="mobile-nav">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={link.href === "/" ? (pathname === "/" ? "active" : "") : pathname.startsWith(link.href) ? "active" : ""}
            >
              {link.label}
            </Link>
          ))}
        </div>
        <header className="topbar">
          <p className="crumb">~{pathname === "/" ? "" : pathname} $ ./{(current?.label ?? "desk").toLowerCase()}</p>
          <div className="btn-row">
            <span className="pill live">Operator live</span>
            <span className="pill">{clock}</span>
          </div>
        </header>
        {children}
      </div>
    </div>
  );
}
