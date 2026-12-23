"use client";

import { shownEmail } from "@/lib/planOfferRules";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { ASSIGNMENT_TEXT_LIMIT, assignmentInbox, duetId, fingerExercises, instrumentLabels, type Instrument } from "@/lib/assignmentCatalog";
import { ROOT_KEYS, type RootKey } from "@/lib/music-theory";
import { exerciseId, STUDIES, type Study } from "@/lib/piano/exercises";
import { assignAction, searchPlayersAction } from "../../practice/assignments/actions";

type Player = { id: string; name: string | null; email: string };
type Source = "study" | "duet" | Instrument;

function StudentPicker({ pick }: { pick: (player: Player) => void }) {
  const [term, setTerm] = useState("");
  const [found, setFound] = useState<Player[]>([]);
  const [progress, setProgress] = useState<"idle" | "loading" | "done" | "error">("idle");
  useEffect(() => {
    const search = term.trim();
    if (!search) return;
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const result = await searchPlayersAction(search);
        if (current) {
          setFound(result.ok ? result.rows : []);
          setProgress(result.ok ? "done" : "error");
        }
      } catch {
        if (current) setProgress("error");
      }
    }, 250);
    return () => { current = false; clearTimeout(timer); };
  }, [term]);
  return (
    <div>
      <label className="work-field">
        <span>Student</span>
        <input data-bare type="search" placeholder="Name or email" maxLength={100} autoComplete="off"
          value={term} onChange={(e) => {
            setTerm(e.currentTarget.value); setFound([]); setProgress(e.currentTarget.value.trim() ? "loading" : "idle");
          }} />
      </label>
      <div role="status" className="work-help">
        {progress === "loading" && "Searching…"}
        {progress === "done" && !found.length && "No students found."}
        {progress === "error" && "Couldn’t load students. Try searching again."}
      </div>
      {!!found.length && (
        <ul className="work-matches" aria-label="Matching students">
          {found.map((row) => (
            <li key={row.id}>
              <button type="button" onClick={() => pick(row)}>
                {row.name && <strong>{row.name}</strong>} <small>{shownEmail(row.email)}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function NewAssignment({ initial, fromProfile }: { initial: Player | null; fromProfile: boolean }) {
  const cancelHref = initial && fromProfile
    ? "/admin/users/" + encodeURIComponent(initial.id)
    : assignmentInbox + (initial ? "&student=" + encodeURIComponent(initial.id) : "");
  const router = useRouter();
  const [student, setStudent] = useState<Player | null>(initial);
  const [source, setSource] = useState<Source>("study");
  const [study, setStudy] = useState<Study>(STUDIES[1]);
  const [lead, setLead] = useState<Instrument>("PIANO");
  const [root, setRoot] = useState<RootKey>("C");
  const [exercise, setExercise] = useState<string>(fingerExercises.PIANO[0].id);
  const [instruction, setInstruction] = useState("");
  const [error, setError] = useState("");
  const [busy, start] = useTransition();

  return (
    <form method="post" className="work-sheet work-new" onSubmit={(e) => {
      e.preventDefault();
      if (busy || !student || !instruction.trim()) return;
      setError("");
      start(async () => {
        try {
          const exerciseKey = source === "duet" ? duetId(lead, root) :
            source === "study" ? "piano:" + exerciseId(study, root) : "finger:" + exercise;
          const result = await assignAction(student.id, exerciseKey, instruction);
          if (!result.ok) return setError(result.error);
          router.replace(assignmentInbox + "&state=open&student=" + encodeURIComponent(student.id) +
            "&assigned=" + encodeURIComponent(result.value.id));
        } catch {
          setError("Couldn’t assign this exercise. Check your connection and try again.");
        }
      });
    }}>
      {!student ? <StudentPicker pick={setStudent} /> : (
        <div className="work-person">
          <div>{student.name && <strong>{student.name}</strong>}<small>{shownEmail(student.email)}</small></div>
          <button className="work-link" type="button" disabled={busy} onClick={() => { setStudent(null); setError(""); }}>Change student</button>
        </div>
      )}
      <fieldset disabled={busy} className="work-choices">
        <legend className="sr-only">Choose the exercise</legend>
        <label className="work-field">
          <span>Activity</span>
          <select data-bare value={source} onChange={(e) => {
            const next = e.currentTarget.value as Source;
            setSource(next);
            if (next !== "study" && next !== "duet") setExercise(fingerExercises[next][0].id);
          }}>
            <option value="study">Piano · Scored</option>
            <option value="duet">Tizita duet</option>
            {(Object.keys(instrumentLabels) as Instrument[]).map((key) => <option key={key} value={key}>{instrumentLabels[key]} · Finger exercises</option>)}
          </select>
        </label>
        <label className="work-field">
          <span>{source === "duet" ? "Instrument" : "Exercise"}</span>
          {source === "duet" ? (
            <select data-bare value={lead} onChange={(e) => setLead(e.currentTarget.value as Instrument)}>
              {Object.entries(instrumentLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          ) : source === "study" ? (
            <select data-bare value={study.id} onChange={(e) => setStudy(STUDIES.find((s) => s.id === e.target.value) ?? study)}>
              {STUDIES.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
            </select>
          ) : (
            <select data-bare value={exercise} onChange={(e) => setExercise(e.currentTarget.value)}>
              {fingerExercises[source].map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
            </select>
          )}
        </label>
        {(source === "study" || source === "duet") && (
          <label className="work-field">
            <span>Key</span>
            <select data-bare value={root} onChange={(e) => setRoot(e.currentTarget.value as RootKey)}>
              {ROOT_KEYS.map((key) => <option key={key} value={key}>{key}</option>)}
            </select>
          </label>
        )}
      </fieldset>
      <label className="work-field">
        <span>What should they practice?</span>
        <textarea data-bare rows={3} maxLength={ASSIGNMENT_TEXT_LIMIT} required disabled={busy} value={instruction}
          placeholder="Try it twice at 60 BPM. Keep the last two notes even."
          onChange={(e) => setInstruction(e.currentTarget.value)} />
      </label>
      <p className="work-help">{source === "study" ? "The student can send a note or share a score from the virtual piano." : "The student can send a note about their practice."}</p>
      {error && <p className="work-error" role="alert">{error}</p>}
      <div className="work-actions">
        <button disabled={busy || !student || !instruction.trim()} className={buttonVariants({ variant: "primary" })} type="submit">
          {busy ? "Assigning…" : "Assign exercise"}
        </button>
        {!busy && <Link className="work-link" href={cancelHref}>Cancel</Link>}
      </div>
    </form>
  );
}
