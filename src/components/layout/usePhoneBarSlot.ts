"use client";

import { useEffect, useLayoutEffect, useState } from "react";

const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Keep the server-rendered controls in the page until the mobile toolbar exists. */
export function usePhoneBarSlot(id: "bar-admin-slot" | "bar-back-slot") {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useBeforePaint(() => {
    const phone = window.matchMedia("(max-width: 767.98px)");
    const sync = () => setSlot(phone.matches ? document.getElementById(id) : null);
    sync();
    phone.addEventListener("change", sync);
    return () => phone.removeEventListener("change", sync);
  }, [id]);
  return slot;
}
