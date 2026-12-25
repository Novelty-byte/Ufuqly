"use client";

import { Link } from "@/components/flight/link";
import { useRef, useState } from "react";
import { useMessages } from "@/messages/client/context";
import { Glitch } from "./glitch";
import { LanguageChoice } from "./language-choice";

/** Every student screen, as large links over the dimmed page. A native dialog keeps the focus and closes on Esc. */
export function SiteMenu() {
  const messages = useMessages();
  const t = messages.nav;
  const LINKS = [
    ["/start", t.start],
    ["/plan", t.plan],
    ["/saved", t.saved],
    ["/compete", t.compete],
    ["/check", t.check],
    ["/us", t.us],
    ["/settings", t.settings],
  ] as const;
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [path, setPath] = useState(""); // read when the menu opens
  const close = () => dialog.current?.close();
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setPath(window.location.pathname);
          dialog.current?.showModal();
          setOpen(true);
        }}
        className="menu-toggle"
      >
        <Glitch>{t.menu}</Glitch>
        <span aria-hidden className="menu-lines" />
      </button>
      <dialog ref={dialog} aria-label={t.menu} onClose={() => setOpen(false)} onClick={(e) => e.target === e.currentTarget && close()} data-lenis-prevent className="site-menu dark">
        <div className="site-menu-top">
          <button type="button" onClick={close} className="menu-toggle">
            <Glitch>{t.close}</Glitch>
            <span aria-hidden className="menu-lines menu-lines-x" />
          </button>
        </div>
        <nav aria-label={t.menu}>
          <ul>
            {LINKS.map(([href, label]) => (
              <li key={href}>
                <Link href={href} onClick={close} aria-current={path === href || path.startsWith(`${href}/`) ? "page" : undefined}>
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <LanguageChoice className="justify-center px-4 pt-4 pb-6" />
      </dialog>
    </>
  );
}
