"use client";

import { LoaderCircle } from "lucide-react";
import { startTransition, useActionState, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { cn } from "cn";
import { approveItem, markRecheck, rejectItem, reviewFind, saveBoard, saveRecord, sendLink, skipItem, spotCheck, type AdminState } from "@/app/admin/actions";
import type { Field, FieldErrors, Kind } from "@/core/admin/record";
import { formatDate } from "@/core/chat/format";
import { messages } from "@/messages/en";
import { buttonClass, danger, inputClass, primary, quiet } from "./ui";

const t = messages.admin;
type FormValues = Record<string, string>;

/** Sent by hand, because React empties a form after its action, and an admin's edits must survive an error. */
function useAdminForm(action: (state: AdminState, form: FormData) => Promise<AdminState>) {
  const [state, dispatch, pending] = useActionState(action, null);
  const form = useRef<HTMLFormElement>(null);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => dispatch(data));
  };
  useEffect(() => form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus(), [state]);
  return { state, pending, props: { ref: form, onSubmit, noValidate: true } };
}

function Problem({ state }: { state: AdminState }) {
  return (
    <p role="alert" className="text-small text-destructive empty:hidden">
      {state && "error" in state ? t.errors[state.error] : ""}
    </p>
  );
}

function Submit({ pending, className, children }: { pending: boolean; className: string; children: ReactNode }) {
  return (
    <button disabled={pending} className={cn(buttonClass, className)}>
      {pending && <LoaderCircle aria-hidden className="size-5 animate-spin" />}
      {children}
    </button>
  );
}

const errorsOf = (state: AdminState): FieldErrors => (state && "error" in state && state.fields) || {};

// ---------- Fields ----------

/** `live`: the live record's values. A field that differs is marked and shows what is live now. */
function Fields({ fields, values, live, errors }: { fields: readonly Field[]; values: FormValues; live?: FormValues | null; errors: FieldErrors }) {
  const coverage = fields.filter((f) => f.name.startsWith("coverage."));
  const field = (f: Field) => <FieldBox key={f.name} field={f} value={values[f.name] ?? ""} live={live?.[f.name]} error={errors[f.name]} />;
  return (
    <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
      {fields.map((f) => {
        if (!f.name.startsWith("coverage.")) return field(f);
        return f === coverage[0] ? (
          <fieldset key="coverage" className="min-w-0 sm:col-span-2">
            <legend className="mb-3 font-medium">{t.coverageLegend}</legend>
            <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3">{coverage.map(field)}</div>
          </fieldset>
        ) : null;
      })}
    </div>
  );
}

function FieldBox({ field, value, live, error }: { field: Field; value: string; live?: string; error?: keyof typeof t.fieldErrors }) {
  const id = useId();
  const changed = live !== undefined && live !== value;
  const notes = [error && `${id}-error`, changed && `${id}-live`].filter(Boolean).join(" ") || undefined;
  const props = { id, name: field.name, defaultValue: value, "aria-invalid": error ? true : undefined, "aria-describedby": notes, className: cn(inputClass, changed && "border-link bg-primary/12") };
  return (
    <div data-changed={changed || undefined} className={cn("min-w-0", (field.type === "url" || field.type === "long") && "sm:col-span-2")}>
      <label htmlFor={id} className="mb-1.5 block text-small font-medium">
        {t.fields[field.name]}
      </label>
      {field.type === "choice" ? (
        <select {...props}>
          {!value && <option value="">{t.pickOne}</option>}
          {field.options?.map((o) => (
            <option key={o} value={o}>
              {t.options[o] ?? o}
            </option>
          ))}
        </select>
      ) : field.type === "long" ? (
        <textarea {...props} rows={4} />
      ) : (
        <input {...props} type={field.type === "date" || field.type === "url" ? field.type : "text"} inputMode={field.type === "number" ? "decimal" : undefined} autoComplete="off" />
      )}
      {changed && (
        <p id={`${id}-live`} className="mt-1.5 text-small break-words text-muted-foreground">
          {t.review.now(field.type === "date" && live ? formatDate(live) : (t.options[live] ?? live))}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-small text-destructive">
          {t.fieldErrors[error]}
        </p>
      )}
    </div>
  );
}

// ---------- Signing in ----------

export function LoginForm() {
  const { state, pending, props } = useAdminForm(sendLink);
  const id = useId();
  if (state && "sent" in state) {
    return (
      <div role="status">
        <p className="font-medium">{t.login.sent}</p>
        <p className="mt-1 text-muted-foreground">{t.login.sentText}</p>
      </div>
    );
  }
  return (
    <form {...props} className="grid w-full max-w-sm gap-3">
      <label htmlFor={id} className="text-small font-medium">
        {t.login.email}
      </label>
      <input id={id} name="email" type="email" autoComplete="email" aria-invalid={state ? true : undefined} className={inputClass} />
      <p role="alert" className="text-small text-destructive empty:hidden">
        {state ? t.login.invalid : ""}
      </p>
      <Submit pending={pending} className={primary}>
        {pending ? t.login.sending : t.login.send}
      </Submit>
    </form>
  );
}

// ---------- Review queue ----------

export function ReviewForm({ queue, as, fields, values, live }: { queue: string; as: "merge" | "new"; fields: readonly Field[]; values: FormValues; live: FormValues | null }) {
  const approve = useAdminForm(approveItem);
  const [edited, setEdited] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const form = useId();
  return (
    <>
      <form
        {...approve.props}
        id={form}
        onInput={(e) => {
          const now = new FormData(e.currentTarget);
          setEdited(fields.some((f) => String(now.get(f.name) ?? "") !== (values[f.name] ?? "")));
        }}
      >
        <input type="hidden" name="queue" value={queue} />
        <input type="hidden" name="as" value={as} />
        <Fields fields={fields} values={values} live={live} errors={errorsOf(approve.state)} />
      </form>
      <div className="sticky bottom-0 -mx-4 mt-6 border-t bg-card px-4 py-3 sm:-mx-5 sm:px-5">
        <Problem state={approve.state} />
        {rejecting ? (
          <RejectForm queue={queue} cancel={() => setRejecting(false)} />
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <button form={form} disabled={approve.pending} className={cn(buttonClass, primary, "col-span-2")}>
              {approve.pending && <LoaderCircle aria-hidden className="size-5 animate-spin" />}
              {approve.pending ? t.review.saving : edited ? t.review.editApprove : t.review.approve}
            </button>
            <button type="button" onClick={() => setRejecting(true)} className={cn(buttonClass, quiet)}>
              {t.review.reject}
            </button>
            <SkipForm queue={queue} />
          </div>
        )}
      </div>
    </>
  );
}

function RejectForm({ queue, cancel }: { queue: string; cancel: () => void }) {
  const { state, pending, props } = useAdminForm(rejectItem);
  return (
    <form {...props} className="grid gap-2">
      <input type="hidden" name="queue" value={queue} />
      <NoteBox label={t.review.reason} invalid={state !== null} />
      <Problem state={state} />
      <div className="grid grid-cols-2 gap-2 sm:flex">
        <Submit pending={pending} className={danger}>
          {t.review.rejectConfirm}
        </Submit>
        <button type="button" onClick={cancel} className={cn(buttonClass, quiet)}>
          {t.review.cancel}
        </button>
      </div>
    </form>
  );
}

function NoteBox({ label, invalid }: { label: string; invalid: boolean }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-small font-medium">
        {label}
      </label>
      <textarea id={id} name="note" rows={2} maxLength={500} autoFocus aria-invalid={invalid || undefined} className={inputClass} />
    </div>
  );
}

function SkipForm({ queue }: { queue: string }) {
  const { state, pending, props } = useAdminForm(skipItem);
  return (
    <form {...props} className="grid">
      <input type="hidden" name="queue" value={queue} />
      <Submit pending={pending} className={quiet}>
        {t.review.skip}
      </Submit>
      <Problem state={state} />
    </form>
  );
}

// ---------- Records ----------

export function RecordForm({ kind, id, fields, values }: { kind: Kind; id: string | null; fields: readonly Field[]; values: FormValues }) {
  const { state, pending, props } = useAdminForm(saveRecord);
  return (
    <form {...props}>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id ?? ""} />
      <Fields fields={fields} values={values} errors={errorsOf(state)} />
      <div className="sticky bottom-0 -mx-4 mt-6 grid gap-2 border-t bg-card px-4 py-3 sm:-mx-5 sm:flex sm:items-center sm:gap-4 sm:px-5">
        <Submit pending={pending} className={primary}>
          {pending ? t.review.saving : id ? t.records.save : t.records.addButton}
        </Submit>
        <p className="text-small text-muted-foreground">{t.records.saveNote}</p>
        <Problem state={state} />
      </div>
    </form>
  );
}

export function RecheckForm({ kind, id }: { kind: Kind; id: string }) {
  const { state, pending, props } = useAdminForm(markRecheck);
  return (
    <form {...props} className="grid sm:inline-grid">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <Submit pending={pending} className={quiet}>
        {t.records.recheck}
      </Submit>
      <Problem state={state} />
    </form>
  );
}

// ---------- Board dates ----------

export function BoardForm({ board, id, fields, values }: { board: string; id: number | null; fields: readonly Field[]; values: FormValues }) {
  const { state, pending, props } = useAdminForm(saveBoard);
  return (
    <form {...props} className="grid gap-5 pt-4">
      <input type="hidden" name="board" value={board} />
      <input type="hidden" name="id" value={id ?? ""} />
      <Fields fields={fields} values={values} errors={errorsOf(state)} />
      <Problem state={state} />
      <Submit pending={pending} className={cn(primary, "sm:justify-self-start")}>
        {pending ? t.review.saving : id ? t.boards.save : t.boards.addButton}
      </Submit>
    </form>
  );
}

// ---------- Spot-check ----------

/** The two answers to a date the weekly search found, each with its own form. */
export function FindForms({ id, boards }: { id: string; boards: number }) {
  return (
    <div className="mt-3 flex flex-wrap items-start gap-2">
      <FindForm id={id} approve="yes" className={primary}>{t.boards.approveFind(boards)}</FindForm>
      <FindForm id={id} approve="no" className={quiet}>{t.boards.rejectFind}</FindForm>
    </div>
  );
}

function FindForm({ id, approve, className, children }: { id: string; approve: "yes" | "no"; className: string; children: ReactNode }) {
  const { state, pending, props } = useAdminForm(reviewFind);
  return (
    <form {...props} className="grid gap-1">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="approve" value={approve} />
      <Submit pending={pending} className={className}>
        {children}
      </Submit>
      <Problem state={state} />
    </form>
  );
}

export function SpotForm({ kind, id }: { kind: Kind; id: string }) {
  const { state, pending, props } = useAdminForm(spotCheck);
  const [differs, setDiffers] = useState(false);
  return (
    <form {...props} className="mt-3 grid gap-2">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="result" value={differs ? "mismatch" : "match"} />
      {differs && <NoteBox label={t.spot.note} invalid={state !== null} />}
      <Problem state={state} />
      <div className="grid grid-cols-2 gap-2 sm:flex">
        <Submit pending={pending} className={differs ? danger : primary}>
          {differs ? t.spot.saveMismatch : t.spot.match}
        </Submit>
        <button type="button" onClick={() => setDiffers(!differs)} className={cn(buttonClass, quiet)}>
          {differs ? t.review.cancel : t.spot.mismatch}
        </button>
      </div>
    </form>
  );
}
