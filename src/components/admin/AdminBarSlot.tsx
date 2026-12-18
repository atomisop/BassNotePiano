"use client";

import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { usePhoneBarSlot } from "@/components/layout/usePhoneBarSlot";

export function AdminBarSlot({ children }: { children: ReactNode }) {
  const slot = usePhoneBarSlot("bar-admin-slot");
  return slot ? createPortal(children, slot) : null;
}
