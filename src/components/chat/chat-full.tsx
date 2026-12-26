"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { useMessages } from "@/messages/client/context";
import { ChatPanel } from "./chat-panel";

/** The chat as a page of its own (/start). It is the same conversation as in the floating window. */
export function ChatFull() {
  const messages = useMessages();
  const input = useRef<HTMLTextAreaElement>(null);
  const chat = useRef<HTMLElement>(null);
  // The mark that this page is on show (globals.css). It comes with the page; when Next hides the page, this effect ends.
  useLayoutEffect(() => {
    const page = chat.current?.closest(".chat-page");
    page?.setAttribute("data-here", "");
    return () => page?.removeAttribute("data-here");
  }, []);
  useEffect(() => {
    // Not on a phone: the keyboard would cover half of the first question.
    if (window.matchMedia("(pointer: fine)").matches) input.current?.focus({ preventScroll: true });
  }, []);
  return (
    <section ref={chat} aria-label={messages.chat.window.launcher} className="chat-full text-foreground">
      <ChatPanel inputRef={input} />
    </section>
  );
}
