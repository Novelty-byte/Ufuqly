import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { HoldingPage } from "@/components/holding-page";
import { LaneView } from "@/components/plan/lane-view";
import { Scene } from "@/components/site/scene";
import { isLaneGroup } from "@/core/plan";
import { examplePlan } from "@/lib/plan/example";
import { getMessages } from "@/messages/server";

type Props = PageProps<"/[lang]/example/[lane]">;

export async function generateMetadata(): Promise<Metadata> {
  const messages = await getMessages();
  return { title: `${messages.example.title} | ${messages.site.name}`, description: messages.example.text, robots: { index: false } };
}

/** One category of the example plan with all its scholarships. */
export default async function ExampleLanePage({ params, searchParams }: Props) {
  const messages = await getMessages();
  return (
    <>
      <Scene of="plan" />
      <Suspense fallback={<HoldingPage busy title={messages.example.title} text={messages.plan.loading} />}>
        <Lane params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Lane({ params, searchParams }: Props) {
  const [{ lane }, { late, free }] = await Promise.all([params, searchParams]);
  if (!isLaneGroup(lane)) notFound();
  return <LaneView plan={await examplePlan()} group={lane} base="/example" todo={null} start={{ late: late === "1", free: free === "1" }} />;
}
