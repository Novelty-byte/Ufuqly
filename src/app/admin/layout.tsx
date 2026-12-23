import type { Metadata } from "next";
import { messages } from "@/messages/en";
import { htmlClass, icons } from "../root";
import "../globals.css";

export { viewport } from "../root";

export const metadata: Metadata = { title: messages.site.name, icons, manifest: "/site.webmanifest" };

/** The admin's own root layout: these pages are always in English. */
export default function AdminRootLayout({ children }: LayoutProps<"/admin">) {
  return (
    <html lang="en" className={htmlClass}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
