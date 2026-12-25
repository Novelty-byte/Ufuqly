import { Check } from "lucide-react";
import { cn } from "cn";

/** A round button that stays on: "No upfront cost". */
export function SwitchChip({ on, toggle, children }: { on: boolean; toggle: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={toggle}
      className={cn(
        "inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border px-4 py-2 text-small font-medium transition-[background-color,border-color,scale] duration-(--motion-fast) active:scale-97",
        on ? "border-transparent bg-primary text-primary-foreground hover:bg-primary/85" : "bg-card hover:border-link",
      )}
    >
      {on && <Check aria-hidden className="size-4" />}
      {children}
    </button>
  );
}
