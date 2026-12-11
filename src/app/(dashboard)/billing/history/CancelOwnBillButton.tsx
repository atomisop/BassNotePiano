"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { MorphingSquare } from "@/components/ui/morphing-square";
import { toast } from "@/components/ui/Toaster";
import { announceChange } from "@/lib/liveEvents";
import { cancelOwnUnpaidBillAction } from "@/app/(dashboard)/billing/lessons/actions";

/** U4: closes an extra-class bill the student opened and has not paid or sent in. One quiet button beside Pay. */
export function CancelOwnBillButton({ paymentId }: { paymentId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const result = await cancelOwnUnpaidBillAction(paymentId);
          if (!result.ok) {
            toast.error("Couldn't cancel the bill", { description: result.error ?? undefined });
            return;
          }
          toast.success("Bill canceled. Nothing to pay.");
          announceChange("payments");
          router.refresh();
        } catch {
          toast.error("Couldn't cancel the bill", { description: "Check your connection and try again." });
        } finally {
          setBusy(false);
        }
      }}
      className={buttonVariants({ variant: "ghost", size: "sm", className: "mt-3" })}
    >
      {busy && <MorphingSquare size={12} className="mr-1.5 shrink-0" />}
      Cancel this bill
    </button>
  );
}
