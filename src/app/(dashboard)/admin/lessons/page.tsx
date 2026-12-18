import Link from "next/link";
import { AdminFilterTabs } from "@/components/admin/AdminFilterTabs";
import { localUploadDirectory } from "@/lib/localLessonUploads";
import { getLessonsForScale } from "@/lib/courseContent";
import { listScalesForLessons } from "@/lib/roadmaps";
import { lessonScaleLabel, pickLessonScale } from "@/lib/lessonScales";
import { isObjectStorageConfigured, isPrivateBucketConfigured } from "@/lib/storage";
import { AdminLessonManager } from "@/components/admin/AdminLessonManager";
import "./library.css";
import { saveChaptersAction, requestLessonUploadUrlAction, createLessonAction, deleteLessonAction, reorderLessonsAction, updateLessonTextAction } from "./actions";

import { AssignmentsView, type WorkFilters } from "./AssignmentsView";
import { RoadmapsView } from "../roadmaps/_view";
import { DiscordView } from "../discord/_view";

export const metadata = { title: "Admin: Lessons" };

async function LessonsView(props: { searchParams: Promise<{ scale?: string }> }) {
  const searchParams = await props.searchParams;
  // The scales come from the database, so one added on Setup > Roadmaps is here at once and can get its lessons.
  const scales = await listScalesForLessons();
  const activeScale = pickLessonScale(scales, searchParams.scale);
  const manyRoadmaps = new Set(scales.map((s) => s.roadmapName)).size > 1;
  const lessons = activeScale ? await getLessonsForScale(activeScale.slug) : [];
  const local = Boolean(localUploadDirectory());
  const storageConfigured = local || (isObjectStorageConfigured() && isPrivateBucketConfigured());

  return (
    <div>
      <h1 className="admin-page-title text-hero">Lesson library</h1>


      {!activeScale ? (
        <p className="mt-4 text-small text-slate-400">
          No scales yet. Add one on{" "}
          <Link href="/admin/lessons?section=roadmaps" className="tap inline-flex items-center underline underline-offset-4">
            Roadmaps
          </Link>
          , then add its lessons here.
        </p>
      ) : (
        <>

          <div className="mt-4">
            <AdminLessonManager
              key={activeScale.slug}
              scaleGroupSlug={activeScale.slug}
              scaleGroupLabel={`${activeScale.code} · ${activeScale.title}`}
              lessons={lessons}
              choices={scales.map(scale => ({ slug: scale.slug, label: lessonScaleLabel(scale, manyRoadmaps) }))}
              onSaveChapters={saveChaptersAction}
              local={local}
              storageConfigured={storageConfigured}
              onRequestUploadUrl={requestLessonUploadUrlAction}
              onCreateLesson={createLessonAction}
              onDeleteLesson={deleteLessonAction}
              onReorder={reorderLessonsAction}
              onEditLesson={updateLessonTextAction}
            />
          </div>
        </>
      )}
    </div>
  );
}

/** Lessons, Roadmaps and Discord are one page (2026-11-10): the roadmaps hold the scales the lessons belong to, and class calls are in Discord. */
export default async function AdminLessonsPage(props: { searchParams: Promise<{ scale?: string; section?: string } & WorkFilters> }) {
  const sp = await props.searchParams;
  const views = [
    { value: null, label: "Lesson files" },
    { value: "assignments", label: "Assignments" },
    { value: "roadmaps", label: "Roadmaps" },
    { value: "discord", label: "Discord" },
  ];
  const section = views.find((view) => view.value === sp.section)?.value ?? null;
  return (
    <div>
      <AdminFilterTabs label="Lesson views" prefix="View" mobile="select" items={views.map(({ value, label }) => ({
        label, active: section === value, href: "/admin/lessons" + (value ? "?section=" + value : ""),
      }))} />
      {section === "assignments" ? <AssignmentsView params={sp} />
        : section === "roadmaps" ? <RoadmapsView />
        : section === "discord" ? <DiscordView />
        : <LessonsView searchParams={Promise.resolve(sp)} />}
    </div>
  );
}
