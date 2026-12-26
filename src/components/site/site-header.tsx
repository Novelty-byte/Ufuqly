import Image from "next/image";
import { Link } from "@/components/flight/link";
import { Suspense } from "react";
import { getMessages } from "@/messages/server";
import { AsciiWave } from "./ascii-wave";
import { CurrentNavLinks, NavLinks } from "./nav-links";
import { SiteMenu } from "./site-menu";
import { Wordmark } from "./wordmark";


/**
 * The bar at the top of every page: warm off-white, so it stands apart from the landing page's blue and the app's
 * pale sky. Split around the logo on a laptop. Its height is --site-header in globals.css, which the chat window
 * starts under.
 */
export async function SiteHeader({ landing = false }: { landing?: boolean }) {
  const messages = await getMessages();
  const t = messages.nav;
  return (
    <header className="site-header">
      {/* not the same id on both: the page left behind stays in the document */}
      <a href={landing ? "#landing" : "#page"} className="skip-link">
        {t.skip}
      </a>
      <div className="site-bar">
        <nav aria-label={t.main} className="hidden items-center lg:flex">
          <Suspense fallback={<NavLinks />}>
            <CurrentNavLinks />
          </Suspense>
        </nav>
        <Link href="/" aria-label={t.home} className="site-logo">
          <Wordmark className="h-7 w-auto" />
        </Link>
        <div className="flex items-center justify-end gap-1.5">
          <Link href="/start" aria-label={t.start} className="site-cta">
            <Image src="/favicon.svg" alt="" width={24} height={24} unoptimized />
            <AsciiWave>{t.start}</AsciiWave>
          </Link>
          <SiteMenu />
        </div>
      </div>
    </header>
  );
}
