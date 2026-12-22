import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { HoldingPage } from "@/components/holding-page";
import { currentUserId, supabaseServer } from "@/lib/supabase/server";
import { messages } from "@/messages/en";

const t = messages.plan;

export const metadata: Metadata = { title: `${t.title} | ${messages.site.name}`, robots: { index: false } };

const linkClass = "inline-flex min-h-11 items-center font-medium text-link underline";

// Shows that the profile is saved. Phase 4 builds the plan here.
export default function PlanPage({ params }: PageProps<"/plan/[id]">) {
  return (
    <Suspense fallback={<HoldingPage title={t.title} text={t.loading} />}>
      <SavedProfile params={params} />
    </Suspense>
  );
}

async function SavedProfile({ params }: Pick<PageProps<"/plan/[id]">, "params">) {
  const { id } = await params;
  const db = await supabaseServer();
  // The id is the student's own: nobody else's profile opens, whatever the address says.
  if ((await currentUserId(db)) === id) {
    const { data, error } = await db.from("profiles").select("id").eq("id", id).maybeSingle();
    if (error) throw new Error(`profiles: ${error.code}`);
    if (data) {
      return (
        <HoldingPage title={t.saved} text={t.savedText}>
          <Link href="/start" className={linkClass}>
            {t.edit}
          </Link>
        </HoldingPage>
      );
    }
  }
  return (
    <HoldingPage title={t.missing} text={t.missingText}>
      <Link href="/start" className={linkClass}>
        {t.start}
      </Link>
    </HoldingPage>
  );
}
