"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { messages } from "@/messages/en";
import { Glitch } from "./glitch";

const t = messages.nav;
const LINKS = [
  ["/plan", t.plan],
  ["/compete", t.compete],
  ["/check", t.check],
] as const;

/** The bar's links on a laptop; the page you are on, or are inside of, has the horizon under its name. */
export function NavLinks({ path }: { path?: string }) {
  return LINKS.map(([href, label]) => (
    <Link key={href} href={href} aria-current={path === href || path?.startsWith(`${href}/`) ? "page" : undefined} className="site-link">
      <Glitch>{label}</Glitch>
    </Link>
  ));
}

export function CurrentNavLinks() {
  return <NavLinks path={usePathname()} />;
}
