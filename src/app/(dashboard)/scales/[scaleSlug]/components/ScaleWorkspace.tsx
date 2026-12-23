"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import type { PrimaryInstrument } from "@prisma/client";
import { ArrowLeft, Check, Circle, KeyRound, Layers, ListChecks, Lock, NotebookPen, PanelLeftClose, PanelLeftOpen, Table2, Timer, FileText, X } from "@/components/ui/appIcons";
import type { PublicQuizQuestion, QuizAnswerSubmission } from "@/lib/quiz";
import type { CourseLessonWithProgress } from "@/lib/courseContent";
import type { RootKey } from "@/lib/music-theory";
import type { ScaleVariant } from "@/lib/scale-content";
import { cn } from "@/lib/utils";
import { QuizModal } from "@/components/progression/QuizModal";
import { toast } from "@/components/ui/Toaster";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, Eyebrow } from "@/components/ui/Card";
import { Hero } from "@/components/ui/Hero";
import { StatusDot } from "@/components/ui/StatusDot";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { WideLayout } from "@/components/layout/PageLayouts";
import { KeySelector } from "@/components/scales/KeySelector";
import { InstrumentStage, ScaleChart } from "@/components/scales/InstrumentStage";
import { ScaleChordsPanel } from "@/components/scales/ScaleChordsPanel";
import { useScalePlayer, useStopOnChange } from "@/components/scales/useScalePlayer";
import { useMetronome } from "@/components/scales/useMetronome";
import { keyProgress, practiceInstrument, type PlayedKey } from "@/lib/keyPracticeRules";
import { ScalePractice } from "./ScalePractice";
import { LessonVideoPlayer } from "./LessonVideoPlayer";
import { SectionCompleteCelebration } from "./SectionCompleteCelebration";
import { FilesPanel, MetronomePanel, NotesPanel } from "./LessonTools";
import { BackLink } from "@/components/ui/BackLink";
import { firstStep, lessonOpen, passedLabel, type PlayerStep } from "@/lib/lessonPlayerRules";

// react-pdf/pdfjs-dist adds well over 100kB of first-load JS for a viewer
// most scale pages never open, so it loads on demand, only once a PDF lesson
// is actually shown. ssr: false because react-pdf needs a real DOM/canvas.
const LessonPdfPlayer = dynamic(() => import("./LessonPdfPlayer").then((m) => m.LessonPdfPlayer), {
  ssr: false,
  loading: () => (
    <div className="flex h-[60vh] w-full items-center justify-center rounded-control bg-neu-base shadow-pressed-low text-small text-slate-400">
      Loading PDF viewer…
    </div>
  ),
});

type Tool = "key" | "chart" | "chords" | "files" | "notes" | "metronome";
type Selection = PlayerStep;

const TOOLS: { id: Tool; label: string; Icon: typeof KeyRound }[] = [
  { id: "key", label: "Key", Icon: KeyRound },
  { id: "chart", label: "Scale chart", Icon: Table2 },
  { id: "chords", label: "Chords", Icon: Layers },
  { id: "files", label: "Files", Icon: FileText },
  { id: "notes", label: "Notes", Icon: NotebookPen },
  { id: "metronome", label: "Metronome", Icon: Timer },
];

export interface ScaleWorkspaceProps {
  scaleSlug: string;
  scaleGroup: { code: string; title: string; kinitName: string | null; description: string | null };
  lessons: CourseLessonWithProgress[];
  quizQuestions: PublicQuizQuestion[];
  quizPassed: boolean;
  quizScore: number | null;
  quizPassThreshold: number;
  practiceCompleted: boolean;
  /** The scale is finished: every lesson is open, in any order. */
  scaleCompleted: boolean;
  /**
   * Set only for a free-trial student. `lessons` then holds just the open
   * slice; the rest arrive as titles only (never file URLs) so locked
   * content can't be fished out of the page payload.
   */
  freeTrial: { endsAt: string; lockedLessonTitles: string[] } | null;
  variant: ScaleVariant | null;
  /** Per-lesson variants (by lesson title) that override `variant` while that lesson is open. */
  lessonVariants: Record<string, ScaleVariant>;
  instrument: PrimaryInstrument | null;
  startInPractice: boolean;
  practiceSelection?: PlayedKey | null;
  initialKeys: PlayedKey[];
  initialNote: string;
  onSaveKey: (item: PlayedKey, played: boolean) => Promise<{ ok: true; rows: PlayedKey[] } | { ok: false; error: string }>;
  onSavePosition: (lessonId: string, position: number) => Promise<{ ok: true } | { ok: false; error: string }>;
  onMarkLessonComplete: (lessonId: string) => Promise<void>;
  onSubmitQuiz: (seed: number, answers: QuizAnswerSubmission[]) => Promise<{ passed: boolean; score: number; total: number }>;
  /** The same quiz, graded but not recorded (no first-try result, no checklist tick). */
  onPracticeQuiz?: (seed: number, answers: QuizAnswerSubmission[]) => Promise<{ passed: boolean; score: number; total: number }>;
  onMarkPracticeCompleted: () => Promise<void>;
  onSaveNote: (body: string) => Promise<{ ok: true; savedAt: string } | { ok: false; error: string }>;
}

// React 18's types don't know the `inert` attribute yet; it still reaches
// the DOM as a plain attribute. Hidden side columns are made inert so their
// controls can't be tabbed into while collapsed.
function inertWhen(on: boolean): Record<string, string> {
  return on ? { inert: "" } : {};
}

function useIsDesktop() {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return desktop;
}

function formatDuration(seconds: number | null): string {
  if (seconds == null) return "";
  return `${Math.max(1, Math.round(seconds / 60))} min`;
}

/**
 * The lesson page (STEP 2B wireframe, approved 2026-10-02): one screen with
 * three zones instead of a section list that swapped to a separate lesson
 * view.
 * - Left: the outline, with progress checks. Collapsible on desktop, a
 *   bottom sheet on phones and tablets.
 * - Center: the lesson (video or PDF) with the instrument right under it.
 * - Right: a thin tool rail. A tool opens as a side panel and the center
 *   resizes to make room; on smaller screens the tools are a row of icons
 *   under the lesson that open as bottom sheets.
 *
 * Lesson rules are unchanged from the old player: lessons open one at a
 * time in order, "Mark as complete" is the only way to finish one, and the
 * final assessment opens once every lesson is done (never on a trial).
 *
 * STEP 2C: the current step's name is the Hero, the scale's name sits huge
 * and faint on the back plane, and the one green button is the step's main
 * action.
 */
export function ScaleWorkspace(props: ScaleWorkspaceProps) {
  const {
    scaleSlug,
    scaleGroup,
    lessons,
    quizQuestions,
    quizPassed,
    quizScore,
    quizPassThreshold,
    practiceCompleted,
    scaleCompleted,
    freeTrial,
    variant: groupVariant,
    lessonVariants,
    instrument,
    initialNote, initialKeys, startInPractice, onSaveKey, onSavePosition,
    onMarkLessonComplete,
    onSubmitQuiz,
    onPracticeQuiz,
    onMarkPracticeCompleted,
    onSaveNote,
  } = props;
  const router = useRouter();
  const isDesktop = useIsDesktop();

  const hasLessons = lessons.length > 0;
  const allLessonsComplete = hasLessons && lessons.every((l) => l.completed);
  const completedCount = lessons.filter((l) => l.completed).length;
  const assessmentUnlocked = !freeTrial && (!hasLessons || allLessonsComplete);
  const lessonsDone = lessons.map((l) => l.completed);
  const isLessonUnlocked = (index: number) => lessonOpen({ lessonsDone, scaleCompleted }, index);

  // Opens where the student left off, in the order Home's next step uses: the first unfinished lesson, else the practice if it
  // is not logged (Home's "Go to practice" lands here, never on the assessment), else the assessment, else the first lesson.
  const [selection, setSelection] = useState<Selection>(() =>
    startInPractice && !freeTrial ? { kind: "practice" } : firstStep({ lessonsDone, practiceCompleted, quizPassed, scaleCompleted, trial: Boolean(freeTrial) }),
  );
  // The instrument follows the lesson that is open: Dorian's lesson shows
  // Dorian's formula, not the group's first (major) scale.
  const variant =
    (selection.kind === "lesson" ? lessonVariants[lessons[selection.index]?.title ?? ""] : undefined) ?? groupVariant;
  const [celebrating, setCelebrating] = useState<number | null>(null);
  const [outlineOpen, setOutlineOpen] = useState(true);
  const [outlineSheet, setOutlineSheet] = useState(false);
  const [tool, setTool] = useState<Tool | null>(null);
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizPractice, setQuizPractice] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [markingPractice, setMarkingPractice] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // One player and one key for the whole page: there is a single pair of
  // speakers, so a chord and a scale run must be able to interrupt each
  // other, and the piano, chart, and chords must always agree on the key.
  const [keys, setKeys] = useState(initialKeys);
  const [instrumentView, setInstrumentView] = useState(() =>
    selection.kind === "practice" ? props.practiceSelection?.instrument ?? initialKeys.at(-1)?.instrument ?? instrument : instrument,
  );
  const { played: savedKeys, resume: resumeKey } = keyProgress(keys, practiceInstrument(instrumentView));
  const [root, setRoot] = useState<RootKey>(selection.kind === "practice" ? props.practiceSelection?.key ?? resumeKey : "C");
  const [places, setPlaces] = useState<Record<string, number>>({});
  const centerRef = useRef<HTMLDivElement>(null);
  const showOutline = outlineOpen && !tool;
  async function remember(lessonId: string, position: number) {
    setPlaces((current) => ({ ...current, [lessonId]: position }));
    return onSavePosition(lessonId, position);
  }
  const player = useScalePlayer(instrumentView);
  useStopOnChange(player.stop, `${root}-${instrumentView}`);
  const metronome = useMetronome();

  function select(next: Selection) {
    player.stop();
    if (next.kind === "practice") setRoot(resumeKey);
    const address = new URL(window.location.href);
    address.searchParams.delete("instrument");
    address.searchParams.delete("key");
    if (next.kind === "practice") address.searchParams.set("step", "practice");
    else address.searchParams.delete("step");
    window.history.replaceState(null, "", address.pathname + address.search);
    setSelection(next);
    window.requestAnimationFrame(() => {
      const scroller = centerRef.current?.closest("#app-scroll");
      scroller?.scrollTo({ top: 0, behavior: "instant" });
    });
    setCelebrating(null);
    setActionError(null);
    setOutlineSheet(false);
  }

  async function handleLessonComplete(index: number) {
    if (completing) return;
    setCompleting(true);
    setActionError(null);
    try {
      await onMarkLessonComplete(lessons[index].id);
      router.refresh();
      setCelebrating(index);
    } catch {
      // Never celebrate a completion the server didn't record.
      setActionError("That didn't save. Check your connection and try again.");
      toast.error("Couldn't save your progress", {
        description: "That lesson wasn't marked complete. Check your connection and try again.",
        action: { label: "Retry", onClick: () => handleLessonComplete(index) },
      });
    } finally {
      setCompleting(false);
    }
  }

  async function handleQuizSubmit(seed: number, answers: QuizAnswerSubmission[]) {
    const outcome = await onSubmitQuiz(seed, answers);
    if (outcome.passed) router.refresh();
    return outcome;
  }

  async function handlePractice() {
    setMarkingPractice(true);
    setActionError(null);
    try {
      await toast.promise(onMarkPracticeCompleted(), {
        loading: { title: "Logging practice" },
        success: { title: "Practice logged", description: `${scaleGroup.code}: ${scaleGroup.title}` },
        error: {
          title: "Couldn't log that practice",
          description: "Nothing was saved. Try again in a moment.",
          button: { title: "Retry", onClick: () => void handlePractice() },
        },
      });
      router.refresh();
    } catch {
      // The error toast above already told them; nothing else to do.
    } finally {
      setMarkingPractice(false);
    }
  }

  const lesson = selection.kind === "lesson" ? lessons[selection.index] : null;
  // One lesson count everywhere ("Lesson 1 of 5", "1 of 5 lessons done", "Outline · 1/5"): the practice and the assessment are
  // steps of their own in the outline, never folded into the lesson number.
  const lessonCountLabel = `${completedCount} of ${lessons.length} lesson${lessons.length === 1 ? "" : "s"} done`;
  const heroText = lesson ? lesson.title : selection.kind === "assessment" ? "Final assessment" : selection.kind === "practice" ? scaleGroup.kinitName ?? scaleGroup.title : scaleGroup.title;
  const stepLabel = lesson
    ? `${scaleGroup.code} · Lesson ${selection.kind === "lesson" ? selection.index + 1 : 1} of ${lessons.length}`
    : selection.kind === "assessment"
      ? `${scaleGroup.code} · Last step`
      : selection.kind === "practice"
        ? `${scaleGroup.code} · Practice`
        : scaleGroup.code;
  // Next is off until this lesson is done: say so beside it instead of a grey button with no reason.
  const nextBlocked = lesson !== null && selection.kind === "lesson" && selection.index + 1 < lessons.length && !isLessonUnlocked(selection.index + 1);

  /* ---------------------------------------------------------------- outline */
  const outline = (
    <nav aria-label="Lesson outline">
      <div className="flex items-center justify-between gap-2">
        <Eyebrow>Outline</Eyebrow>
        {isDesktop && (
          <button
            type="button"
            onClick={() => setOutlineOpen(false)}
            aria-label="Hide outline"
            className="tap inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-50/6 hover:text-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        )}
      </div>

      {hasLessons && (
        <div className="mt-3" role="progressbar" aria-valuenow={completedCount} aria-valuemin={0} aria-valuemax={lessons.length} aria-label="Lessons done in this scale">
          <div className="flex gap-1" aria-hidden>
            {lessons.map((l) => (
              <span key={l.id} className={cn("h-1.5 flex-1 rounded-full", l.completed ? "bg-slate-50" : "bg-neu-base shadow-pressed-low")} />
            ))}
          </div>
          <p className="mt-2 text-small text-slate-400">{lessonCountLabel}</p>
        </div>
      )}

      <ol className="mt-4 space-y-1">
        {lessons.map((l, i) => {
          const unlocked = isLessonUnlocked(i);
          const active = selection.kind === "lesson" && selection.index === i;
          return (
            <li key={l.id}>
              <OutlineItem
                active={active}
                disabled={!unlocked}
                title={l.title}
                meta={[l.type === "VIDEO" ? "Video" : "PDF", formatDuration(l.durationSeconds)].filter(Boolean).join(" · ")}
                status={l.completed ? "done" : unlocked ? "open" : "locked"}
                lockedReason={!unlocked ? `Finish "${lessons[i - 1].title}" first.` : undefined}
                onClick={() => select({ kind: "lesson", index: i })}
              />
            </li>
          );
        })}
        {freeTrial?.lockedLessonTitles.map((title, i) => (
          <li key={`trial-${i}`}>
            <OutlineItem disabled title={title} meta="Included with a class plan" status="locked" lockedReason="Included with a live class plan." />
          </li>
        ))}
        <li>
          <OutlineItem
            active={selection.kind === "assessment"}
            disabled={!assessmentUnlocked && !quizPassed}
            title="Final assessment"
            meta={quizPassed && quizScore != null ? passedLabel(quizScore, quizQuestions.length) : `${quizQuestions.length} questions`}
            status={quizPassed ? "done" : assessmentUnlocked ? "open" : "locked"}
            lockedReason={freeTrial ? "Included with a live class plan." : "Finish every lesson first."}
            onClick={() => select({ kind: "assessment" })}
          />
        </li>
      </ol>

      {!freeTrial && (
        <div className="mt-4 border-t border-slate-50/8 pt-4">
          <div className="flex items-center justify-between gap-3">
            {/* The practice is a step of its own: tapping it opens it in the middle, where Home's "Go to practice" lands. */}
            <button
              type="button"
              onClick={() => select({ kind: "practice" })}
              aria-current={selection.kind === "practice" ? "step" : undefined}
              className={cn(
                "-mx-2.5 min-w-0 flex-1 rounded-control px-2.5 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                selection.kind === "practice" ? "bg-signal/10" : "hover:bg-slate-50/5",
              )}
            >
              <span className="block text-small font-semibold text-slate-200">Practice</span>
              <span className="block text-caption text-slate-500">{practiceCompleted ? "Logged" : `${savedKeys.size} of 12 keys`}</span>
            </button>
            {practiceCompleted && <Check aria-hidden className="h-4 w-4 text-slate-300" />}
          </div>
        </div>
      )}

      {freeTrial && (
        <div className="mt-4 border-t border-slate-50/8 pt-4 text-small text-slate-400">
          <p>
            <span className="font-semibold text-slate-200">Free trial</span> until{" "}
            {new Date(freeTrial.endsAt).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" })}.
          </p>
          <Link href="/billing/plans" className={buttonVariants({ variant: "secondary", size: "sm", className: "mt-2" })}>
            See class plans
          </Link>
        </div>
      )}
    </nav>
  );

  /* ---------------------------------------------------------------- tools */
  const toolTitle = tool ? TOOLS.find((t) => t.id === tool)!.label : "";
  const toolBody: ReactNode =
    tool === "key" ? (
      <div>
        <KeySelector value={root} onChange={setRoot} />
      </div>
    ) : tool === "chart" ? (
      variant ? <ScaleChart variant={variant} root={root} player={player} /> : <NoScaleContent />
    ) : tool === "chords" ? (
      variant ? <ScaleChordsPanel variant={variant} root={root} player={player} /> : <NoScaleContent />
    ) : tool === "files" ? (
      <FilesPanel lessons={lessons} />
    ) : tool === "notes" ? (
      <NotesPanel initialBody={initialNote} onSave={onSaveNote} />
    ) : tool === "metronome" ? (
      <MetronomePanel metronome={metronome} />
    ) : null;

  function toolButton(t: (typeof TOOLS)[number], layout: "rail" | "row") {
    const active = tool === t.id;
    const ticking = t.id === "metronome" && metronome.running;
    return (
      <button
        key={t.id}
        type="button"
        onClick={() => setTool(active ? null : t.id)}
        aria-pressed={active}
        aria-label={t.id === "key" ? `Key: ${root}` : t.id === "metronome" ? "Tempo (metronome)" : t.label}
        title={t.label}
        className={cn(
          "relative flex shrink-0 flex-col items-center justify-center gap-0.5 rounded-control transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          // On a phone the six tools share the row (min-w-0), so the last one never runs into the screen edge.
          layout === "rail" ? "h-14 w-14" : "h-14 min-w-0 flex-1 px-1",
          // Tools are quiet so the lesson stays the hero: the open one is simply brighter, never orange (the step's own button is).
          active ? "bg-slate-50/10 text-slate-50" : "text-slate-400 hover:bg-slate-50/6 hover:text-slate-100",
        )}
      >
        <t.Icon className="h-5 w-5" aria-hidden />
        <span className="text-caption leading-none">{t.id === "key" ? root : t.id === "chart" ? "Chart" : t.id === "metronome" ? "Tempo" : t.label}</span>
        {ticking && <span aria-hidden className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-slate-50 motion-safe:animate-pulse" />}
      </button>
    );
  }

  /* ---------------------------------------------------------------- center */
  const center = (
    <div key="lesson" ref={centerRef} className="min-w-0 lesson-center">
      <div className="flex items-center justify-between gap-3">
        <BackLink href="/roadmap" className="inline-flex min-h-9 items-center gap-1.5 text-small text-slate-400 transition-colors hover:text-slate-50">
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Roadmap
        </BackLink>
        <div className="flex items-center gap-2">
          {isDesktop && !showOutline && (
            <Button variant="ghost" size="sm" onClick={() => { setTool(null); setOutlineOpen(true); }}>
              <PanelLeftOpen className="h-4 w-4" aria-hidden /> Outline
            </Button>
          )}
          {!isDesktop && (
            <Button variant="ghost" size="sm" onClick={() => setOutlineSheet(true)}>
              <ListChecks className="h-4 w-4" aria-hidden /> Outline{hasLessons ? ` · ${completedCount}/${lessons.length}` : ""}
            </Button>
          )}
        </div>
      </div>

      {/* The step's name, a step smaller on phones so the lesson under it, the real hero here, starts on the first screen. A finished
          lesson says so in one quiet word beside the step label. */}
      <div className="relative mt-2 pt-3 md:pt-6">
        <div className="relative z-(--z-mid)">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Eyebrow>{stepLabel}</Eyebrow>
            {lesson?.completed && <StatusDot tone="success">Completed</StatusDot>}
          </div>
          <Hero className="mt-2 text-headline md:text-hero">{heroText}</Hero>
        </div>
      </div>

      {/* The lesson itself */}
      <div className="relative z-(--z-mid) mt-4 md:mt-6">
        {lesson ? (
          <Card
            padded={false}
            className={cn(
              "overflow-hidden p-2 md:p-3",
              // A 16:9 video at full column width would push the step's
              // actions and the instrument off the first screen; capping its
              // width by the viewport height keeps them in view.
              lesson.type === "VIDEO" && "mx-auto lg:max-w-[calc(52svh*16/9)]",
            )}
          >
            {lesson.type === "VIDEO" ? (
              <LessonVideoPlayer key={lesson.id} src={lesson.fileUrl} title={lesson.title} chapters={lesson.chapters}
                position={places[lesson.id] ?? lesson.position} save={(position) => remember(lesson.id, position)} />
            ) : (
              <LessonPdfPlayer key={lesson.id} src={lesson.fileUrl} title={lesson.title} chapters={lesson.chapters}
                position={places[lesson.id] ?? lesson.position} save={(position) => remember(lesson.id, position)} />
            )}
          </Card>
        ) : selection.kind === "practice" ? (
          <ScalePractice variant={variant} player={player} instrument={instrumentView} changeInstrument={setInstrumentView}
            root={root} changeRoot={setRoot} keys={keys} changeKeys={setKeys} save={onSaveKey}
            completed={practiceCompleted} marking={markingPractice} finish={handlePractice} />
        ) : selection.kind === "assessment" ? (
          <Card>
            <p className="max-w-[60ch] text-body text-slate-200">
              {quizQuestions.length} questions. Pass with {Math.round(quizPassThreshold * 100)}% or more.
            </p>
            {quizPassed && quizScore != null && (
              <StatusDot tone="success" className="mt-4">
                {passedLabel(quizScore, quizQuestions.length)}
              </StatusDot>
            )}
            <div className="mt-5">
              {assessmentUnlocked ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant={quizPassed ? "secondary" : "default"} onClick={() => { setQuizPractice(false); setQuizOpen(true); }}>
                    {quizPassed ? "Take it again" : "Start the assessment"}
                  </Button>
                  {!quizPassed && onPracticeQuiz && (
                    <Button variant="secondary" onClick={() => { setQuizPractice(true); setQuizOpen(true); }}>
                      Practice round (not recorded)
                    </Button>
                  )}
                </div>
              ) : (
                <p className="text-small text-slate-400">{freeTrial ? "Included with a live class plan." : "Finish every lesson to unlock it."}</p>
              )}
            </div>
          </Card>
        ) : (
          <EmptyState title="Lessons are on their way" />
        )}
      </div>

      {/* The done card sits under the lesson, so the video stays where it was. */}
      {lesson && celebrating !== null && (
        <div className="mt-4">
          <SectionCompleteCelebration
            hasNextSection={celebrating + 1 < lessons.length}
            lessonsDone={lessonsDone}
            onNextSection={() => select({ kind: "lesson", index: celebrating + 1 })}
            onCourseDetails={() => setCelebrating(null)}
          />
        </div>
      )}

      {/* Step actions: the one green button is the step's main action. */}
      {lesson && celebrating === null && selection.kind === "lesson" && (
        <div className={cn("mt-4", lesson.type === "VIDEO" && "mx-auto lg:max-w-[calc(52svh*16/9)]")}>
          {actionError && (
            <p role="alert" className="mb-3 text-small text-red-300">
              {actionError}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2">
              {/* Moving between lessons is quiet; finishing this one is the step's one primary button. */}
              <Button
                variant="ghost"
                disabled={selection.index === 0}
                onClick={() => select({ kind: "lesson", index: selection.index - 1 })}
              >
                Previous
              </Button>
              <Button
                variant="ghost"
                disabled={!(selection.index + 1 < lessons.length && isLessonUnlocked(selection.index + 1))}
                aria-describedby={nextBlocked ? "next-blocked-reason" : undefined}
                onClick={() => select({ kind: "lesson", index: selection.index + 1 })}
              >
                Next
              </Button>
            </div>
            {nextBlocked && (
              <p id="next-blocked-reason" className="order-last w-full text-small text-slate-400 sm:order-none sm:w-auto">
                Finish this lesson to go on.
              </p>
            )}
            {lesson.completed ? (
              allLessonsComplete && !freeTrial && !practiceCompleted ? (
                <Button onClick={() => select({ kind: "practice" })}>Go to practice</Button>
              ) : allLessonsComplete && !quizPassed && assessmentUnlocked ? (
                <Button onClick={() => select({ kind: "assessment" })}>Go to the final assessment</Button>
              ) : null
            ) : (
              <Button loading={completing} onClick={() => handleLessonComplete(selection.index)}>
                {completing ? "Saving…" : "Mark as complete"}
                {!completing && <Check className="h-4 w-4" aria-hidden />}
              </Button>
            )}
          </div>
        </div>
      )}

      {/* The instrument, right under the lesson */}
      {variant && selection.kind !== "practice" && (
        <Card className="mt-6">
          <InstrumentStage
            variant={variant}
            root={root}
            player={player}
            instrument={instrumentView}
            onInstrumentChange={setInstrumentView}
          />
        </Card>
      )}

      {/* Tools as a row of icons on phones and tablets */}
      {!isDesktop && (
        <div className="lesson-mobile-tools mt-4 flex gap-0.5 rounded-card bg-neu-base p-1 shadow-raised-low" role="toolbar" aria-label="Lesson tools">
          {TOOLS.map((t) => toolButton(t, "row"))}
        </div>
      )}
    </div>
  );

  /* ---------------------------------------------------------------- layout */
  return (
    <WideLayout className="pb-(--space-section)">
      <div
          className="grid items-start transition-[grid-template-columns] duration-(--dur-slow) ease-(--ease-ios) motion-reduce:transition-none"
          style={{
            gridTemplateColumns: isDesktop ? `${showOutline ? "17.5rem" : "0rem"} minmax(0,1fr) ${tool ? "23rem" : "0rem"} 4.5rem` : "minmax(0,1fr)",
          }}
        >
          {isDesktop && <aside className="sticky top-0 overflow-hidden" aria-label="Lesson outline" aria-hidden={!showOutline} {...inertWhen(!showOutline)}>
            {/* The outline is a quiet panel, a step below the lesson card beside it. */}
            <div className="max-h-[calc(100svh-9rem)] w-[17.5rem] overflow-y-auto pr-6">
              <div className="rounded-card bg-neu-base p-4 shadow-raised-low">{outline}</div>
            </div>
          </aside>}
          {center}
          {isDesktop && <aside className="sticky top-0 overflow-hidden" aria-label={tool ? `${toolTitle} tool` : undefined} {...inertWhen(!tool)}>
            <div className="max-h-[calc(100svh-9rem)] w-[23rem] overflow-y-auto pl-6">
              <Card>
                <div className="flex items-center justify-between gap-3">
                  <Eyebrow>{toolTitle}</Eyebrow>
                  <button
                    type="button"
                    onClick={() => setTool(null)}
                    aria-label={`Close ${toolTitle}`}
                    className="tap inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-50/6 hover:text-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-4">{toolBody}</div>
              </Card>
            </div>
          </aside>}
          {isDesktop && <div className="sticky top-0 pl-4" role="toolbar" aria-label="Lesson tools" aria-orientation="vertical">
            <div className="flex flex-col items-center gap-1 rounded-card bg-neu-base p-1 shadow-raised-low">
              {TOOLS.map((t) => toolButton(t, "rail"))}
            </div>
          </div>}
      </div>
      {!isDesktop && (
        <>
          {/* The count is printed once, inside the outline, not again as the sheet's description. */}
          <Dialog open={outlineSheet} onOpenChange={setOutlineSheet} title={scaleGroup.title}>
            {outline}
          </Dialog>
          <Dialog open={tool !== null} onOpenChange={(open) => !open && setTool(null)} title={toolTitle}>
            {toolBody}
          </Dialog>
        </>
      )}

      <QuizModal
        isOpen={quizOpen}
        onClose={() => setQuizOpen(false)}
        scaleTitle={scaleGroup.title}
        scaleSlug={scaleSlug}
        onSubmit={quizPractice && onPracticeQuiz ? onPracticeQuiz : handleQuizSubmit}
        practice={quizPractice}
        passThreshold={quizPassThreshold}
      />
    </WideLayout>
  );
}

function NoScaleContent() {
  return <p className="text-small text-slate-400">There’s no interactive chart for this scale.</p>;
}

function OutlineItem({
  title,
  meta,
  status,
  active = false,
  disabled = false,
  lockedReason,
  onClick,
}: {
  title: string;
  meta?: string;
  status: "done" | "open" | "locked";
  active?: boolean;
  disabled?: boolean;
  lockedReason?: string;
  onClick?: () => void;
}) {
  const StatusIcon = status === "done" ? Check : status === "locked" ? Lock : Circle;
  // Only the open lesson is bright; finished ones are a quiet tick and a softer title, locked ones quieter still.
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-current={active ? "step" : undefined}
      title={disabled ? lockedReason : undefined}
      className={cn(
        "flex min-h-9 w-full items-start gap-3 rounded-control px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed",
        active ? "bg-signal/10" : "hover:bg-slate-50/5 disabled:hover:bg-transparent",
      )}
    >
      <span
        className={cn(
          "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full",
          status === "done" ? "bg-slate-50/12 text-slate-300" : status === "locked" ? "text-slate-500" : "text-transparent bg-neu-base shadow-raised-low",
        )}
        aria-hidden
      >
        <StatusIcon className="h-3 w-3" strokeWidth={3} />
      </span>
      <span className="min-w-0">
        <span className={cn("block text-small font-semibold", active ? "text-slate-50" : disabled ? "text-slate-500" : status === "done" ? "text-slate-300" : "text-slate-100")}>{title}</span>
        {meta && <span className="block text-caption text-slate-500">{meta}</span>}
        {disabled && lockedReason && <span className="sr-only">{lockedReason}</span>}
      </span>
    </button>
  );
}
