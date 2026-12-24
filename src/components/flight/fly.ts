// What a link asks before it goes to another page. sky.tsx answers once it is loaded; until then, and with
// reduced motion, links go the plain way.
type Pilot = (href: string) => boolean;
let pilot: Pilot | null = null;

export const setPilot = (next: Pilot | null) => {
  pilot = next;
};

/** Flies to the page. False if there is no flight: then the caller goes there itself. */
export const fly = (href: string) => pilot?.(href) ?? false;
