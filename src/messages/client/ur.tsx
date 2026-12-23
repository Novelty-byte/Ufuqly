"use client";

import type { ReactNode } from "react";
import { messages } from "../ur-roman";
import { ProvideMessages } from "./context";

export function RomanUrduMessages({ children }: { children: ReactNode }) {
  return (
    <ProvideMessages lang="ur" messages={messages}>
      {children}
    </ProvideMessages>
  );
}
