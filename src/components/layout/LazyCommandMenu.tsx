"use client";

import dynamic from "next/dynamic";

// The command menu (Cmd-K, `/`, `?`, G shortcuts) is not part of the first paint: its code loads right after the page is up and it stays
// mounted from then on, so opening it later is instant. A client file, because `ssr: false` is only allowed in one.
export const LazyCommandMenu = dynamic(() => import("@/components/layout/CommandMenu").then((m) => m.CommandMenu), { ssr: false });
