"use client";

// Next sends not-found.tsx along with every page, so the scene is a download of its own that only a lost visitor makes.
import dynamic from "next/dynamic";

export const Lost = dynamic(() => import("./horizon").then((m) => m.Horizon));
