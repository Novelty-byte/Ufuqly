import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { signOut } from "@/app/admin/actions";
import { CurrentTabs, Tabs } from "@/components/admin/tabs";
import { linkClass } from "@/components/admin/ui";
import { messages } from "@/messages/en";

const t = messages.admin;

export const metadata: Metadata = { title: t.title, robots: { index: false } };

// The frame only. Layouts don't run again on every page, so each page makes its own admin check. No chat here.
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-3 pb-16 sm:px-6 sm:pt-5">
      <header>
        <div className="mb-2 flex items-center justify-between gap-4">
          <p className="font-heading text-lead">{t.title}</p>
          <form action={signOut}>
            <button className={`${linkClass} cursor-pointer`}>{t.signOut}</button>
          </form>
        </div>
        <Suspense fallback={<Tabs />}>
          <CurrentTabs />
        </Suspense>
      </header>
      <main className="pt-6">{children}</main>
    </div>
  );
}
