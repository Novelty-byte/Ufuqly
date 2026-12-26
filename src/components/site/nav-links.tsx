"use client";

import { Link } from "@/components/flight/link";
import { usePathname } from "next/navigation";
import { useMessages } from "@/messages/client/context";
import { AsciiWave } from "./ascii-wave";

/** The bar's links on a laptop; the page you are on, or are inside of, has the horizon under its name. */
export function NavLinks({ path }: { path?: string }) {
  const messages = useMessages();
  const t = messages.nav;
  const LINKS = [
    ["/plan", t.plan],
    ["/saved", t.saved],
    ["/compete", t.compete],
    ["/check", t.check],
  ] as const;
  return LINKS.map(([href, label]) => (
    <Link key={href} href={href} aria-label={label} aria-current={path === href || path?.startsWith(`${href}/`) ? "page" : undefined} className="site-link">
      <AsciiWave>{label}</AsciiWave>
    </Link>
  ));
}

export function CurrentNavLinks() {
  return <NavLinks path={usePathname()} />;
}
