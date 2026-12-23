import type { messages } from "@/messages/en";

type CardId = (typeof messages.landing.services.cards)[number]["id"];

/** A small moving picture of what each service does. Decoration: the card's own words say the same. */
export function CardPicture({ id }: { /** One of the cards' ids in the messages file. */ id: string }) {
  return (
    <svg aria-hidden viewBox="0 0 260 150" className="service-picture">
      {PICTURES[id as CardId]}
    </svg>
  );
}

const PICTURES: Record<CardId, React.ReactNode> = {
  // three lanes, and the result rising between the first and the second
  plan: (
    <>
      <path className="p-line" d="M0 112H260" />
      <rect className="p-a pic-rise" x="8" y="66" width="60" height="40" rx="10" />
      <rect className="p-a pic-rise" x="20" y="20" width="48" height="38" rx="10" />
      <path className="p-sun pic-sun" d="M104 112a26 26 0 0 1 52 0Z" />
      <rect className="p-b pic-rise" x="184" y="54" width="68" height="52" rx="10" />
      <path className="p-soft" d="M8 124H68M184 124H252" />
    </>
  ),
  // a message under the light, with its warning sign
  check: (
    <>
      <path className="p-b" d="M28 18H200a16 16 0 0 1 16 16V92a16 16 0 0 1-16 16H76L48 132V108H28A16 16 0 0 1 12 92V34A16 16 0 0 1 28 18Z" />
      <path className="p-text" d="M34 46H150M34 64H176M34 82H112" />
      <path className="p-scan pic-scan" d="M12 30H216" />
      <g className="pic-pop">
        <circle className="p-sun" cx="212" cy="102" r="30" />
        <path className="p-mark" d="M212 86V104M212 115V116" />
      </g>
    </>
  ),
  // three steps, the highest in the middle
  compete: (
    <>
      <path className="p-line" d="M0 140H260" />
      <rect className="p-b pic-rise" x="28" y="88" width="62" height="52" rx="10" />
      <rect className="p-a pic-rise" x="99" y="52" width="62" height="88" rx="10" />
      <rect className="p-b pic-rise" x="170" y="104" width="62" height="36" rx="10" />
      <path className="p-sun pic-pop" d="M130 6l7.6 15.4 17 2.5-12.3 12 2.9 16.9L130 44.8l-15.2 8 2.9-16.9-12.3-12 17-2.5Z" />
    </>
  ),
  // the first year's cost, what is covered, and the gap
  us: (
    <>
      <rect className="p-b" x="8" y="18" width="244" height="26" rx="8" />
      <rect className="p-a pic-grow" x="8" y="62" width="150" height="26" rx="8" />
      <rect className="p-sun pic-pop" x="166" y="62" width="86" height="26" rx="8" />
      <path className="p-soft" d="M166 104V116H252V104" />
      <path className="p-soft" d="M209 116V130" />
    </>
  ),
  // an envelope on the horizon, and three days it goes out
  remind: (
    <>
      <path className="p-line" d="M0 128H260" />
      <rect className="p-b" x="62" y="28" width="136" height="88" rx="14" />
      <path className="p-text" d="M72 42L130 84L188 42" />
      <circle className="p-a pic-pop" cx="40" cy="128" r="9" />
      <circle className="p-a pic-pop" cx="130" cy="128" r="9" />
      <circle className="p-sun pic-pop" cx="220" cy="128" r="12" />
    </>
  ),
};
