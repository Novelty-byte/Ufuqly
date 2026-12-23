import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { HoldingPage } from "@/components/holding-page";
import { currentUserId, supabaseServer } from "@/lib/supabase/server";
import { messages } from "@/messages/en";

const t = messages.plan;

export const metadata: Metadata = { title: `${t.title} | ${messages.site.name}`, robots: { index: false } };

/** Where "Your plan" in the menu goes: this student's own plan, or the chat when there is no session yet. */
export default function PlanIndex() {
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
