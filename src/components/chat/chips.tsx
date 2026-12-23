import { Check, Pencil } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import type { Chip, QuestionView } from "@/core/chat/flow";
import { useMessages } from "@/messages/client/context";


/** In a multi-select question these answer it on their own ("Anywhere", "Not sure yet"). */
const ON_THEIR_OWN = new Set(["anywhere", "not_sure"]);

const chipClass =
  "chip inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-input bg-secondary px-4 py-2 text-left text-small font-medium transition-[background-color,border-color,scale] duration-(--motion-fast) hover:border-horizon hover:bg-accent active:scale-97 disabled:cursor-default disabled:opacity-50";

type Answer = (value: string | string[], label: string) => void;

/** The question's tap chips. The summary's facts are in the log (SummaryCard); only Looks right is here. */
export function Chips({ question, disabled, onAnswer }: { question: QuestionView; disabled: boolean; onAnswer: Answer }) {
  const messages = useMessages();
  const t = messages.chat;
  const [picked, setPicked] = useState<string[]>([]);
  const chips = question.id === "summary" ? question.chips.filter((c) => c.value === "looks_right") : question.chips;
  const full = question.multi && question.max !== undefined && picked.length >= question.max;

  function tap(chip: Chip) {
    if (!question.multi || ON_THEIR_OWN.has(chip.value)) onAnswer(question.multi ? [chip.value] : chip.value, chip.label);
    else setPicked((p) => (p.includes(chip.value) ? p.filter((v) => v !== chip.value) : [...p, chip.value]));
  }
  const labels = (values: string[]) => question.chips.filter((c) => values.includes(c.value)).map((c) => c.label);

  // Boards come with their region, in order: one heading per region.
  const groups: { name: string; chips: Chip[] }[] = [];
  for (const chip of chips) {
    const name = chip.group ?? "";
    if (groups.at(-1)?.name === name) groups.at(-1)?.chips.push(chip);
    else groups.push({ name, chips: [chip] });
  }

  if (question.id === "summary") {
    return chips.map((chip) => (
      <button key={chip.value} type="button" disabled={disabled} onClick={() => tap(chip)} className={cn(chipClass, "w-full justify-center border-transparent bg-primary text-primary-foreground hover:bg-primary/85")}>
        <Check aria-hidden className="size-4" />
        {chip.label}
      </button>
    ));
  }
  return (
    <>
      {groups.map((group) => (
        <div key={group.name} className="not-first:mt-3">
          {group.name && <p className="mb-2 text-label text-muted-foreground">{group.name}</p>}
          <div className="flex flex-wrap gap-2">
            {group.chips.map((chip) => {
              const on = picked.includes(chip.value);
              return (
                <button
                  key={chip.value}
                  type="button"
                  aria-pressed={question.multi && !ON_THEIR_OWN.has(chip.value) ? on : undefined}
                  disabled={disabled || (full && !on && !ON_THEIR_OWN.has(chip.value))}
                  onClick={() => tap(chip)}
                  className={cn(chipClass, on && "border-transparent bg-primary text-primary-foreground hover:bg-primary/85")}
                >
                  {on && <Check aria-hidden className="size-4" />}
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      {picked.length > 0 && (
        <div className="sticky bottom-0 mt-3">
          <button type="button" disabled={disabled} onClick={() => onAnswer(picked, labels(picked).join(", "))} className={cn(chipClass, "w-full justify-center border-transparent bg-primary text-primary-foreground hover:bg-primary/85")}>
            {t.window.done}
          </button>
        </div>
      )}
    </>
  );
}

/** Every fact the chat has, each one a button that opens its question again. */
export function SummaryCard({ question, disabled, onAnswer }: { question: QuestionView; disabled: boolean; onAnswer: Answer }) {
  const messages = useMessages();
  const t = messages.chat;
  const facts = question.chips.filter((c) => c.value.startsWith("fix:"));
  return (
    <ul className="divide-y overflow-hidden rounded-card border bg-card text-small">
      {facts.map((chip) => {
        const label = chip.label.split(": ", 1)[0];
        return (
          <li key={chip.value}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onAnswer(chip.value, t.window.fix(label.toLowerCase()))}
              className="group/fact flex min-h-11 w-full cursor-pointer items-center gap-3 px-4 py-2 text-left transition-colors duration-(--motion-fast) hover:bg-foreground/6 focus-visible:-outline-offset-2 disabled:cursor-default"
            >
              <span className="w-28 shrink-0 text-muted-foreground">{label}</span>
              <span className="grow font-medium first-letter:uppercase">{chip.label.slice(label.length + 2)}</span>
              <Pencil aria-hidden className="size-4 shrink-0 text-muted-foreground transition-colors group-hover/fact:text-horizon" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
