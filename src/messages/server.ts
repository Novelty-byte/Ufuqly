// The language of the page being rendered, from the [lang] part of its route.
import { notFound } from "next/navigation";
import { lang } from "next/root-params";
import { messagesFor } from "./all";
import { isLang, type Lang } from "./lang";

export async function getLang(): Promise<Lang> {
  const value = await lang();
  if (!isLang(value)) notFound();
  return value;
}

export const getMessages = async () => messagesFor(await getLang());
