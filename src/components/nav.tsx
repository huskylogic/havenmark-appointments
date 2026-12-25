"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", label: "Bookings" },
  { href: "/services", label: "Services and questions" },
  { href: "/hours", label: "Working hours" },
  { href: "/integrations", label: "Integrations" },
  { href: "/settings", label: "Settings" },
];
export default function Nav() {
  const path = usePathname();
  return (
    <nav className="nav" aria-label="Main">
      {ITEMS.map((i) => {
        const on = i.href === "/" ? path === "/" || path === "/add" : path.startsWith(i.href);
        return (
          <Link key={i.href} href={i.href} className={on ? "on" : undefined} aria-current={on ? "page" : undefined}>
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}
