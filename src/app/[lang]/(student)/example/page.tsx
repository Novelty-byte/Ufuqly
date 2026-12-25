import type { Metadata } from "next";
import { PlanView } from "@/components/plan/plan-view";
import { Scene } from "@/components/site/scene";
import { examplePlan } from "@/lib/plan/example";
import { getMessages } from "@/messages/server";

export async function generateMetadata(): Promise<Metadata> {
  const messages = await getMessages();
  return { title: `${messages.example.title} | ${messages.site.name}`, description: messages.example.text };
}

/** A finished plan for a made-up student: no sign-in, no chat, and nothing is saved. */
export default async function ExamplePage() {
  const plan = await examplePlan();
  return (
    <>
      <Scene of="plan" />
      <PlanView plan={plan} sure={plan.sure} base="/example" own={null} />
    </>
  );
}
