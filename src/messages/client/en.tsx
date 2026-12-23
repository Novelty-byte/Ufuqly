"use client";

import type { ReactNode } from "react";
import { messages } from "../en";
import { ProvideMessages } from "./context";

export function EnglishMessages({ children }: { children: ReactNode }) {
  return (
    <ProvideMessages lang="en" messages={messages}>
      {children}
    </ProvideMessages>
  );
}
