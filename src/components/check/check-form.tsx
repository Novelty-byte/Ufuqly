"use client";

import { ImageUp, LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { cn } from "cn";
import { POST_MAX } from "@/core/check/limits";
import type { Report, Step } from "@/core/check/report";
import { streamCheck, TooMany, toPicture, type CheckInput } from "@/lib/check/browser";
import { useMessages } from "@/messages/client/context";
import { CheckResult } from "./check-result";

/** Shorter than this can't be a post. */
const SHORTEST = 12;

const buttonClass =
  "inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-center font-medium transition-[background-color,scale] duration-(--motion-fast) active:scale-97 disabled:cursor-default sm:w-auto";

export type Progress = { reading: boolean; read: string | null; steps: Step[]; report: Report | null; explanation: string | null };
const START: Progress = { reading: false, read: null, steps: [], report: null, explanation: null };

export function CheckForm() {
  const messages = useMessages();
  const t = messages.check;
  const [text, setText] = useState("");
  const [progress, setProgress] = useState<Progress | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const result = useRef<HTMLDivElement>(null);
  const request = useRef<AbortController>(null);
  useEffect(() => () => request.current?.abort(), []);

  const stop = (message: string) => {
    setProgress(null);
    setError(message);
  };

  async function run(input: () => Promise<CheckInput>, reading: boolean) {
    if (busy) return;
    const { signal } = (request.current = new AbortController());
    setBusy(true);
    setError("");
    setProgress({ ...START, reading });
    requestAnimationFrame(() => result.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
    try {
      await streamCheck(
        await input(),
        (event) => {
          if (event.type === "failed") return stop(t.failed);
          if (event.type === "unreadable") return stop(t.unreadable);
          setProgress((was) => {
            const now = was ?? START;
            if (event.type === "post") return { ...now, reading: false, read: event.text };
            if (event.type === "step") return { ...now, steps: [...now.steps, event.step] };
            if (event.type === "report") return { ...now, report: event.report };
            return { ...now, explanation: event.text };
          });
        },
        signal,
      );
    } catch (e) {
      // the visitor left during the check: on the way back only a result that was already there is left
      if (signal.aborted) setProgress((was) => (was?.report ? was : null));
      else if (e instanceof TooMany) stop(t.tooMany);
      else stop(e instanceof DOMException && e.name !== "NetworkError" ? t.badImage : t.failed);
    } finally {
      setBusy(false);
    }
  }

  function check(post: string) {
    const trimmed = post.trim();
    if (trimmed.length < SHORTEST) {
      setError(trimmed ? t.tooShort : t.empty);
      box.current?.focus();
      return;
    }
    void run(async () => ({ text: trimmed }), false);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    check(text);
  }

  function upload(picked: File | undefined) {
    if (file.current) file.current.value = ""; // the same picture can be picked again
    if (picked) void run(async () => ({ image: await toPicture(picked) }), true);
  }

  return (
    <>
      <form onSubmit={submit} noValidate className="mt-6">
        <label htmlFor="post" className="mb-2 block font-medium">
          {t.label}
        </label>
        <textarea
          ref={box}
          id="post"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={POST_MAX}
          rows={6}
          placeholder={t.placeholder}
          aria-invalid={error !== ""}
          aria-describedby="post-error post-privacy"
          dir="auto"
          className="block field-sizing-content max-h-96 min-h-40 w-full resize-none rounded-card border border-input bg-card px-4 py-3 text-body placeholder:text-muted-foreground focus-visible:border-link focus-visible:outline-2 focus-visible:outline-link"
        />
        <p id="post-error" role="alert" className="mt-2 text-small text-destructive empty:hidden">
          {error}
        </p>

        <p className="mt-4 mb-2 text-label text-muted-foreground">{t.examplesLabel}</p>
        <ul className="grid gap-2 sm:grid-cols-3">
          {t.examples.map((example) => (
            <li key={example.name}>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setText(example.text);
                  check(example.text);
                }}
                className="min-h-11 w-full cursor-pointer rounded-2xl border bg-card px-4 py-2 text-left text-small transition-[border-color,scale] duration-(--motion-fast) hover:border-link active:scale-97 disabled:cursor-default disabled:opacity-60"
              >
                <span className="block font-medium">{example.name}</span>
                <span className="block text-muted-foreground">{t.example}</span>
              </button>
            </li>
          ))}
        </ul>

        <div className="mt-5 grid gap-2 sm:flex">
          <button disabled={busy} className={cn(buttonClass, "bg-primary text-primary-foreground hover:bg-primary/85")}>
            {busy && <LoaderCircle aria-hidden className="size-5 animate-spin" />}
            {busy ? t.checking : t.submit}
          </button>
          <button type="button" disabled={busy} onClick={() => file.current?.click()} className={cn(buttonClass, "bg-secondary hover:bg-foreground/12")}>
            <ImageUp aria-hidden className="size-5" />
            {t.upload}
          </button>
          <input ref={file} type="file" accept="image/*" aria-label={t.upload} tabIndex={-1} className="sr-only" onChange={(e) => upload(e.target.files?.[0])} />
        </div>
        <p id="post-privacy" className="mt-3 text-small text-muted-foreground">
          {t.privacy}
        </p>
      </form>

      <div ref={result} className="scroll-mt-4">
        {progress && <CheckResult progress={progress} />}
        {progress?.report && !busy && (
          <button
            type="button"
            onClick={() => {
              setProgress(null);
              setText("");
              box.current?.focus();
            }}
            className={cn(buttonClass, "mt-5 bg-secondary hover:bg-foreground/12")}
          >
            {t.again}
          </button>
        )}
      </div>
    </>
  );
}
