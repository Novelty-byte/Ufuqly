import type { Metadata } from "next";
import { EnglishMessages } from "@/messages/client/en";
import { RomanUrduMessages } from "@/messages/client/ur";
import { HTML_LANG, LANGS } from "@/messages/lang";
import { getLang, getMessages } from "@/messages/server";
import { htmlClass, icons } from "../root";
import "../globals.css";

export { viewport } from "../root";

/** Both languages are built ahead; next.config.ts picks one by the student's cookie. */
export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));

export async function generateMetadata(): Promise<Metadata> {
  const { site } = await getMessages();
  return { title: site.name, description: site.description, icons, manifest: "/site.webmanifest" };
}

export default async function RootLayout({ children }: LayoutProps<"/[lang]">) {
  const lang = await getLang();
  const Messages = lang === "ur" ? RomanUrduMessages : EnglishMessages;
  return (
    <html lang={HTML_LANG[lang]} className={htmlClass}>
      <body className="min-h-full">
        <Messages>{children}</Messages>
      </body>
    </html>
  );
}
