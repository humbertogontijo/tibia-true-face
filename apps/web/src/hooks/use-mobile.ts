"use client";

import { useMediaQuery } from "./use-media-query";

/** Matches shadcn sidebar: viewports under 768px wide. */
export function useIsMobile() {
  return useMediaQuery("(max-width: 767px)");
}
