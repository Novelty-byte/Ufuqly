"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";
import { messages } from "@/messages/en";

const t = messages.admin;
const TABS = [
  { href: "/admin", also: "/admin/review", label: t.tabs.review },
  { href: "/admin/records", also: "/admin/records", label: t.tabs.records },
  { href: "/admin/boards", also: "/admin/boards", label: t.tabs.boards },
  { href: "/admin/spot-check", also: "/admin/spot-check", label: t.tabs.spot },
];

export function CurrentTabs() {
  const path = usePathname();
  return <Tabs path={path} />;
}

export function Tabs({ path }: { path?: string }) {
  return (
    <nav aria-label={t.tabsLabel} className="grid grid-cols-4 gap-1 rounded-2xl bg-secondary p-1 sm:inline-grid">
      {TABS.map(({ href, also, label }) => {
        const on = path === href || path?.startsWith(also);
        return (
          <Link
            key={href}
            href={href}
            aria-current={on ? "page" : undefined}
            className={cn("flex min-h-12 items-center justify-center rounded-xl px-1.5 text-center text-small leading-tight font-medium transition-[background-color] duration-(--motion-fast) sm:min-h-11 sm:px-5", on ? "bg-card" : "hover:bg-card/60")}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
