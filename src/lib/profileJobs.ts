// The student page's quick actions (T12) sit above the sections, which stream in later. A tap before they arrive is kept and run
// once they mount, so nothing is lost; after that it is passed on at once.
export type ProfileQuickJob = "credits" | "book" | "money";

export const PROFILE_JOB_EVENT = "bnp-profile-job";

type PendingHolder = { __bnpProfileJob?: ProfileQuickJob | null };

export function requestProfileJob(job: ProfileQuickJob) {
  (window as unknown as PendingHolder).__bnpProfileJob = job;
  window.dispatchEvent(new CustomEvent<ProfileQuickJob>(PROFILE_JOB_EVENT, { detail: job }));
}

/** The job asked for before the sections were there to take it, once. */
export function takePendingProfileJob(): ProfileQuickJob | null {
  const holder = window as unknown as PendingHolder;
  const job = holder.__bnpProfileJob ?? null;
  holder.__bnpProfileJob = null;
  return job;
}
