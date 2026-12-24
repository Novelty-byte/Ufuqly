"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * A link to a place on the same page (`<a href="#dates">`) leaves an entry in the browser's history that Next doesn't
 * know. Going back to it from another page changed the address and left that other page on the screen.
 */
export function BackToHash() {
  const router = useRouter();
  const shown = usePathname();
  useEffect(() => {
    const back = (e: PopStateEvent) => {
      if (!e.state && location.pathname !== shown) router.replace(location.pathname + location.search + location.hash);
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, [router, shown]);
  return null;
}
