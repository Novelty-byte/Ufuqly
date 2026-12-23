import Link from "next/link";
import { cn } from "cn";
import { messages } from "@/messages/en";
import { Glitch } from "./glitch";
import { SiteMenu } from "./site-menu";
import { Wordmark } from "./wordmark";

const t = messages.nav;
const linkClass = "inline-flex min-h-11 items-center rounded-full px-3.5 text-small font-medium transition-colors duration-(--motion-fast) hover:bg-foreground/8";

/**
 * The bar at the top of every student page: a floating rounded nav, split around the logo on a laptop.
 * Its height is --site-header in globals.css, which the chat window starts under.
 */
export function SiteHeader({ dark = false }: { dark?: boolean }) {
  return (
    <header className={cn("site-header", dark && "dark")}>
      {/* not the same id on both: the page left behind stays in the document */}
      <a href={dark ? "#landing" : "#page"} className="skip-link">
        {t.skip}
      </a>
      <div className="site-bar">
        <nav aria-label={t.main} className="hidden items-center lg:flex">
          <Link href="/plan" className={linkClass}>
            <Glitch>{t.plan}</Glitch>
          </Link>
          <Link href="/compete" className={linkClass}>
            <Glitch>{t.compete}</Glitch>
          </Link>
          <Link href="/check" className={linkClass}>
            <Glitch>{t.check}</Glitch>
          </Link>
        </nav>
        <Link href="/" aria-label={t.home} className="site-logo">
          <Wordmark className="h-7 w-auto" />
        </Link>
        <div className="flex items-center justify-end gap-1.5">
          <Link href="/start" className="hidden min-h-10 items-center rounded-full bg-primary px-4 text-small font-medium text-primary-foreground transition-colors duration-(--motion-fast) hover:bg-primary/85 sm:inline-flex">
            <Glitch>{t.start}</Glitch>
          </Link>
          <SiteMenu />
        </div>
      </div>
    </header>
  );
}
