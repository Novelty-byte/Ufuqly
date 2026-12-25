import type { Metadata } from "next";
import { Suspense } from "react";
import { HoldingPage } from "@/components/holding-page";
import { SavedView } from "@/components/saved/saved-view";
import { Scene } from "@/components/site/scene";
import { karachiToday } from "@/core/dates";
import { loadSavedPage } from "@/lib/saved/page-data";
import { currentUserId, supabaseServer } from "@/lib/supabase/server";
import { getMessages } from "@/messages/server";

export async function generateMetadata(): Promise<Metadata> {
  const messages = await getMessages();
  return { title: `${messages.saved.title} | ${messages.site.name}`, robots: { index: false } };
}

export default async function SavedItemsPage() {
  const messages = await getMessages();
  const t = messages.saved;
  return (
    <>
      <Scene of="saved" />
      <Suspense fallback={<HoldingPage busy title={t.title} text={t.loading} />}>
        <Saved />
      </Suspense>
    </>
  );
}

/** Works without a plan too: a visitor may have saved only competitions. */
async function Saved() {
  const db = await supabaseServer();
  const today = karachiToday();
  return <SavedView page={await loadSavedPage(db, await currentUserId(db), today)} today={today} />;
}
