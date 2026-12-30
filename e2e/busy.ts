import type { Page } from "@playwright/test";

/**
 * A busy browser hands over "not on the screen" and "on the screen" together, the old message first. This makes it do so for
 * the parts of the page that match. Call it before the page opens, and what it gives back before going to such a part.
 */
export async function busy(page: Page, parts: string) {
  await page.addInitScript((parts) => {
    const Real = window.IntersectionObserver;
    window.IntersectionObserver = class extends Real {
      constructor(tell: IntersectionObserverCallback, how?: IntersectionObserverInit) {
        const kept: IntersectionObserverEntry[] = [];
        super((list, me) => {
          kept.push(...list);
          const { target } = kept[0];
          if (target.matches(parts) && !kept.at(-1)!.isIntersecting) target.setAttribute("data-waits", "");
          else tell(kept.splice(0), me);
        }, how);
      }
    };
  }, parts);
  return (part: string) => page.locator(`${part}[data-waits]`).waitFor({ state: "attached" });
}
