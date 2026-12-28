"use client";

import { ArrowUp, LoaderCircle, Maximize2, RotateCcw, X } from "lucide-react";
import Image from "next/image";
import { fly } from "@/components/flight/fly";
import { Link } from "@/components/flight/link";
import { GoogleButton } from "@/components/google/google";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type RefObject } from "react";
import { cn } from "cn";
import { MESSAGE_MAX } from "@/core/chat/limits";
import { stepOf } from "@/core/chat/steps";
import type { TurnInput } from "@/core/chat/turn";
import { chatStore } from "@/lib/chat/browser";
import { newSession } from "@/lib/chat/session";
import { useLang, useMessages } from "@/messages/client/context";
import { LanguageChoice } from "@/components/site/language-choice";
import { Chips, SummaryCard } from "./chips";
import { RecordCard } from "./record-card";


/** The night horizon between the conversation and the chips. Its stars are in globals.css (.star-arc). */
function StarArc() {
  const id = useId();
  return (
    <div aria-hidden className="star-arc">
      <svg viewBox="0 0 400 44" preserveAspectRatio="none">
        <defs>
          <linearGradient id={`${id}-sky`}>
            <stop offset="0" stopColor="#7fd3f0" stopOpacity="0" />
            <stop offset="0.12" stopColor="#38a3d1" />
            <stop offset="0.34" stopColor="#1f56b0" />
            <stop offset="0.5" stopColor="#12296b" />
            <stop offset="0.66" stopColor="#1f56b0" />
            <stop offset="0.88" stopColor="#38a3d1" />
            <stop offset="1" stopColor="#7fd3f0" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`${id}-rim`}>
            <stop offset="0.04" stopColor="#7fd3f0" stopOpacity="0" />
            <stop offset="0.5" stopColor="#c9f1ff" />
            <stop offset="0.96" stopColor="#7fd3f0" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M0 42Q200-16 400 42Q200 14 0 42Z" fill={`url(#${id}-sky)`} />
        <path d="M0 42Q200-16 400 42" fill="none" stroke={`url(#${id}-rim)`} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}

/** How far along the six parts of the chat are: the horizon under the header fills up, with the step in words. */
function Steps({ question }: { question: string }) {
  const t = useMessages().chat.window;
  const step = stepOf(question);
  if (!step) return null;
  const of = t.steps.length;
  return (
    <p className="chat-step">
      <span>{t.step(step, of, t.steps[step - 1])}</span>
      <span aria-hidden>{`${step}/${of}`}</span>
      <i aria-hidden style={{ scale: `${step / of} 1` }} />
    </p>
  );
}

/** The inside of the chat: the log, the chips and the text box. The full chat page has no `onClose`. */
export function ChatPanel({ inputRef, onClose }: { inputRef: RefObject<HTMLTextAreaElement | null>; onClose?: () => void }) {
  const messages = useMessages();
  const t = messages.chat.window;
  const router = useRouter();
  const pathname = usePathname();
  const lang = useLang();
  // the server has no saved conversation: it renders the greeting
  const fresh = useMemo(() => newSession(lang, messages), [lang, messages]);
  const session = useSyncExternalStore(chatStore.subscribe, chatStore.get, () => fresh);
  useEffect(() => void chatStore.translate(), []);
  const [text, setText] = useState("");
  const logRef = useRef<HTMLDivElement>(null);
  const { log, question, status } = session;
  const busy = status === "sending" || status === "saving";
  const replies = log.filter((item) => item.role === "ufuqly").length;

  // Bring the newest message to the top of the log, or as near as the log can scroll, and keep it in
  // view when the chips or the phone keyboard take some of the log's height.
  useEffect(() => {
    const box = logRef.current;
    if (!box) return;
    const show = (behavior: ScrollBehavior) => {
      const last = box.querySelector<HTMLElement>("[data-item]:last-of-type");
      if (last) box.scrollTo({ top: last.offsetTop - 20, behavior });
    };
    show(window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
    let height = box.clientHeight;
    const observer = new ResizeObserver(() => {
      if (box.clientHeight !== height) show("auto");
      height = box.clientHeight;
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [log.length, status]);

  async function open(plan: Promise<string | null>) {
    const id = await plan;
    if (!id) return;
    if (pathname !== `/plan/${id}`) return void (fly(`/plan/${id}`) || router.push(`/plan/${id}`));
    // The plan on this page was built again: show it.
    router.refresh();
    onClose?.();
  }
  function send(input: TurnInput, shown: string) {
    if (busy) return;
    // The tapped chip is about to go: keep the keyboard's place. On a phone this would open the keyboard.
    if (window.matchMedia("(pointer: fine)").matches) inputRef.current?.focus();
    void open(chatStore.send(input, shown));
  }
  const answer = (value: string | string[], label: string) => send({ type: "chip", question: question.id, value }, label);
  function submit() {
    const message = text.trim();
    if (!message || busy) return;
    setText("");
    send({ type: "text", text: message }, message);
  }
  function onKeyDown(e: KeyboardEvent) {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    submit();
  }

  return (
    <>
      <header data-rise className="chat-head">
        <Image src="/favicon.svg" alt="" width={36} height={36} unoptimized className="rounded-[0.625rem]" />
        <div className="grow leading-tight">
          <h2 className="text-body">{messages.site.name}</h2>
          <p className="text-label text-muted-foreground">{t.role}</p>
        </div>
        <Steps question={question.id} />
        {onClose && (
          <>
            <Link href="/start" aria-label={t.full} title={t.full} className="chat-tool">
              <Maximize2 aria-hidden className="size-4.5" />
            </Link>
            <button type="button" onClick={onClose} aria-label={t.close} className="chat-tool">
              <X aria-hidden className="size-5" />
            </button>
          </>
        )}
      </header>

      <div ref={logRef} data-rise data-lenis-prevent role="log" aria-label={t.launcher} className="chat-log relative flex min-h-0 grow flex-col gap-5 overflow-y-auto overscroll-contain px-5 pt-5 pb-5 *:shrink-0 *:first:mt-auto">
        {log.map((item, i) =>
          item.role === "student" ? (
            <div key={i} data-item className="chat-item flex justify-end">
              <p className="max-w-[85%] rounded-card rounded-br-md bg-primary px-4 py-2.5 leading-snug wrap-anywhere whitespace-pre-wrap text-primary-foreground">
                <span className="sr-only">{t.you} </span>
                {item.text}
              </p>
            </div>
          ) : (
            <div key={i} data-item className="chat-item chat-reply space-y-3">
              {item.reply && <p className="wrap-anywhere text-foreground/90">{item.reply}</p>}
              {item.records.map((record) => (
                <RecordCard key={record.id} record={record} />
              ))}
              {item.question && <p className="font-medium">{item.question}</p>}
              {question.id === "summary" && i === log.length - 1 && <SummaryCard question={question} disabled={busy} onAnswer={answer} />}
            </div>
          ),
        )}
        {/* offered when the chat opens, until the student has answered something */}
        {!session.state && log.length === 1 && (
          <div data-item className="chat-item">
            <LanguageChoice reopenChat={Boolean(onClose)} />
            {!onClose && <GoogleButton from="start" asLink className="mt-1" />}
          </div>
        )}
        {busy && (
          <div data-item className="chat-item flex items-center gap-3 text-small text-muted-foreground">
            <span aria-hidden className="typing">
              <i />
              <i />
              <i />
            </span>
            <span className={status === "saving" ? "" : "sr-only"}>{status === "saving" ? t.saving : t.typing}</span>
          </div>
        )}
        {(status === "turn_failed" || status === "turn_limited" || status === "save_failed") && (
          <div data-item role="alert" className="chat-item rounded-card border border-destructive/60 bg-card p-4 text-small">
            <p>{status === "save_failed" ? t.saveError : status === "turn_limited" ? t.limited : t.error}</p>
            {status === "turn_failed" && (
              <button type="button" onClick={() => void open(chatStore.retry())} className="mt-1 inline-flex min-h-11 cursor-pointer items-center gap-2 font-medium text-link underline decoration-link/40 hover:decoration-link">
                <RotateCcw aria-hidden className="size-4" />
                {t.retry}
              </button>
            )}
          </div>
        )}
      </div>

      <div data-rise className="shrink-0">
        <StarArc key={replies} />
        <div data-lenis-prevent data-question={question.id} className="max-h-[32dvh] overflow-y-auto overscroll-contain px-4 pt-1">
          <Chips key={`${replies}-${question.id}`} question={question} disabled={busy} onAnswer={answer} />
        </div>
        <div className="chat-compose flex items-end gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <textarea
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
            rows={1}
            maxLength={MESSAGE_MAX}
            enterKeyHint="send"
            aria-label={t.placeholder}
            placeholder={t.placeholder}
            className="field-sizing-content max-h-28 min-h-11 grow resize-none rounded-xl border border-input bg-secondary px-4 py-2.5 leading-snug placeholder:text-foreground/80"
          />
          <button
            type="button"
            onClick={submit}
            disabled={busy || !text.trim()}
            aria-label={t.send}
            className="relative grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-primary text-primary-foreground transition-[background-color,opacity,scale] duration-(--motion-fast) hover:bg-primary/85 active:scale-95 disabled:cursor-default disabled:opacity-45"
          >
            <ArrowUp aria-hidden className={cn("swap-icon size-5", busy && "swap-out")} />
            <LoaderCircle aria-hidden className={cn("swap-icon size-5", busy ? "animate-spin" : "swap-out")} />
          </button>
        </div>
      </div>
    </>
  );
}
