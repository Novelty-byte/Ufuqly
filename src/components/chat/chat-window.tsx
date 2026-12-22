"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { MessageCircleMore } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState, type PointerEvent } from "react";
import { flushSync } from "react-dom";
import { messages } from "@/messages/en";
import { ChatPanel } from "./chat-panel";

gsap.registerPlugin(useGSAP);

const t = messages.chat.window;

/** Passing over the launcher shouldn't open it: the mouse has to rest on it this long. */
const HOVER_INTENT_MS = 150;
// The launcher's box, as in globals.css (.chat-launcher).
const LAUNCHER = { width: 208, height: 56, radius: 18 };
const PANEL_RADIUS = 28;

type Phase = "closed" | "opening" | "open" | "closing";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Grows the launcher's shape into the whole panel. Only the clip moves, so nothing is laid out again on
 * each frame. One timeline plays both ways, so closing halfway through opening carries on from there.
 */
function buildMorph(shell: HTMLElement, launcher: HTMLElement | null, onEnd: (phase: "open" | "closed") => void): gsap.core.Timeline {
  const top = shell.offsetHeight - LAUNCHER.height;
  const side = (shell.offsetWidth - LAUNCHER.width) / 2;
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
  };
  draw();
  return gsap
    .timeline({ paused: true, onUpdate: draw, onComplete: end("open"), onReverseComplete: end("closed") })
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
 * are one element: closed, it is clipped down to the launcher's shape.
 */
export function ChatWindow({ defaultOpen = false }: { defaultOpen?: boolean }) {
  const [phase, setPhase] = useState<Phase>(defaultOpen ? "open" : "closed");
  const isOpen = phase === "opening" || phase === "open";
  const panelId = useId();
  const shell = useRef<HTMLDivElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const morph = useRef<gsap.core.Timeline | null>(null);
  const wasOpen = useRef(false);
  const hoverTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Where the mouse is while it's over the window. */
  const mouse = useRef<{ x: number; y: number } | null>(null);
  /** The window closed under the mouse: hovering counts again once the mouse has left the launcher. */
  const mustLeave = useRef(false);

  const cancelHover = useCallback(() => {
    clearTimeout(hoverTimer.current);
    hoverTimer.current = undefined;
  }, []);
  const open = useCallback(() => {
    cancelHover();
    setPhase(reducedMotion() ? "open" : "opening");
  }, [cancelHover]);
  const close = useCallback(() => {
    const at = mouse.current;
    const box = launcher.current?.getBoundingClientRect();
    mustLeave.current = !!at && !!box && at.x >= box.left && at.x <= box.right && at.y >= box.top && at.y <= box.bottom;
    setPhase(reducedMotion() ? "closed" : "closing");
  }, []);

  useGSAP(
    () => {
      if (!shell.current || (phase !== "opening" && phase !== "closing")) return;
      if (!morph.current) {
        morph.current = buildMorph(shell.current, launcher.current, (end) => {
          if (end === "closed") morph.current = null; // measured again next time: the screen may have turned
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
      cancelHover();
    },
    [cancelHover],
  );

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

  function onShellMove(e: PointerEvent) {
    if (e.pointerType === "mouse") mouse.current = { x: e.clientX, y: e.clientY };
  }
  function onShellLeave() {
    mouse.current = null;
  }
  function onLauncherMove(e: PointerEvent) {
    if (e.pointerType !== "mouse" || phase !== "closed" || mustLeave.current || hoverTimer.current) return;
    hoverTimer.current = setTimeout(open, HOVER_INTENT_MS);
  }
  function onLauncherLeave() {
    mustLeave.current = false;
    cancelHover();
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-2 z-50 flex justify-center sm:bottom-5">
      <div
        ref={shell}
        data-phase={phase}
        onPointerMove={onShellMove}
        onPointerLeave={onShellLeave}
        className="chat-shell dark pointer-events-auto relative text-foreground"
      >
        <section id={panelId} role="dialog" aria-label={t.launcher} inert={!isOpen} className="flex size-full flex-col">
          <ChatPanel inputRef={input} onClose={close} />
        </section>
        <button
          ref={launcher}
          type="button"
          inert={isOpen}
          aria-expanded={isOpen}
          aria-controls={panelId}
          onClick={open}
          onPointerMove={onLauncherMove}
          onPointerLeave={onLauncherLeave}
          className="chat-launcher absolute bottom-0 left-1/2 flex -translate-x-1/2 cursor-pointer items-center justify-center gap-2.5 font-medium"
        >
          <MessageCircleMore aria-hidden className="chat-icon size-6 text-horizon" />
          {t.launcher}
        </button>
      </div>
    </div>
  );
}
