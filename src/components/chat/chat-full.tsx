"use client";

import { useEffect, useRef } from "react";
import { useMessages } from "@/messages/client/context";
import { ChatPanel } from "./chat-panel";

/** The chat as a page of its own (/start). It is the same conversation as in the floating window. */
export function ChatFull() {
  const messages = useMessages();
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    // Not on a phone: the keyboard would cover half of the first question.
    if (window.matchMedia("(pointer: fine)").matches) input.current?.focus({ preventScroll: true });
  }, []);
  return (
    <section aria-label={messages.chat.window.launcher} className="chat-full text-foreground">
      <ChatPanel inputRef={input} />
    </section>
  );
}
