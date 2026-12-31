import type { Metadata } from "next";
import { Suspense } from "react";
import { Flight } from "@/components/flight/flight";
import { BackToHash } from "@/components/site/back-to-hash";
import { Messages } from "@/messages/client/provider";
import { HTML_LANG, LANGS } from "@/messages/lang";
import { getLang, getMessages } from "@/messages/server";
import { htmlClass, icons, shareImage } from "../root";
import "../globals.css";

export { viewport } from "../root";

/** Both languages are built ahead; next.config.ts picks one by the student's cookie. */
export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));

export async function generateMetadata(): Promise<Metadata> {
  const { site } = await getMessages();
  return {
    metadataBase: new URL("https://www.ufuqly.xyz"),
    title: site.name,
    description: site.description,
    icons,
    manifest: "/site.webmanifest",
    openGraph: { siteName: site.name, type: "website", images: shareImage },
    twitter: { card: "summary_large_image" },
  };
}

export default async function RootLayout({ children }: LayoutProps<"/[lang]">) {
  const lang = await getLang();
  return (
    <html lang={HTML_LANG[lang]} className={htmlClass}>
      <body className="min-h-full">
        <Messages lang={lang}>{children}</Messages>
        <Flight />
        <Suspense>
          <BackToHash />
        </Suspense>
      </body>
    </html>
  );
}
