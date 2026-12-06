"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", label: "Início" },
  { href: "/leads", label: "Leads" },
  { href: "/lote", label: "Lote" },
  { href: "/dna", label: "DNA" },
] as const;

function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

const base = "rounded-md px-3 py-1.5 text-sm font-medium";

export function NavLinks() {
  const pathname = usePathname();
  return (
    <ul className="flex items-center gap-1">
      {ITEMS.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`${base} block ${
                active
                  ? "bg-accent-soft text-accent-strong"
                  : "text-muted hover:bg-sunken hover:text-ink"
              }`}
            >
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Static markup shown while the pathname resolves (same links, no active state). */
export function NavFallback() {
  return (
    <ul className="flex items-center gap-1">
      {ITEMS.map((item) => (
        <li key={item.href} className={`${base} text-muted`}>
          {item.label}
        </li>
      ))}
    </ul>
  );
}
