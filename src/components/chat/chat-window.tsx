"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ArrowUp } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Facts } from "@/core/chat/facts";
import { takeReopen } from "@/components/site/language";
import { chatStore } from "@/lib/chat/browser";
import { useMessages } from "@/messages/client/context";
import { ChatPanel } from "./chat-panel";

gsap.registerPlugin(useGSAP);


// The launcher's box, as in globals.css (.chat-launcher).
const LAUNCHER = { width: 208, height: 56, radius: 18 };
const PANEL_RADIUS = 28;

type Phase = "closed" | "opening" | "open" | "closing";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Grows the launcher's shape, `width` wide (more while it is a message bar), into the whole panel, gliding to
 * the right on a wide screen. Only the clip and the transform move, so the panel isn't laid out again on each
 * frame. One timeline plays both ways, so closing halfway through opening carries on from there.
 */
function buildMorph(shell: HTMLElement, launcher: HTMLElement | null, width: number, onEnd: (phase: "open" | "closed") => void): gsap.core.Timeline {
  gsap.set(launcher, { width });
  const top = shell.offsetHeight - LAUNCHER.height;
  const side = (shell.offsetWidth - width) / 2;
  // How far the panel is from the launcher's place in the bottom middle: 0 unless it opens at the right.
  const away = (shell.parentElement?.offsetWidth ?? 0) / 2 - (shell.offsetLeft + shell.offsetWidth / 2);
  const shape = { width: 0, height: 0 };
  const draw = () => {
    const radius = LAUNCHER.radius + (PANEL_RADIUS - LAUNCHER.radius) * shape.height;
    shell.style.clipPath = `inset(${top * (1 - shape.height)}px ${side * (1 - shape.width)}px 0px round ${radius}px)`;
  };
  const parts = shell.querySelectorAll("[data-rise]");
  const end = (phase: "open" | "closed") => () => {
    // The new phase's styles have to be in place before the inline ones go, or the whole panel would flash.
    flushSync(() => onEnd(phase));
    shell.style.clipPath = "";
    gsap.set([launcher, ...parts], { clearProps: "all" });
    gsap.set(shell, { clearProps: "transform" });
  };
  draw();
  return gsap
    .timeline({ paused: true, onUpdate: draw, onComplete: end("open"), onReverseComplete: end("closed") })
    .fromTo(shell, { x: away }, { x: 0, duration: 0.6, ease: "power3.out" }, 0)
    .to(shape, { width: 1, duration: 0.42, ease: "power3.out" }, 0)
    .to(shape, { height: 1, duration: 0.6, ease: "expo.out" }, 0.04)
    .fromTo(launcher, { opacity: 1 }, { opacity: 0, duration: 0.16, ease: "none" }, 0)
    .fromTo(
      parts,
      { opacity: 0, y: 18 },
      { opacity: 1, y: 0, duration: 0.4, ease: "power2.out", stagger: { each: 0.05, from: "end" } },
      0.12,
    );
}

/**
 * The floating chat window (UFUQLY_BUILD_NOTES.md section 5, "Chat window"). The launcher and the panel
 * are one element: closed, it is clipped down to the launcher's shape in the bottom middle. On a laptop or a
 * larger screen it glides from there into the right third, under the page's header, and the page moves into the
 * rest. Under a mouse the launcher widens into a message bar, and narrows again when the mouse leaves
 * (globals.css). Only a click, a tap or the keyboard opens the chat, and only the close button or Esc closes it.
 */
export function ChatWindow({ planFacts }: { /** On the plan page: the saved profile, so the chat can change it. */ planFacts?: Facts }) {
  const messages = useMessages();
  const t = messages.chat.window;
  const [phase, setPhase] = useState<Phase>("closed");
  const isOpen = phase === "opening" || phase === "open";
  const panelId = useId();
  const shell = useRef<HTMLDivElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const morph = useRef<gsap.core.Timeline | null>(null);
  const wasOpen = useRef(false);
  /** The launcher's width when the chat was opened: wider if it was a message bar. */
  const openedFrom = useRef(LAUNCHER.width);

  const open = useCallback(() => {
    openedFrom.current = launcher.current?.offsetWidth ?? LAUNCHER.width;
    setPhase(reducedMotion() ? "open" : "opening");
  }, []);
  const close = useCallback(() => setPhase(reducedMotion() ? "closed" : "closing"), []);

  // Back open after the language was changed from inside it.
  useEffect(() => {
    if (takeReopen()) queueMicrotask(() => setPhase("open"));
  }, []);

  useGSAP(
    () => {
      if (!shell.current || (phase !== "opening" && phase !== "closing")) return;
      if (!morph.current) {
        const width = phase === "opening" ? openedFrom.current : LAUNCHER.width;
        morph.current = buildMorph(shell.current, launcher.current, width, (end) => {
          morph.current = null; // measured again next time: the screen may have turned
          setPhase(end);
        });
        if (phase === "closing") morph.current.progress(1, true);
      }
      if (phase === "opening") morph.current.timeScale(1).play();
      else morph.current.timeScale(1.5).reverse();
    },
    { dependencies: [phase], scope: shell },
  );
  useEffect(
    () => () => {
      morph.current = null;
    },
    [],
  );

  useEffect(() => {
    if (planFacts) chatStore.openPlan(planFacts);
  }, [planFacts]);

  // Focus follows the window: the text box when it opens, back to the launcher when it closes.
  useEffect(() => {
    if (isOpen) input.current?.focus({ preventScroll: true });
    else if (wasOpen.current) launcher.current?.focus({ preventScroll: true });
    wasOpen.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.isComposing) close();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, close]);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-2 z-50 flex justify-center sm:bottom-5">
      <div ref={shell} data-phase={phase} className="chat-shell pointer-events-auto relative text-foreground">
        <section id={panelId} role="dialog" aria-label={t.launcher} inert={!isOpen} className="flex size-full flex-col">
          <ChatPanel inputRef={input} onClose={close} />
        </section>
        <button
          ref={launcher}
          type="button"
          inert={isOpen}
          aria-expanded={isOpen}
          aria-controls={panelId}
          aria-label={t.launcher}
          onClick={open}
          className="chat-launcher dark absolute inset-x-0 bottom-0 mx-auto cursor-pointer font-medium text-foreground"
        >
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
        </button>
      </div>
    </div>
  );
}
