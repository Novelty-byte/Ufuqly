import type { Metadata } from "next";
import { getMessages } from "@/messages/server";

/**
 * next.config.ts sends every address that no page has here. This draws the 404 itself instead of calling notFound(): Next would
 * then send an empty page for JavaScript to fill, and a slow phone shows nothing for four seconds. So the answer is a 200 with `noindex`,
 * the same as when a page that has already begun calls notFound().
 */
export { default } from "../not-found";

export async function generateMetadata(): Promise<Metadata> {
  const messages = await getMessages();
  return { title: `${messages.lost.title} | ${messages.site.name}`, robots: { index: false } };
}
