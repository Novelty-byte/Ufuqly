"use client";

import { ArrowUp } from "lucide-react";
import Image from "next/image";
import { Link } from "@/components/flight/link";
import { useMessages } from "@/messages/client/context";

/** The launcher's two faces: its label, and the message bar it becomes under a mouse (globals.css). */
export function LauncherFaces() {
  const t = useMessages().chat.window;
  return (
    <>
      <span className="chat-label flex items-center gap-2.5">
        <Image src="/favicon.svg" alt="" width={36} height={36} unoptimized className="rounded-[0.625rem]" />
        <span className="text-left leading-tight">
          <span className="block">{t.launcher}</span>
          <span className="block text-[0.75rem] font-normal text-foreground/80">{t.launcherHint}</span>
        </span>
      </span>
      <span aria-hidden className="chat-bar flex items-center">
        <span className="grow text-left font-normal text-foreground/85">{t.placeholder}</span>
        <span className="grid size-10 place-items-center rounded-full bg-primary text-primary-foreground">
          <ArrowUp className="size-5" />
        </span>
      </span>
    </>
  );
}

/** The landing page's launcher: it looks like the chat window's, and leads to the full chat page. */
export function ChatLauncher() {
  const t = useMessages().chat.window;
  return (
    <div className="chat-dock pointer-events-none fixed inset-x-0 bottom-2 z-50 flex justify-center sm:bottom-5">
      <Link href="/start" aria-label={t.launcher} className="chat-launcher dark pointer-events-auto font-medium text-foreground">
        <LauncherFaces />
      </Link>
    </div>
  );
}
