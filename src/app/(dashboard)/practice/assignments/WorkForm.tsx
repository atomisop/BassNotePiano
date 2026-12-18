"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { toast } from "@/components/ui/Toaster";
import { ASSIGNMENT_TEXT_LIMIT } from "@/lib/assignmentCatalog";
import { reviewAction, submitAction, withdrawAction } from "./actions";

export function WorkForm({ id, teacher = false, result }: {
  id: string; teacher?: boolean; result?: { id: string; label: string } | null;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [share, setShare] = useState(false);
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");
  const ready = !!message.trim() || (!!result && share);
  return (
    <form method="post" className="work-form" onSubmit={(e) => {
      e.preventDefault();
      if (!ready || pending) return;
      setError("");
      start(async () => {
        try {
          const sent = teacher ? await reviewAction(id, message) : await submitAction(id, message, share && result ? result.id : null);
          if (!sent.ok) return setError(sent.error);
          toast.success(teacher ? "Feedback sent." : "Sent to your teacher.");
          router.refresh();
        } catch {
          setError("Couldn’t send. Check your connection and try again.");
        }
      });
    }}>
      {result && !teacher && (
        <label className="work-share">
          <input type="checkbox" checked={share} disabled={pending} onChange={(e) => setShare(e.currentTarget.checked)} />
          <span><strong>Include my latest score</strong><small>{result.label}</small></span>
        </label>
      )}
      <label className="work-field">
        <span>{teacher ? "Feedback for the student" : share ? "Add a note (optional)" : "How did it go?"}</span>
        <textarea data-bare rows={3} maxLength={ASSIGNMENT_TEXT_LIMIT} required={!share} disabled={pending} value={message}
          placeholder={teacher ? "What should they keep doing or change?" : "What felt easy? Where did you get stuck?"}
          onChange={(e) => setMessage(e.currentTarget.value)} />
      </label>
      {error && <p className="work-error" role="alert">{error}</p>}
      <button type="submit" disabled={!ready || pending} className={buttonVariants({ variant: "primary" })}>
        {pending ? "Sending…" : teacher ? "Send feedback" : "Send to teacher"}
      </button>
    </form>
  );
}

export function WithdrawButton({ id }: { id: string }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  if (!asking) return <button type="button" className="work-link" onClick={() => setAsking(true)}>Withdraw</button>;
  return (
    <div className="work-actions">
      <span>Remove this from the student’s practice list?</span>
      <button type="button" className="work-link" disabled={busy} onClick={() => { setAsking(false); setError(""); }}>Cancel</button>
      <button type="button" className={buttonVariants({ variant: "secondary", size: "sm" })} disabled={busy}
        onClick={() => start(async () => {
          try {
            const result = await withdrawAction(id);
            if (!result.ok) return setError(result.error);
            toast.success("Assignment withdrawn.");
            router.refresh();
          } catch {
            setError("Couldn’t withdraw the exercise. Try again.");
          }
        })}>
        {busy ? "Withdrawing…" : "Withdraw assignment"}
      </button>
      {error && <p className="work-error" role="alert">{error}</p>}
    </div>
  );
}
