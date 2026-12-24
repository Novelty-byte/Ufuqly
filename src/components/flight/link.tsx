"use client";

import NextLink from "next/link";
import type { ComponentProps } from "react";
import { fly } from "./fly";

/** Next's link, with the flight on the way to the next page. New tabs and downloads are left alone: Next calls `onNavigate` only for a visit in this tab. */
export function Link({ href, ...rest }: ComponentProps<typeof NextLink> & { href: string }) {
  return (
    <NextLink
      href={href}
      onNavigate={(e) => {
        if (fly(href)) e.preventDefault();
      }}
      {...rest}
    />
  );
}
