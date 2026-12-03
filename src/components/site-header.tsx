"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";

const NAV = [
  { href: "/check", label: "Route Check" },
  { href: "/compare", label: "Compare" },
  { href: "/area", label: "Area Scan" },
  { href: "/report", label: "Report" },
  { href: "/method", label: "Method & Limits" },
];

export function SiteHeader() {
  const pathname = usePathname();
  return (
    <header className="no-print sticky top-0 z-40 border-b border-border/70 bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
        <Link href="/" className="group flex items-center gap-2.5" aria-label="Ghost Shafts home">
          <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
            <circle
              cx="13"
              cy="13"
              r="11.5"
              fill="none"
              stroke="#f5b841"
              strokeWidth="1.5"
              strokeDasharray="3 2.5"
              opacity="0.8"
            />
            <circle cx="13" cy="13" r="4" fill="#f5b841" />
          </svg>
          <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap">Ghost Shafts</span>
        </Link>
        <nav aria-label="Main" className="flex gap-1 overflow-x-auto text-sm">
          {NAV.map((item) => {
            const active = pathname === item.href || pathname.startsWith(item.href + "/");
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className="relative whitespace-nowrap rounded-md px-2 py-1.5 text-muted-foreground transition-colors hover:text-foreground sm:px-3"
              >
                {active && (
                  <motion.span
                    layoutId="nav-pill"
                    className="absolute inset-0 rounded-md bg-secondary"
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  />
                )}
                <span className={`relative ${active ? "text-foreground" : ""}`}>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
