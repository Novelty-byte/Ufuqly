"use client";

import gsap from "gsap";
import { ArrowLeft, ArrowRight, ArrowUpRight } from "lucide-react";
import Image, { type StaticImageData } from "next/image";
import { Link } from "@/components/flight/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Wordmark } from "@/components/site/wordmark";
import { useMessages } from "@/messages/client/context";
import checkPhoto from "./card-check.webp";
import competePhoto from "./card-compete.webp";
import planPhoto from "./card-plan.webp";
import remindPhoto from "./card-remind.webp";
import usPhoto from "./card-us.webp";
import { ServicesShade } from "./services-shade";
import { away, front as frontOf, pose } from "./wheel";

/** A real photo for each card, by the card's id in the messages file (docs/design-notes.md section 7). */
const PHOTOS: Record<string, StaticImageData> = { plan: planPhoto, check: checkPhoto, compete: competePhoto, us: usPhoto, remind: remindPhoto };

/** Moving further than this is a drag, not a click. */
const SLOP = 6;

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * What Ufuqly does, as five cards on a wheel. Dragging turns the wheel: the front card leaves diagonally and turns to
 * its back while the next one comes up, in a loop. The buttons and the arrow keys turn it too. Under reduced motion
 * the cards stay in place and fade from one to the next.
 */
export function Services() {
  const messages = useMessages();
  const t = messages.landing.services;
  const CARDS = t.cards;
  const COUNT = CARDS.length;
  const stage = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const cards = useRef<(HTMLLIElement | null)[]>([]);
  const wheel = useRef({ at: 0 }); // which card is in front; between two whole numbers while it turns
  const target = useRef(0);
  const drag = useRef<{ id: number; x: number; from: number; moved: boolean; lastX: number; lastT: number; speed: number } | null>(null);
  const [front, setFront] = useState(0);

  const draw = useCallback(() => {
    const still = reduced();
    cards.current.forEach((card, i) => {
      if (!card) return;
      const p = pose(i, wheel.current.at, COUNT);
      const far = Math.abs(away(i, wheel.current.at, COUNT));
      card.style.transform = still ? "none" : p.transform;
      card.style.setProperty("--dim", String(still ? Math.max(0, 1 - far) : p.dim));
      card.style.zIndex = String(p.order);
      card.style.visibility = (still ? far < 1 : p.shown) ? "visible" : "hidden";
    });
    setFront(frontOf(wheel.current.at, COUNT));
  }, [COUNT]);

  const turnTo = useCallback(
    (to: number) => {
      target.current = to;
      gsap.to(wheel.current, { at: to, duration: reduced() ? 0.3 : 1.4, ease: reduced() ? "none" : "expo.out", overwrite: true, onUpdate: draw });
    },
    [draw],
  );
  const step = useCallback((by: number) => turnTo(Math.round(target.current) + by), [turnTo]);

  useEffect(() => {
    draw();
    const state = wheel.current;
    return () => gsap.killTweensOf(state);
  }, [draw]);

  /** How far a drag goes to bring up the next card: about 440px on a laptop, less on a phone. */
  const reach = () => Math.min(440, Math.max(240, (stage.current?.offsetWidth ?? 440) * 0.72));

  const onDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    gsap.killTweensOf(wheel.current);
    drag.current = { id: e.pointerId, x: e.clientX, from: wheel.current.at, moved: false, lastX: e.clientX, lastT: e.timeStamp, speed: 0 };
  };
  const onMove = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && label.current && stage.current) {
      const box = stage.current.getBoundingClientRect();
      gsap.to(label.current, { x: e.clientX - box.left, y: e.clientY - box.top, duration: reduced() ? 0 : 0.25, ease: "power3.out", overwrite: true });
    }
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    if (!d.moved) {
      if (Math.abs(dx) < SLOP) return;
      d.moved = true;
      // From here every move belongs to the wheel, even outside it.
      stage.current?.setPointerCapture(e.pointerId);
      stage.current?.setAttribute("data-dragging", "");
    }
    const dt = Math.max(1, e.timeStamp - d.lastT);
    d.speed = d.speed * 0.6 + ((e.clientX - d.lastX) / dt) * 0.4;
    d.lastX = e.clientX;
    d.lastT = e.timeStamp;
    if (reduced()) return;
    wheel.current.at = d.from - dx / reach();
    draw();
  };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    stage.current?.removeAttribute("data-dragging");
    const moved = d.moved ? -(e.clientX - d.x) / reach() : 0;
    const thrown = e.timeStamp - d.lastT < 80 ? (-d.speed * 180) / reach() : 0;
    const from = Math.round(d.from);
    // One drag brings up the next card, or two if it was long; a small nudge falls back.
    const by = Math.max(-2, Math.min(2, Math.round((moved + thrown) * 1.25)));
    turnTo(from + by);
  };
  /** A drag that ends on a link must not open it. */
  const swallowed = useRef(false);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    // The card with the focus is about to leave, so the focus stays with the wheel.
    if ((e.target as HTMLElement).closest(".service")) stage.current?.focus({ preventScroll: true });
    step(e.key === "ArrowRight" ? 1 : -1);
  };

  return (
    <section aria-labelledby="services-title" className="services">
      <ServicesShade />
      <div className="land-wrap services-head">
        <h2 id="services-title" className="text-h2">
          {t.title}
        </h2>
        <p className="mt-2 text-lead text-muted-foreground">{t.lead}</p>
      </div>
      <div role="group" aria-roledescription="carousel" aria-label={t.region} onKeyDown={onKey} className="wheel">
        <div className="wheel-bar">
          <button type="button" aria-label={t.previous} onClick={() => step(-1)} className="wheel-button">
            <ArrowLeft aria-hidden className="size-5" />
          </button>
          <span aria-hidden className="wheel-dots">
            {CARDS.map((card, i) => (
              <i key={card.id} data-on={i === front || undefined} />
            ))}
          </span>
          <button type="button" aria-label={t.next} onClick={() => step(1)} className="wheel-button">
            <ArrowRight aria-hidden className="size-5" />
          </button>
        </div>
        <p role="status" className="sr-only">
          {t.position(CARDS[front].title, front + 1, COUNT)}
        </p>
        <div
          ref={stage}
          tabIndex={0}
          role="group"
          aria-label={t.position(CARDS[front].title, front + 1, COUNT)}
          onPointerDown={(e) => {
            swallowed.current = false;
            onDown(e);
          }}
          onPointerMove={(e) => {
            onMove(e);
            if (drag.current?.moved) swallowed.current = true;
          }}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onClickCapture={(e) => {
            if (!swallowed.current) return;
            swallowed.current = false;
            e.preventDefault();
            e.stopPropagation();
          }}
          onDragStart={(e) => e.preventDefault()}
          className="wheel-stage"
        >
          <ul>
            {CARDS.map((card, i) => {
              const p = pose(i, 0, COUNT);
              return (
                <li
                  key={card.id}
                  ref={(el) => {
                    cards.current[i] = el;
                  }}
                  data-card={card.id}
                  data-front={i === front || undefined}
                  inert={i !== front}
                  aria-hidden={i !== front}
                  className="service"
                  style={{ transform: p.transform, zIndex: p.order, visibility: p.shown ? "visible" : "hidden", "--dim": p.dim } as React.CSSProperties}
                >
                  <article className="service-face">
                    {/* the photo in grey, and in colour over it: the colour opens from the middle when the card comes to the front */}
                    <div className="service-photo">
                      <Image src={PHOTOS[card.id]} alt="" sizes="21rem" draggable={false} />
                      <Image src={PHOTOS[card.id]} alt="" sizes="21rem" draggable={false} className="service-photo-lit" />
                    </div>
                    <h3 className="text-h3">{card.title}</h3>
                    <p>{card.text}</p>
                    <Link href={card.href} draggable={false} className="service-link">
                      {card.link}
                      <ArrowUpRight aria-hidden className="size-5" />
                    </Link>
                  </article>
                  <div aria-hidden className="service-back">
                    <Wordmark className="w-1/2" />
                  </div>
                </li>
              );
            })}
          </ul>
          <span ref={label} aria-hidden className="wheel-label">
            {t.drag}
          </span>
        </div>
      </div>
    </section>
  );
}
