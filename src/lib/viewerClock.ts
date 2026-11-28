"use client";
import { useEffect, useState } from "react";

/**
 * Class times are always the studio's Eastern time in US English (the owner, 2026-11-28: mixing the viewer's clock with ET showed one class
 * as two times). These used to switch to the viewer's own clock after the first paint; they now always answer Eastern, which also keeps
 * the server's and the browser's first paint identical. useViewerClockReady() stays so screens that call it still compile.
 */
let ready = false;
export const viewerLocale = (): string | undefined => "en-US";
export const viewerZone = (): string | undefined => "America/New_York";

export function useViewerClockReady(): boolean {
  const [isReady, setIsReady] = useState(ready);
  useEffect(() => {
    ready = true;
    setIsReady(true);
  }, []);
  return isReady;
}
