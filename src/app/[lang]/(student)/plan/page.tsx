import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { HoldingPage } from "@/components/holding-page";
import { currentUserId, supabaseServer } from "@/lib/supabase/server";
import { getMessages } from "@/messages/server";


export async function generateMetadata(): Promise<Metadata> {
  const messages = await getMessages();
  const t = messages.plan;
  return { title: `${t.title} | ${messages.site.name}`, robots: { index: false } };
}

/** Where "Your plan" in the menu goes: this student's own plan, or the chat when there is no session yet. */
export default async function PlanIndex() {
  const messages = await getMessages();
  const t = messages.plan;
  return (
    <Suspense fallback={<HoldingPage busy title={t.title} text={t.loading} />}>
      <ToPlan />
    </Suspense>
  );
}

async function ToPlan(): Promise<never> {
  const student = await currentUserId(await supabaseServer());
  redirect(student ? `/plan/${student}` : "/start");
}
