# Engineering memory, Bass Note Piano

For the current 17 December 2026 design, use [DESIGN.md](DESIGN.md), [PRODUCT.md](PRODUCT.md) and [the teacher guide](docs/TEACHING.md). They supersede the earlier red palette, uppercase headings and UI experiments recorded below. The active project is the repository root. Keep the Mac import, previous PC work and private media in their existing archive and local directories. See [README.md](README.md) for Windows startup and verification.

Technical/engineering context for working in this repo. For product
positioning, brand voice, and business rules, see `PRODUCT.md`, this file
doesn't repeat that, it covers architecture, conventions, and how to
actually get a change safely merged.

Written after catching up on a large amount of history I (this session)
wasn't present for, treat anything below as current as of the `main` HEAD
it was written against, and re-verify anything load-bearing (prices, a
model shape, a nav label) against the actual code before relying on it,
since this file will drift.

## Stack

Next.js 15.5 (App Router) · React 19 · TypeScript 5 · Tailwind 4 · Prisma 5 +
Postgres (Neon in prod) · NextAuth 4 (JWT sessions, credentials-only,
password + emailed 6-digit code, no OAuth) · Netlify (hosting + deploy) ·
Google GenAI (Gemini) for the Atom assistant · Resend (email) · Cloudflare
R2 via `@aws-sdk/client-s3` (lesson media, avatars) · GlitchTip (error
monitoring, **not Sentry.io**, despite the `@sentry/nextjs` SDK package
and `sentry.*.config.ts` filenames; the DSN just points at GlitchTip's
self-hosted-compatible endpoint) · Discord (live lessons happen there now,
**not Zoom**, `src/lib/discord.ts`).

Node 24 pinned (`.nvmrc` / `engines`). A Vitest suite lives in `tests/`
(`npm test`: pure logic and the calendar routes, no database) and runs in CI.
`tests/db/` holds tests that need a real migrated Postgres (booking rules, support
cases, payments, login codes, the mail check, backups): `npm run test:db`, which
refuses to run against anything but a local database, and which CI runs after the
build has migrated its throwaway Postgres. `tsc --noEmit`, `next lint`, `next build`
and both test runs are the correctness gates, plus manual verification (see below). Every
scheduled Netlify function (except `keep-warm`, which requests `/login` every 5 minutes so the server never sleeps and must never touch the database; see docs/SPEED-AUDIT.md) wraps its body in `runJob` (`src/lib/jobRun.ts`) so
the owner overview and the morning email can show a job that stopped. A job that
never ran counts as stopped once the system has been recording longer than its
window. `job-watchdog` (every 30 minutes) checks them all, emails the owner at
once, and pings the outside monitor in `HEALTHCHECK_PING_URL` (healthchecks.io,
`/fail` when something is stopped), so a dead scheduler, database or site is
noticed from outside; the morning email is only a Monday "all clear" on quiet
days. A daily `mail-chain-probe` job sends a test email to music@ (subject `BNP mail check <token>`); the Mailgun route records its arrival (`src/lib/mailProbe.ts`, rows in `JobRun`), and the watchdog raises a problem naming the links to check if one never arrives. A nightly `db-backup` job (`netlify/functions/db-backup.ts`) writes an encrypted copy of every table to R2 under `backups/` (key in `BACKUP_ENCRYPTION_KEY`, restore with `scripts/restore-backup.mjs`, see `docs/AVAILABILITY.md`); it is a watched job, so a failure or a stop reaches the owner. Unhandled server errors reach GlitchTip through `onRequestError` in
`src/instrumentation.ts`; code that catches an error and answers 500 should call
`reportError` (`src/lib/reportError.ts`) instead of only `console.error`.

## Repo shape

- `src/app/(marketing)`, public pages: home, `/classes`, `/pricing`,
  `/shop` (recommended instrument gear, external links), `/terms`,
  `/privacy`.
- `src/app/(auth)`, login/register/reset/verify, credentials-only.
- `src/app/(dashboard)`, everything behind a session: `/dashboard`,
  `/scales/[slug]` (the course player), `/lessons` (live class booking),
  `/billing/*`, `/friends`, `/messages` (1:1 + group), `/account`
  (tabbed settings, password, notifications, appearance, tutorials,
  **Delete Account** danger zone), `/profile`, `/about`.
- `src/app/(dashboard)/admin`, the sole admin's console. The menu is six choices and NINE pages (2026-11-10, defined in `src/lib/adminNav.ts`, tested): Overview; Billing (Payments, Plans);
  People (People); Classes (Schedule, Lessons); Inbox (Inbox); Setup (Settings, System). Every other page is a view of one of these, switched by pills (`SectionPills`, `?section=`) or the page's own
  tabs: Payments holds Unmatched emails, Class credits and Check (`?tab=`); Plans holds Prices and Scholarships; People holds Class form, Added and Staff (`?filter=`) and has the Add person button;
  Schedule holds Today (`?view=TODAY&day=`), Times, Requests, Attendance and Reserved; Lessons holds Roadmaps and Discord; Inbox holds Chats and Messages (Direct, Announcements, Sent); System holds Activity
  and Data. A moved page keeps its code in a `_view.tsx` next to its old address, which only redirects (`intoParams`), so old links, emails and notifications still work. Since 2026-12-11 the middleware answers an old address first with a real 307 that keeps the query (`movedAdminAddress` in `src/lib/oldAdminAddress.ts`, tested; the old page's redirect is only the fallback), and links inside the app point at the new addresses. Merge the same way when two pages
  describe one job; never add a tenth page. `AdminNav` (`src/components/admin/AdminNav.tsx`) is the app sidebar's six-item list from md up; on phones, on an admin page, the bottom dock itself shows the six sections (`AppDock`, items from `adminNav.ts`; Home and Settings move to the profile menu there) and `AdminPhoneWhere` is one quiet line naming section and page ("Classes · Schedule", `adminPlaceLabel`, 2026-12-11), never a visible h1;
  `AdminSectionTabs` draws a section's pages as one underlined tab row above every page (hidden when the section has one page; a dot marks a tab with something waiting). Pages keep their own filter pills for statuses.
- Booking code: `src/lib/classSchedule.ts` (booking, cancel, reschedule and the
  shared time and slot rules), `classScheduleAdmin.ts` (roster, attendance),
  `classScheduleManage.ts` (adding and retiring weekly slots), `bookingRules.ts`
  (rules the browser shares, such as the one-credit-class-a-week limit for
  subscribers).
- `src/components/assistant/AssistantWidget.tsx`, Atom, the floating
  assistant on every page (mounted once in `providers.tsx`). See "Atom /
  Support Chat" below, this has had several rounds of follow-up fixes
  since it first shipped.
- `prisma/schema.prisma` + `prisma/migrations/`, every migration is a
  hand-written `.sql` file (see "Migrations" below, this is not incidental).

## Migrations, always hand-written, always verified against a real Postgres

No session so far (including this one) has had live credentials to the
production Neon database. Every schema change in this repo's history was
written as raw SQL by hand, matching Prisma's own conventions exactly
(`CREATE TYPE`/`ALTER TYPE ... ADD VALUE`, `CreateTable`/`AddForeignKey`
comment-headers, FK names as `Table_field_fkey`), then verified, not just
assumed correct, against a locally-installed throwaway Postgres before
ever being pushed:

```
service postgresql start   # or: pg_ctlcluster 16 main start
sudo -u postgres psql -c "ALTER USER postgres PASSWORD 'postgres';"
sudo -u postgres psql -c "CREATE DATABASE bnp_verify;"
export DATABASE_URL="postgresql://postgres:postgres@localhost:5432/bnp_verify?schema=public"
export DIRECT_URL="$DATABASE_URL"
npx prisma migrate deploy        # applies the FULL migration history in order
npx prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma --script
# must print "-- This is an empty migration.", i.e. zero drift from schema.prisma
```

Drop the throwaway database afterward. This is the one reliable way to know
a hand-written migration is actually byte-correct before it ever touches a
real database, `prisma migrate diff` against the applied result catching
zero drift is the bar, not "it looks right."

**The build now actually runs migrations in production.** `package.json`'s
`build` script is:
`sh -c 'if [ -n "$DATABASE_URL" ]; then npx prisma migrate deploy; fi' && next build`,
guarded so an environment with no `DATABASE_URL` (a contributor's bare
`npm run build`, some future CI context) still builds exactly as before.
This exists because for a while it *didn't*, a whole PR's worth of new
tables (Atom's feedback/escalation system) shipped to `main`, and nothing
in the deploy pipeline ever actually migrated the production database, so
the feature silently 500'd for the user in production despite passing every
local check. The CI workflow (`.github/workflows/ci.yml`) now also runs a
real `postgres:16-alpine` service so `npm run build`'s migrate-deploy step
has something to reach in CI too. If a future migration-related bug shows
up in production again, check the Netlify deploy log's migrate-deploy
output first, before assuming the code is wrong.

## Atom / Support Chat

Atom (`src/components/assistant/AssistantWidget.tsx`, `src/lib/assistant.ts`
for the Gemini call + system prompt) is a public, no-login-required chat
widget. Layered on top of it, entirely deterministic (never LLM-decided):

- Thumbs up/down under every reply (`/api/assistant/feedback`,
  `AssistantFeedback` table), changeable, not locked after one click.
- A triage: a thumbs-down or a plain-English "talk to a human" hands the
  conversation to `/api/assistant/escalate`, which creates an
  `AssistantEscalation` + seeds `SupportMessage` rows from the pre-handoff
  transcript, and notifies every admin (`Notification` type
  `ASSISTANT_ESCALATION`).
- From there the widget is in **live support mode**: it polls
  `/api/assistant/support/[id]` for new messages instead of calling the
  LLM. Senders are `VISITOR` / `ATOM` / `SUPPORT`, an admin's reply is
  always `SUPPORT`; the replying admin's real identity (`sentById`) is
  recorded for internal accountability only and is never present in
  anything the visitor-facing route returns. A signed-in visitor's thread
  is locked to their own session (`loadEscalationForVisitor` in
  `src/lib/support.ts`); an anonymous one trusts the unguessable escalation
  id as a bearer credential, same trust model as elsewhere in this app.
- Email to `music@bassnotepiano.com` (MX is Mailgun) arrives in the same tables
as an `EMAIL`-source thread (`AssistantEscalation.source`), shown in the Email
tab of `/admin/support`. A Mailgun route posts each message to
`/api/inbound/mailgun` (signature checked with `MAILGUN_SIGNING_KEY`, Message-ID
deduped, automated mail and rate limits dropped, `ingestInboundEmail` in
`support.ts` threads it by In-Reply-To/References then sender + subject).
An admin reply on an email thread is sent first as `music@` through Resend
(`sendSupportEmailReply`) and only stored if the send worked. Email threads are
never visible to the visitor-facing chat routes (`loadEscalationForVisitor` and
`/api/assistant/support/active` filter to `CHAT`). The old Gmail-script
`forwardStudioMail` bridge is gone; only `forwardPaymentEmails` remains.

The admin side is `/admin/support` (`src/app/(dashboard)/admin/support/`,
  `SupportThreadList.tsx` and `SupportThreadView.tsx` in `src/components/admin/`), a two-pane live inbox with
  polling, an unread indicator, and "Mark resolved." Replying again after
  resolved naturally reopens the thread.

**This has been fixed forward multiple times since it first shipped**,
commit history includes "Fix Atom getting stuck on a conversation support
already closed," "Support chat: fix stale thread switching, add permanent
delete," and "Fix support chat showing the wrong thread's messages while
loading." There's also a migration named
`add_assistant_conversation_history` after the original Support Chat one,
re-read `src/lib/support.ts` and the current `SupportMessage`/
`AssistantEscalation` shape directly before assuming the design above is
still exactly accurate; treat this section as "how it was built," not a
guarantee of the current byte-for-byte shape.

Atom's limits (`assertAssistantRateLimit`, `assertSuggestionRateLimit`) record a row FIRST and then count (a refused try takes its row back out), so a parallel burst cannot pass; anonymous visitors are keyed by `addressLimitKey` (an IPv6 address by its /64) and all of them together share `ANONYMOUS_ATOM_CEILING` (120 an hour, 600 a day; rows `anon:all`), so many addresses cannot run up the Gemini bill. Avatar upload links are limited per account (10 an hour, 25 a day) and each new link first clears that account's older avatar files that are not its picture (`pruneUnusedAvatars`).

When Gemini refuses or cannot be reached, `generateContent` throws a typed
`GeminiError` (`src/lib/atomFailure.ts`, classified as credits, key, busy or
other). The chat route answers 503 with `code: "atom_unavailable"` and a plain
message, and the widget then offers the handoff to a person. `recordAtomFailure`
(`src/lib/atomHealth.ts`) emails the owner at once for credits or key problems
(or after 5 temporary failures in 10 minutes), at most every 12 hours, with one
"answering again" email on recovery; the state is `atom-alert` rows in `JobRun`
and shows as an item in the admin alerts button ("Needs you").

A **separate** persistence mechanism now also exists for ordinary (non-
escalated) Atom chats, per the current system prompt in
`src/lib/assistant.ts`: a signed-in visitor's regular conversation with Atom
is saved to their account and readable under Settings → Privacy & Data,
auto-deleting after 30 days; an anonymous visitor's ordinary chat is never
stored server-side at all (only an escalated one is, via the mechanism
above, that's a deliberate, disclosed exception, since a human then needs
to read it). Atom currently teaches piano/guitar/bass only, drums and
voice are "coming soon" on the public interest-registration form, and the
system prompt explicitly forbids implying either is bookable today.

## Payment emails: how a bank email finds its payment

`src/lib/paymentEmail.ts` settles a payment only when the email's amount equals the
payment's exactly AND either the note carries that payment's reference code
(`paymentReferenceCode`, "BNP-" + last 5 of the id, shown on the pay screen) or the
sender is the account holder or a `PayerAlias`. A note naming a *different* payment's code
never matches by name. Two matches with no code settle nothing. A `PayerAlias` is created
only when an admin attaches an email by hand (`matchReceiptToPayment`), is shown and
removable on `/admin/users/[id]`, and needs two words. An email whose name matches exactly
one student's open payment but whose amount is different sends that student a
`PAYMENT_AMOUNT_MISMATCH` notice (routed to Mail). `job-watchdog` also reports a quiet
payment-email pipeline (`findPaymentPipelineProblem`), with a constant line so it alerts once.
Accounts now need a first and last name (`src/lib/studentName.ts`).

**A forwarded email that FAILS the sender signature check is still read** (`holdUnverifiedPaymentEmail`): if it carries a real payment's BNP code AND that payment's exact amount, that one payment moves to "waiting for your approval" with a note and an admin alert, and is never auto-approved; anything else is ignored with the old alert.

**No soft trust (removed 2026-11-30, Cloudflare security audit)**: an email Mailgun gave NO verdict on is never trusted, because everything left to read (the `d=` of a DKIM-Signature, Gmail's ARC header, an `X-Mailgun-Dkim-Check-Result` the sender wrote) is text the sender controls; it takes the hold path above, with "Gmail says the bank's signature passed" shown to the owner. A Mailgun "Pass" is trusted only when EVERY DKIM-Signature on the message belongs to the sender's domain (Mailgun's one verdict cannot say which signature passed, so a stranger's real signature beside a fake one in the bank's name is held). `ingestPaymentEmail` has no trust options any more, so a stored receipt is always a fully verified one. The Gmail backup script (`gmail-payment-forwarder.gs`, `gmailDmarcPassed`) reads only Gmail's own first `Authentication-Results` header (authserv-id `mx.google.com`, `dmarc=pass` for the From domain); the owner must paste the new version into script.google.com for that to take effect.

**Venmo is no longer accepted (2026-11-12, the owner).** The payment sheet offers Zelle only (no Venmo tab, link or QR), `submitZellePaymentReference` always stores `method = ZELLE`, and every sentence a person reads says Zelle. The `VENMO` enum value, the Venmo email parser and the "Venmo" label on old payments, receipts and history stay on purpose: rows and emails that already exist still have to read correctly, and a stray Venmo email is still understood. `NEXT_PUBLIC_VENMO_HANDLE` is no longer read.

**Sign in with Google (2026-11-12, `docs/GOOGLE-SIGNIN.md`, `src/lib/googleSignIn.ts`, `GoogleSignInButton`)** is a second way to get a session, switched on only when `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set. The NextAuth `signIn` callback in `auth.ts` runs `resolveGoogleUser`, which refuses an unverified Google email, an admin, a child account, a banned or payment-locked account; a never-confirmed password account is confirmed AND its password removed; a new person gets a student account with no password (they add one through Forgot password, and Settings says so). The credentials provider is still the only path for admins. Do not make Google bypass the admin two-step or the child rule. An existing account is matched by the EXACT email (only at gmail.com/googlemail.com may dots and plus tags differ, `sameInboxForSignIn`); never by the trial's `canonicalEmail`, which drops plus tags at every domain and would let name+x@ reach name@'s account. A Google session's own id (`sid`) is made in the `jwt` callback (`account.provider === "google"`) and recorded on the device there, because NextAuth does not pass the `signIn` callback's user object on when an adapter is set.

**Payment emails arrive by forwarding** (added 2026-10-10, `docs/PAYMENT-EMAIL-FORWARDING.md`): Gmail forwards bank/SoFi/Venmo mail to
the private address `pay-<PAYMENT_INBOX_TOKEN>@inbox.bassnotepiano.com`; a Mailgun route posts it to `/api/inbound/payments`, which
checks the private address, Mailgun's signature, a bank sender domain and the bank's own DKIM signature aligned with the sender
(`src/lib/paymentInbound.ts`), then calls `ingestPaymentEmail`. The Gmail script is the slow backup; both use the RFC Message-ID
(`normalizeMessageId`), so an email is counted once.

The owner's own transfers between their accounts (SoFi writes "sent to you by <owner name>") are skipped: `payments.ignoreSenderNames`
(Settings > Payments, full names only, exact match, a payment code in the note still wins), added to by "Always ignore this sender" on an
unmatched email (owner only, `ignoreSenderFromReceipt`), `src/lib/ignoredSenders.ts`.

## Curriculum access: live classes only (as of 2026-09-25)

The curriculum is **not sold on its own anymore.** It comes with live
classes, and the old $69.99 purchase is gone (`/billing/curriculum` just
redirects to `/billing/plans`). Access is *derived*, never a stored purchase:

- `src/lib/entitlementRules.ts` (pure, edge-safe) and
  `src/lib/entitlement.ts` (DB) resolve a student to `ADMIN | PAID | COMPED |
  TRIAL | NONE`. `PAID` = a Payment Plan with at least one approved
  installment, through the end of the paid period (+3 days grace). Cancelling
  keeps access to the end of the paid 4 weeks. A COMPLETED plan (every 4-Week
  one) does not advance `nextDueDate` on its last installment, so its paid
  period ends one 28-day cycle *after* it (easy to get wrong, it was).
- `User.hasCurriculumAccess` is now only the admin's complimentary override
  (`COMPED`). The migration cleared every existing flag (they were all free
  grants). The JWT's copy is display-only; the edge no longer gates scales.
  `getRoadmap`/`canAccessScale` in `src/lib/access.ts` (DB-authoritative) are
  the real gate, via `decideScaleAccess`.
- **Billing cycles are 28 days (decided 2026-10-24).** Every payment plan is billed every 4 weeks, never by calendar month: one payment covers exactly 28 days, so a cycle always holds exactly four of any weekday. `addBillingCycles` / `BILLING_CYCLE_DAYS` (`src/lib/billingCycle.ts`, tested) is the only place a cycle's length is defined; the paid period, the next due date and the credits' expiry all go through it, so never add months to a billing date. The price per payment did not change. The offer is worded exactly this way everywhere: billed every 28 days, and each bill pays for exactly 4 classes. Plans are NAMED 1 Month (no commitment), 3 Months (3 payments) and 6 Months (6 payments) (decided 2026-10-24: a 28-day cycle is sold as a month, off only by days), while billing copy says "every 28 days", never "monthly" or "4 weeks"; `termMonths` in the code means the NUMBER OF PAYMENTS, not months. The old fifth-class offer and free credit are switched off (`FIFTH_CLASS_RETIRED` in `paymentPlans.ts`; a fifth class already given is still honored). Migration `20261106000000_billing_28_day_cycles` moved plans that were mid-cycle onto 28 days (due dates, live credits, a bell notice each); `tests/db/billing28Migration.test.ts` runs that file against realistic rows. Referral discounts still last 3 calendar months (they are a promotion, not a bill).
- **Teacher-approved drip.** Full access opens Scale 1 only. Each next scale
  opens when the teacher approves it (`approveNextScale` in
  `src/lib/scaleApproval.ts`; Approve next on Admin > People, and Release in a Today class row or Needs you): eligible when the
  previous scale's checklist is complete and 7+ days passed since the last
  unlock; the admin can force past both. Approval sets
  `ScaleProgress.unlockedAt`, which only counts while entitlement is active.
- **Free trial**: every new account starts it when its email is CONFIRMED (`startTrialForEmail`
  in `verifyEmailAction`, not the register route; moved 2026-11-12 so the 3 days never run while someone waits for their code, and the once-per-inbox
  marker is only spent on a real inbox; accounts made before that keep the trial they already had): `User.trialEndsAt` (3 days, once per
  person and per inbox, never cleared; off with `trial.enabled`). Trial opens only Scale 1's first 3 lessons
  (`TRIAL_LESSON_COUNT`), no practice/quiz; locked lessons are sent to the
  client as titles only.
- **Yearly (`TERM_12`) is retired** for new enrollments
  (`isPlanTermOffered`), enum value kept for existing rows. Note that term
  discounts are still not a real commitment: a student can self-cancel.
- **Lesson files are served by the app** (added 2026-10-13, `docs/PRIVATE-LESSON-FILES.md`): the player and download links use
  `/api/lessons/[lessonId]/file`, which checks access (trial slice included), stamps the student's name and email on every PDF page
  (`lessonWatermark.ts`) and is never cached. Lessons live in a private bucket (`R2_PRIVATE_BUCKET_NAME`, `fileUrl` = `private:<key>`);
  until that is set and `scripts/move-lessons-private.mjs` has run, the old public addresses still work through the same route.

## One combined bill per cycle for a group (added 2026-11-02, `paymentBundles.ts`)

A group (family plan or parent mode) with two or more open 28-day bills pays ONE bill: a `FAMILY_PLAN_INSTALLMENT` payment owned by the group's payer, amount = the members' bills added up (a pause or discount just changes a member's own amount). Each member keeps their own bill row (it carries their credits and plan progress) but while it is open it points at the combined bill (`ZellePayment.bundleId`). `getOrCreateOpenInstallmentPayment` opens every started member's due bill, then `syncGroupBundle` builds, updates or dissolves the combined bill (fewer than two open bills, or a plan ended, dissolves it; a solo plan never joins one). Approving the combined bill (through `approveZellePayment`, so admin approval, auto-approval and bank-email matching all work) approves every member bill with `skipReceipt` and sends ONE receipt to the payer listing each person's part. A bank email is matched to the combined bill by the payer's name and the total; bundled member rows are left out of every matching query (`bundleId: null`). Revenue sums skip `FAMILY_PLAN_INSTALLMENT` rows so money is counted once (on the member rows); the admin list and a person's history show the combined bill, not its members. Only the payer ever pays or submits: a member (a child) is refused server-side and never sees a pay button, and the daily installments job notifies the payer with the pay button and, in a family group (not parent mode), the other members at the same moment with "nothing for you to pay". Refunding the combined bill refunds each member bill. `expireSettledGroupStarts` (daily `credit-expiry`) closes a group's combined FIRST payment once every member is already paid.

## Owner controls for money (added 2026-11-02)

Owner only, all audited (`payment.refund-undone`, `payment.cancel-bill`, `plan.progress`): **Undo refund** on a refunded payment in Billing > Payments (`undoRefundZellePayment`; optionally gives back the credits the refund took and runs the plan again if the refund ended it; classes canceled with it are not restored; a refunded combined group bill undoes every member bill). **Cancel bill** closes an unpaid or rejected bill as EXPIRED and keeps the record (`cancelOpenBill`; Delete still removes a row). **Plan progress** on the student page (`setPlanProgress`, `AdminPlanProgressButton`) sets bills paid and the next bill date with none of the bill-date limits (any date, a past one too; a finished plan reopens), closes unpaid bills, and never touches credits or booked classes. Refund a bill without ending its plan and the admin is warned the plan still counts it.

**Money check** (Admin > Billing > Check, `/admin/money-check`, owner only, `src/lib/moneyCheck.ts`): lists what does not add up (a plan whose bills paid differs from its really paid bills, an open bill nobody owes, a group's combined first payment still open though every member paid), each with a two-step button (`applyMoneyFix`, re-checks first, quiet: the student is not told). Run against the live data on 2026-11-02 after the manual fixes it found nothing. A new kind of check goes in `findMoneyIssues` with a test in `tests/db/moneyCheck.test.ts`.

## Family plans (added 2026-10-14, `docs/FAMILY-PLANS.md`)

2 to 8 accounts (`MIN_FAMILY_MEMBERS` / `MAX_FAMILY_MEMBERS` in `classCreditPricing.ts`, shared by the form and the server), one `PaymentPlan` each at the family rate (`FamilyPlanGroup`), all created in one transaction (any member that cannot start
stops everyone). The payer pays one combined `FAMILY_PLAN_START` first payment whose approval starts every plan at once; from month two each
member has their own bill. Only the payer's bank account settles family money (`familyPayerOf`). A failed start lapses the whole group.
The old one-payment `FAMILY_BUNDLE` page now redirects to `/billing/plans`.
A subscribed payer switches in (`FamilyPlanGroup.replacesPlanId`): password plus emailed code, the old plan runs until the combined payment is
approved and is then replaced in the same transaction. A member leaving one short of two bills the survivor at the solo price; the payer
leaving ends the family (members keep the month paid). One family change per `family.changeCooldownDays`.

**Nobody is put on a family without saying yes (2026-10-24, `familyInvites.ts`, table `FamilyInvite`).** The payer invites an existing account from the plan form (or the switch panel); the invitee sees Accept / Decline on their own Billing > Plans screen (`FamilyInvitesPanel`) and gets a bell notice. `createFamilyPlans` refuses unless every other member has an ACCEPTED invite from THIS payer made within `FAMILY_INVITE_DAYS` (7); the invites are deleted when the family is created, so a yes starts one family only. A decline blocks asking again for 30 days. Nothing (no plan row, no held slot) exists for an invitee until they accept and the payer pays.
**Two more guards in the same place**: `assertNotHoardingTimes` stops anyone who started `MAX_UNPAID_STARTS_PER_WEEK` (3) plans in 7 days without paying one; and the screen sends the first payment it showed (`expectedFirstPaymentCents`), the server refuses with `PRICE_CHANGED_MESSAGE` if the real price differs and the screen reloads the prices. The live account check (`familyMemberCheck.ts`) answers a banned or admin email exactly like a missing one.

## Contacts and soft holds (added 2026-10-20)

Admin > People (`/admin/users`, one page since 2026-11-10: Accounts and Contacts were merged; `/admin/contacts` only redirects, its detail pages and actions stay; `src/lib/contacts.ts`, `DirectorySection`) lists every account, then under "Not signed up yet" the people with no account, with pills Class form and Added and an Add person button. The directory is one list of everyone: accounts (classes taken, next class,
the weekly time a payment plan reserves), people who sent the class form and have no account (`ClassRegistration`, shown as "Class form" with Call / Text / Email and Remove), and people added by hand (`Contact`, with a status, notes
and a `ContactSession` log of the days they took a class). A `SlotHold` keeps one weekly hour (schedule + `chunkIndex`, optional `until`) for a
contact. It is a reminder only: nothing in `classSchedule.ts` reads it, so it never blocks a booking. Every admin time picker shows it
("Held for X") and asks before taking it: Book a class and Reschedule on the student page, Set up plan and Weekly time (`holdAppliesTo` in
`slotHolds.ts`). A hold for the same email is preselected in Set up plan and released when the plan is set up. Admin only; students never see a
contact's name. A contact with an account appears once in the list (merged by email).

## No class applications (removed 2026-11-09)

The public class form (`/classes`, `submitClassRegistration`) only collects details: there is no approve or reject, no Applicants page
(`/admin/students` redirects to `/admin/contacts?show=application`), no auto-approve switch, and nothing counts "applications" anymore.
The visitor sees the smiling `PianoCat` ("An instructor will reach out to you soon"), the owner gets the `NEW_REGISTRATION` alert, and the
teacher reaches out outside the app from the Contacts entry. The free trial no longer waits on an approval: every new account gets it.

## Daily practice in the admin (added 2026-10-14)

The teacher sees each student's daily 10-minute finger practice (`FingerPracticeDay`) in two places, read only: a "Daily practice" card
on `/admin/users/[id]` (30-day dot strip, streak, minutes this week) and an "x/7 practice" figure plus a "Not practicing" tab on the People
list (`/admin/users`). Practice is only expected of people with full curriculum access who are not the admin. Logic is in
`practiceActivityRules.ts` (pure) and `practiceActivity.ts` (queries).

## Phone numbers (added 2026-10-09)

Everyone is asked for a phone number (sign-up form, a top-of-screen banner for older accounts at most once a day, Settings → Account).
By default it is **kept as typed and not verified**: `assessPhone` (`src/lib/phoneValidity.ts`, libphonenumber
metadata) checks it could really exist (real area code, right length, no filler or 555-01xx numbers). That
proves nothing about the line being active or theirs; only a text code or a paid line lookup can.

- `User.phone` IS unique (one number, one account), so nobody can put an enrolled student's number on their own account; the cost is that whoever types a number first holds it, so an admin can clear one on the student page (`adminClearPhoneAction`). `phoneVerifiedAt` is set only by text confirmation.
- **Payment sheet** (`ZellePaymentModal`) asks for the phone BEFORE showing the code. The number must equal the paying account's own (`checkPaymentPhone`, live server check behind the green check; the sheet only ever gets the last four digits), or, for an account with none, be real and untaken, typed twice, and is then saved to the account. It is stored on `ZellePayment.senderPhone`. Owner setting `payments.askPhone`.
- **Payments** (`src/lib/paymentEmail.ts`). The bank emails (SoFi for Zelle, Bank of America, Venmo) carry the sender's
  full legal NAME, the exact AMOUNT and the sender's NOTE; they do NOT carry a phone number (checked against a real SoFi
  email, 2026-10-09). SoFi's wording ("The $X sent to you by NAME will be automatically deposited...", note below it) is
  read from the BODY by `parseSofi`; the subject is not relied on, and the Gmail script finds SoFi mail by that
  sentence. A bank email claims an open payment, strongest first: `code` (BNP code in the note), `name`
  (`namesMatch`: case-insensitive, middle names, initials, at least one whole word), `phone` (only if an email ever
  shows a whole number equal to the one typed for the payment), `amount` (the exact amount alone: exactly one payment
  open for it, opened within 3 days, the note does not name another payment, the sender is not a known person on
  another account; owner setting `payments.matchByAmount`, on by default). Prices end in .99, which nobody sends by
  accident. `phone` and `amount` clears are left UNCHECKED (`checkedAt` null) so the owner reviews them, and
  `ZellePayment.matchedVia` records which way in was used (shown in the admin queue). A name match whose phone
  disagrees is held for an admin. Phone-at-payment (`payments.askPhone`) is OFF by default since emails have no phone.
  Hardening (2026-10-09): the same softer rules (typo'd code, exact amount alone) also run when the student submits
  AFTER the money email arrived (`settleWithStoredReceipt`), so the order does not decide the outcome; one student's
  look-alike open payments (same amount) clear oldest-first (`oldestOfSameStudent`, flagged unchecked); a note code
  one typo from exactly one same-amount payment and not equal to any open payment's code clears as `codeTypo`
  (unchecked); the Venmo note falls back to a line with the code or "Bass Note Piano"; and a bank email that looks
  like a payment (has a $ amount) but cannot be read raises the admin alert `PAYMENT_EMAIL_UNREADABLE` once per email
  (marker rows `payment-email-unreadable:<id>` in AppSetting) and ingest answers "unreadable".
- **Optional text confirmation** (owner setting `phone.verifyBySms`, OFF by default, needs `PLIVO_*` env):
  shared code system with `VerificationPurpose.PHONE_VERIFY`; `src/lib/sms.ts` talks to Plivo Verify, which makes,
  texts and checks the code (we store only a session row). New accounts made while it is on get
  `phoneRequired` and are sent to `/verify-phone` by `(dashboard)/layout.tsx` and `onboarding/page.tsx`. Without
  Plivo keys in production it can never turn on (`smsAvailable()`), so nobody gets locked out. In development
  the code is printed to the server log. There is NO free production SMS service.
- Settings (`/account`) has one "Account" choice that holds every account item in groups (profile, contact,
  sign-in and security, connected accounts, classes and reminders, family and offers, privacy and data incl. download, delete;
  regrouped 2026-11-10, each card showing its current value under its title). The content is rendered
  twice (desktop column and phone slide-over), so never use DOM ids inside it.

Top-of-screen banners (`IosBanner`, `TopBanners` in `components/ui/`, mounted in `(dashboard)/layout.tsx`) look like an iPhone
notification and show one at a time, **only on Home and at most one per slot in all (2026-10-30; the practice banner never shows, Home's hero says it)**, only while the tab is visible and never over the tour or the "what's new" popup. **Each banner (phone number,
Discord, practice) pops up at most once per slot, four slots a day six hours apart from 8am: 8am, 2pm, 8pm and 2am by the viewer's own clock** (since 2026-12-23, friction pass, docs/FRICTIONS.md: ONE slot a day, from 8am, so a banner shows at most once a day)
(`src/lib/bannerSlots.ts`; the slot a banner last showed in is in localStorage `bnp-banner-slot-<kind>`). Every time one pops up the browser tells
`/api/me/banner-notice`, which keeps that reminder in the person's bell (`BANNER_PHONE` / `BANNER_DISCORD` / `BANNER_PRACTICE`, grouped under
Reminders, once per banner per slot, `src/lib/bannerNotices.ts`), so closing the banner never loses it. The owner settings `discord.promptRepeatMinutes`
and the practice repeat minutes no longer set the timing (the slots do); `phone.promptSeconds` and the `discord.prompt*` lengths and on/off switches still apply.

## Staying in sync across the app (added 2026-10-10, `docs/SYNC-AUDIT.md`)

- **One credit is one 45 minute class.** Balances are STORED in half-classes (`CREDITS_PER_CLASS`). Never show or accept a stored
  number: convert with `storedToCredits`, `creditsToStored`, `creditsLabelFromStored`, `formatCredits` (`classCreditPricing.ts`).
- **Shared live status:** the top bar credit badge (the 21st.dev "Bubble Button") and the Discord, practice and phone banners read
  `useMeStatus()` (`MeStatusProvider`, `/api/me/status`). Anything that changes credits, the Discord link, practice, a message or a
  notification calls `announceChange(...)` from `src/lib/liveEvents.ts` right after its action (`messages`, `notifications`, `status`, `page`,
  or the `payments` and `booking` shortcuts) so the badges and the page update at once; see the last section of `docs/SYNC-AUDIT.md`.
- **Discord connected = the stored `discordId`** (`discordLinkState`), never the name. Every connect, disconnect and ban calls
  `revalidatePath("/", "layout")`; admin, payment, plan, credit and account actions do the same, so no screen keeps an old value.
  `staleTimes.dynamic = 0` stops the browser reusing a visited page.
- **Closing a plan closes its unpaid bill** (admin cancel, self cancel, lapse, ban). A payment already submitted stays for review.
- **User switches decide what they see.** `emailPreferences.ts` maps each kind of notice to its switch (payments, account updates, social, class updates, practice and class reminders); never send or show a notice around a switch (a payment result they are waiting on is the one documented exception). Practice and class reminders are turned on for everyone who subscribes (a data migration for those already subscribed, and `createPaymentPlan` for new ones, once, so a later opt-out sticks). The practice banner is a practice reminder: it needs the owner's `reminders.practiceEnabled` and the person's own reminders switch. A banned account is sent nothing.
- **New notices** live in `studentNotices.ts` (+ `trialNotices.ts`, run by the daily credit-expiry job). Add a new student-facing
  event there, with a `NotificationType` (enum migration), its CTA in `notifications.ts` and its category in `NotificationBell.tsx`.

## Sidebar spotlight, devices and follow-ups (added 2026-10-21)

- **Sidebar spotlight** (`SidebarSpotlight`, `src/lib/sidebarCards.ts`, `/api/me/sidebar`): the bottom of the desktop sidebar shows one card at a time (dots step
  through the rest): Discord invitation until linked, next class countdown, low credits, scale unlocked / waiting, streak, continue lesson,
  friends practicing; admins get jobs stopped, needs-you counts and today's classes. Each is a true fact with one tap; add a new kind to the `SidebarCard` union.
- **Signed-in devices** (Settings > "Where you are signed in"): `KnownDevice` rows (browser + OS, never the IP) with city/region/country from the host's geo headers
  (`placeFromHeaders`, Netlify `x-nf-geo` is unverified in production), `signedInAt`, and `lastSeenAt` touched by `/api/me/status` (about once a minute per open tab).
  Active = checked in within 5 minutes. "Sign out other devices" deletes the other rows. Sessions are JWT, so there is no per-device sign-out.
- **Follow-ups** (`adminFollowUps.ts`, the Follow up list on the Overview (`FollowUpList`, every reason; People > Accounts no longer lists them, only its filter tabs) + morning email; one-click reminders in `followUpReminders.ts`): overdue bills, not practicing, trial ending, credits
  expiring, Discord not linked. A reminder uses fixed wording, re-checks the reason, goes once per person per reason per day, and is audited (`followup.reminder`).
- **Session lookup cache**: `loadEntitlementsBounded` remembers a user's entitlements for 5 seconds per server (sign-in and `update()` read fresh; the ban check is live).
- **Admin student page** has Overview / Learning / Classes / Money / Support tabs; sections stay mounted (hidden), the tab is kept in the URL hash.
- **Top banners** never ask for what the screen already shows (`alreadyShown` in `TopBanners.tsx`): no Discord banner on Lessons or at desktop width (the sidebar card
  carries it), no practice banner on Practice, no phone banner on Settings.

## Email opt-out, Atom notice, accessibility (added 2026-10-21)

- **Unsubscribe**: every email a switch governs (anything sent through `createNotification` with an `emailCategory`, announcements and admin messages, payment-plan
  bills) carries a signed link (`src/lib/unsubscribe.ts`, HMAC of user + category, no sign-in) to `/unsubscribe` (a page that only asks) and a `List-Unsubscribe`
  one-click POST header to `/api/unsubscribe` (the only thing that changes a switch). Sign-in codes, security alerts, the welcome email, applicant replies and owner
  emails carry none, on purpose. Pass `unsubscribe: { userId, category }` when adding a new email of that kind.
- **Atom** shows one warning line before anyone types (the footer: "AI assistant. Don't share passwords or card numbers.") and the rest of the
  notice (what Atom is, that words go to Google, 30-day history, shared with the team on handoff) behind the "i" next to it, in `AssistantWidget.tsx`; keep it
  in step with `PrivacyContent.tsx` and the privacy summary in `assistant.ts`. Opened from the sidebar's Ask AI on a computer, the window sits above that
  button with a pointer (`openAtom(anchor)`).
- **Emails to many people go through an outbox** (2026-12-11, `src/lib/emailOutbox.ts`): an announcement writes every bell notice in one `createMany`, and an admin message to several people writes its Mail first; their emails are queued as one `email-outbox:` row in AppSetting and sent by the background function `email-outbox-background` (15 minute limit), in steps that save how far they got BEFORE each send, so a stopped run repeats nobody. One runner at a time (a lease row). The watchdog (every 30 minutes) and the daily cleanup send whatever is left. The same announcement or message from the same admin again within 10 minutes is not sent twice. The daily cleanup also deletes Atom limit rows after 2 days, failed sign-ins after 30, and stale `catch-up:` and `job-run-now:` markers (`purgeStaleRows`, `src/lib/cleanup.ts`).
- **Scheduled announcements** (2026-12-23, friction pass): Admin > Inbox > Messages > Announcements has "Send on". A later day saves the announcement with `startsAt` (8am ET that day) and nothing else: no bell entries, no banner, no email. `publishDueAnnouncements` (run by `job-watchdog` every 30 minutes) claims it once (`publishedAt`), writes the bell entries, and queues the emails if `emailOnPublish`. Every reader of announcements must skip one with `startsAt` set and `publishedAt` null. Tested in `tests/db/scheduledAnnouncements.test.ts`.
- **Email record** (`EmailLog`, `src/lib/emailLog.ts`): every email `sendEmail` sends, fails or skips (staging, no key in dev) and every one a
  person's switch or a ban stops (`maybeSendEmail`) gets a row: address, subject, status, reason, never the body. Resend's signed webhook
  (`/api/webhooks/resend`, `RESEND_WEBHOOK_SECRET`, `verifyResendSignature`) moves it to delivered, opened, clicked, bounced or spam
  (`nextEmailStatus` never moves backward). Shown as the Email channel on Admin > Inbox > Sent; the daily `credit-expiry` job removes rows after 180 days.
- **Admin alerts**: an admin's sidebar holds the admin sections, so their spotlight cards (Discord, stopped jobs, waiting counts, today's classes) live in the
  alerts button by the profile picture (`AdminAlertsButton`, `SidebarSpotlight mode="list"`); students keep the cards at the foot of the sidebar.
- **Accessibility**: run axe-core (WCAG 2.2 AA + best-practice) against the signed-out pages, Home, Lessons, Settings, Billing and the admin screens after UI changes.
  Custom modals must use `useDialogFocus` (focus in, Tab trapped, Escape, focus back). Never put `aria-label` on a bare `p`/`span` without a role; icon targets are at
  least 24px; links inside running text are underlined.

- **Security policy reports** (`CspViolation`, Admin > Security, owner only): the strict Content-Security-Policy still runs report-only. `/api/csp-report` counts each report by rule, what was blocked (host only)
  and page (path only), capped at 500 rows; the page separates real findings from visitors' own browser extensions (`isBrowserNoise`) and says whether it looks safe to enforce (no real finding in 3 days).
  Turning enforcement on is a small follow-up (swap `Content-Security-Policy-Report-Only` for the enforced header in `middleware.ts`) once that page has stayed clean for several days of normal use.

- **Polling budget** (each open tab costs server work): one shared status poll a minute (`MeStatusProvider` / `/api/me/status`, now also carrying `unreadMessages` for the dock and sidebar badge, so there is no separate unread poll),
  the sidebar cards every 3 minutes and only at lg width, `AutoRefresh` every 90 seconds (a full server render each time). Every timer skips a background tab. A new poller should join the shared status or follow the same rules.
  Since 2026-12-11: the status also carries `unreadNotifications` and `unreadMail`, so the bell has no poll of its own (it loads its lists only when its panel opens, or on hover or focus just before, and again when a count rises); the status is fetched once per page change (coalesced, nothing on mount); the owner's attendance panel polls only while open (once on load for its badge, again on return after 5 minutes); `usePoll` skips hidden tabs; `PreloadPages` warms the main pages once after load and again only when the tab comes back after 5 minutes, never on a timer.
- **Frequent scheduled jobs must be nearly free when idle** (2026-11-11; Netlify bills function time in credits, and `discord-class-channels` runs 43,200 times a month). It makes one quick check first (turned on, any call open, test call waiting, any class about to start, the last one through `needsCallWhere`, shared with the real run) and stops there when all say no: no owner lookup, no Discord request, no cleanup write. `runJob`'s `quietWhen` also remembers per server that a recent run row exists, so an idle run skips that read. Turning `discord.enabled` off, or pausing the job under System > Automatic tasks, still works and costs one read per run. A new job that runs every few minutes should have the same shape; `tests/db/discordIdle.test.ts` shows how to prove it. Since 2026-12-11 an idle frequent job also RESTS in memory on that server (`restJob(name, until)` in `jobRun.ts`, at most 90 minutes): until then a run answers "resting" with no database call at all, so Neon can sleep. Discord rests until the next class's channel opens (at most 8 minutes), class reminders until the next reminder (at most 30), job catch-up until its next check; Run now and a failure wake it (`wakeJob`). A job without `quietWhen` writes a start row first ("Started and has not finished") and turns it into the result, so a run killed at a time limit shows as failed once `RUNNING_GRACE_MS` (20 minutes) passes, and a catch-up claim older than 2 hours can be taken again.
- **Orange text** is `text-signal-fg`, never `text-signal` (that class no longer exists): it is a deeper burnt orange in the light theme and a lighter one in the dark theme, so it passes contrast in both. Backgrounds and borders stay `bg-signal` / `border-signal`, and a label on an orange fill is `text-signal-ink` (Mellow White, 4.8:1; black on this orange is only 4.3:1, and globals.css turns a stray `text-white` / `text-slate-950` on `bg-signal` into the ink).

- **Pull to refresh** (`PullToRefreshMain`, touch screens only): the finger drives the page and the spinner through refs (no React state per touch move), on a rubber-band curve, with the
  browser's own bounce switched off while pulling (a non-passive `touchmove`). Twelve spokes light up as you pull and become the fading ring while it refreshes (the "iOS Spinner" idea from
  21st.dev, which has no pull-to-refresh component of its own). It refreshes the page's data in place (`router.refresh`) and tells the badges to look again. Always check a screen built for
  the computer at phone width too (390px and 320px) before calling it done.

## Rolling numbers, plan cards and "i" hints (added 2026-11-11)

- **Rolling numbers** (`RollingNumber`, `NumberTicker`): each digit is a CSS reel, a transition on `transform` (the compositor runs it), never a framer-motion spring per digit: a pricing grid holds a hundred digits and the Just me / Group flip changes most of them, and as springs it froze the switch. A reel owns a hidden "0" in normal flow that gives it its width, height and baseline; with only an absolutely positioned strip inside, the browser takes the BOTTOM of the box as the baseline and every digit rides too high. Clip with `clip-path`, not `overflow` (a box that clips with overflow takes its bottom edge as its baseline too). Every piece shares one line height and `align-items: baseline`. `text-decoration: line-through` does not paint through these boxes, so an old price uses the `strike` prop.
- **Plan cards** (`PaymentPlanTierGrid`): plain grey tiles like the demo (2026-12-11, the owner: "make the real app the same as the demos"; the plan colours and rising stars are gone); 6 Months is the one soft red highlight (`clean-highlight`) with the solid red button, the others have a grey button. The Just me / Group switch reads the picked value while the cards read a `useDeferredValue` copy, so the switch answers at once. In Settings (`narrow`) the plans are stacked, never a swipe carousel; only the public pricing page's phone view is a carousel. The colour fades are `--tier-fade` (320ms).
- **"i" hints** (`Hint`, `src/lib/hintPlacement.ts`, tested): the popup is a portal with fixed position, placed against the SCREEN (it slides, flips above or below and shrinks), so it can never leave the screen or be cut off by a card; it closes on scroll or resize. Never position a popup by hand with `left-0` or `right-0` next to an "i". **An "i" never carries a screen's own message (2026-11-12, the owner: "some i icons are really not supposed to be there").** An empty state, an error, a status, an instruction, a field's help, a page's description, a locked page's reason: those are content, so they are written on the screen in plain text or not at all. A consequence that costs money or cannot be undone (a ban, a credit spent, a bill date moved) is a short plain line beside the action. An explainer for a tool the owner built and uses every day is deleted. A sweep removed 91 of them; the ONE left is Atom's privacy notice, which is a legal disclosure kept in step with `PrivacyContent.tsx`. Do not add a new `<Hint>` without asking: if the words matter, show them. `EmptyState` renders its description as text. The Settings > Membership page has no "i" icons for the same reason.

## Pricing and personal discounts (added 2026-10-21)

- **Prices are the owner's numbers** (Admin > Pricing, owner only, `src/app/(dashboard)/admin/pricing/`): monthly plan price, 3 and 6 month discount %, family extra %, extra class price,
  fifth class price. They are settings (`pricing.*`, plus `payments.fifthClassPriceDollars`), read with `getPricingConfig()` (`src/lib/pricing.ts`). The math is still the pure
  `calculatePaymentPlanRate` / `calculateFamilyBundleTotal` in `classCreditPricing.ts`, which take a `PricingConfig` (default `DEFAULT_PRICING` = today's prices): never hard-code a price,
  pass the config. Server pages hand it to client components as a prop, or through `PricingProvider` / `usePricing()` in the signed-in layout. A plan keeps the price it enrolled at, so a
  price change affects new plans and plan changes only.
- **Public pages read the same settings** (2026-12-11): the Terms, the FAQ and the pricing page take a `PublicPolicy` from `getPublicPolicy()` (`src/lib/publicPolicy.ts`, pure helpers in `publicPolicyRules.ts`: extra class price, cancel cutoff hours, trial on/off and length), so their words follow Admin > Pricing and Settings. Never write one of those numbers into page copy.
- **Personal discount** (`AccountDiscount`, one row per account, `src/lib/accountDiscounts.ts`): 1 to 90 percent off a SOLO plan. `discountedPlanPriceCents` (nearest dollar, a cent under). Setting,
  changing or removing it rewrites the account's running solo plan (`installmentAmountCents`, the one price bills read) and its unpaid, not-yet-submitted bill, and tells the student; the
  price before the discount is kept in `PaymentPlan.listAmountCents` so removing it restores the signed-up price exactly. New plans and term changes apply it (`createPaymentPlan`,
  `changePaymentPlanTerm`). Family plans keep the family rate and are left alone. All of it is audited (`pricing.update`, `pricing.discount.set/clear`).

- **Emailed links are for one person**: `tagAppLinks` tags every page link in an email (only `/api` and files are left alone, sign-in and reset steps included) and
  the middleware stops a different signed-in account on ANY tagged page, public ones like `/unsubscribe` too, with the "Sign in with the right account" screen
  (`/wrong-account`; a public target simply opens once they sign out). Any link the app builds from inside a page that is about another person (such as the
  unsubscribe confirmation's settings link) must carry their tag too (`settingsLinkFor`).

## Abuse guards (added 2026-10-12, `docs/ABUSE-AUDIT.md`)

One free trial per inbox forever (`trial-used:` marker, plus tags dropped at every domain); an unpaid first bill releases the weekly
time after `payments.firstBillLapseDays`; new lesson files get a random key. Read `docs/ABUSE-AUDIT.md` before changing money,
booking or access code: it lists what was checked and the business decisions left open.

## Sign-up and first-run friction (added 2026-11-12)

Fixes from a review of everything a new user hits between "Create account" and the first lesson. The shape to keep:

- **Sign-up page** (`(auth)/register/page.tsx` is a small SERVER page that reads `trial.enabled` / `trial.days` and renders the client `RegisterForm.tsx`; `force-dynamic`). Since 2026-11-15 (owner: "that long text has to go") the card is only: the title, "Sign up with Google", "or", Full name, Email, Password, Confirm password, the button, one small "By creating an account you agree to the Terms and Privacy policy" line (it replaced the terms checkbox, which only the browser ever checked), and "Have an account already? Sign in". Both password boxes take paste and password-manager autofill (`new-password`; changed 2026-12-23 in the friction pass, docs/FRICTIONS.md #4: blocking them broke password managers). The rules show up beside the fields while typing (the password checklist, the name check). The referral hint (only for an invite link) names plans the way the rest of the app does ("3 Month or 6 Month").
- **The captcha says when it cannot load** (`TurnstileWidget` reports a `CaptchaState` through `onState`: off / loading / ready / blocked; the script's `error`, a 12 second wait or the widget's `error-callback` mean blocked). Blocked shows plain words and "try again" under the widget, and the sign-up button is switched off; a tap before the token arrives says "one moment" instead of sending a request the server must refuse. `ClassRegistrationForm` gets the message too.
- **Going Back from "verify your email" keeps the form** (`src/lib/signupDraft.ts`, sessionStorage, name and email only, NEVER the password; cleared once the email is confirmed).
- **"Wrong email? Change it"** on the verify screen (`changeSignupEmailAction`): only for an account that has never been confirmed, proved by the password chosen at sign-up, checked server-side on every call; one error for a wrong password, an unknown address, a confirmed account and a banned one (no probing); rate limited per old address and per network; the old address's open codes are closed in the same transaction as the move.
- **Who keeps the password when an email is confirmed** (`src/lib/pendingSignup.ts`; fixed 2026-11-12, in two rounds, after a security review). Before, registering again over an unconfirmed address overwrote its password on the spot, so a stranger typing someone's address could set the password the real owner then confirmed; and a stranger who registered the address FIRST kept the password the owner later confirmed. The rule now: **a password survives the confirmation of an email only if the browser that set it proves it**; every other confirmation proves the inbox but FORGETS the password on file (replaced by a hash of a random secret, `unusablePasswordHash`; the person signs in with "Email me a code instead" or "Forgot?" and `verifyEmailAction` returns `passwordForgotten`, which the verify screen explains). How: every code issued for an EMAIL_VERIFY (register, first or again; log in to an unconfirmed account; Resend; change email) carries a payload `{ name, passwordHash, claimHash }`, and the browser that asked is handed the random `claim` whose hash that is (localStorage `bnp-signup-claim`, tied to ONE email, 24 hours, `signupDraft.ts`). `verifyEmailAction(email, code, claim)` applies the password whose claim the browser presents, looking in the code's own payload and in any earlier code for the same address in the last day (so a stranger's newer code does not cost the owner their password), and only while the account is still unconfirmed (`emailVerified: null` in the write itself). A register call writes nothing to an existing account, asks for the code first (so a code limit answers 429 and writes nothing; it used to be a bare 500) and answers in the same shape whether or not an unconfirmed account existed. **There is NO exception for a code without a readable payload** (an old code, or a payload made unreadable on purpose: a name over 200 characters once did exactly that and let the stranger's password survive): it forgets the password like any unproven confirmation. Names are capped at `MAX_PERSON_NAME_LENGTH` (120) where they are accepted and `pendingSignupPayload` clamps what it stores, so a payload always reads back. **Any new place that issues an EMAIL_VERIFY code must carry a payload and hand the browser a claim, or its confirmation will clear the password.** A code works only for the account still at the address it was sent to: `changeSignupEmailAction` closes EVERY open code for the account (any purpose, `userId` or old address), `resetPasswordAction` and the sign-in `authorize` step refuse an account that has left the code's address, and a banned account that never confirmed is not confirmed by a code (`verifyEmailAction` writes `emailVerified` only in its one conditional update). Tests: `tests/db/movedAccountCodes.test.ts`. Tests: `tests/db/signupClaim.test.ts`, `tests/db/signupFlow.test.ts`, `tests/pendingSignup.test.ts`, `tests/signupDraft.test.ts`.
- **The scholarship link follows the plan length**: "Have a scholarship code?" on the plan screen shows only while 6 Months is chosen (`showScholarshipClaim` in `planCheckout.ts`, which reads `SCHOLARSHIP_TERM`), never for 1 or 3 Months, and never for a group or parent plan. On a group or parent plan each PERSON has their own code button instead (see "Scholarships on group and parent plans" below). Since 2026-12-23 (friction pass) a solo plan on 1 or 3 Months also shows one quiet line, "Have a scholarship code? It is for the 6 Month plan", so the way to a scholarship is not hidden; the claim itself is still 6 Months only.
- **Usernames**: the rules have no database in them and live in `src/lib/usernameRules.ts` (`usernameProblem`, `usernameCandidates`, `numberedVariants`); `social.ts` re-exports them. The first wizard step now refuses every name the last step refuses (reserved words are matched as SUBSTRINGS, so "badminton" and "atomic" are refused; that is the policy, not a bug). The wizard offers free names built from the student's name (`suggestUsernamesAction`, also after a refusal), and a username error on the last step sends them back to the first step where the field is.
- **Drums and Vocal stay switched off as an instrument** (see `INSTRUMENTS_COMING_SOON`: a clickable "coming soon" read as a bug). Instead the wizard has a separate "tell me when it opens" tick (`src/lib/instrumentInterest.ts`): a student who ticks one and picks nothing else is saved as Other, and an INTERESTED `Contact` (source `WAITLIST_SOURCE`) shows on Admin > People with the instrument beside the name (merged by email with their account, instrument only; the note is on the contact's own page under Added). No migration. Deleting the account removes only the entry this feature made.
- Tests: `tests/db/signupFlow.test.ts` (trial timing, the 429, the email change, usernames, the list), `tests/usernameRules.test.ts`, `tests/signupDraft.test.ts`, `tests/instrumentInterest.test.ts`.

## Passwords (added 2026-10-11)

New passwords need at least 8 characters and one special character (`src/lib/passwordRules.ts`); a number and mixed case only
make the strength bar fuller. The sign-up, reset and change-password screens show the 21st.dev "Password Strength" bar and
live checklist (`components/ui/password-strength.tsx`) from the same rules, and the register route, the reset action and the
change-password action enforce them on the server. Older passwords are never rejected at sign-in.

## Back buttons and the dock (added 2026-10-14)

Every page-level Back button is a `BackLink` (`components/ui/BackLink.tsx`): it goes to the page the person was actually just on
(`router.back()`), and uses its `href` only when there is no earlier page in the app (opened directly). `NavTracker` (in `providers.tsx`)
records the visited pages (`lib/navHistory.ts`). Never hard-code a Back destination with a plain `Link`. The bottom dock is always visible on
every device (the desktop proximity reveal is gone); the main scroll area keeps `pb-32` at every width so nothing is left under it (an
`md:py-10` once overrode the bottom padding and let the dock cover the end of long pages).

## Top bar by screen size (added 2026-10-10)

Under 768px (phones) the bar shows only the logo, the credit badge, Ask AI and the profile picture; every other button (Admin or
Live classes, notifications and mail, and for the owner student notes and class attendance) is listed in the profile menu
(`ProfileMenu` `appExtras`), with their counts on the picture. At 768px and up (tablets, computers) all buttons stay in the bar.
It is pure CSS (`hidden md:contents`), so it follows the window as it is resized. The hidden buttons stay mounted: the menu opens
their panels, and they report their counts, through window events (`topBarEvents.ts`).

## Account bans (added 2026-10-10)

`User.bannedAt` (+ private `bannedReason`) is set by `banUserAction` (`admin/users/[userId]/actions.ts`, the red "Ban" item at the end
of the Account card's "Manage" menu on the student page (moved there 2026-11-10 so the rarest action is no longer the loudest), with a confirm step; "Lift ban" reverses it; both audited as `user.ban` /
`user.unban`). Never for an admin or for yourself. A ban bumps `sessionVersion` (ends every open session) and
`getServerAuthSession` also refuses a banned account on its next request. Every sign-in route ends in the credentials
`authorize` in `auth.ts`, which throws `BANNED` for a banned account; `loginStepOneAction` says it after the right password
only (so it cannot reveal which emails are banned). The sign-in screens show `BANNED_MESSAGE` (`src/lib/ban.ts`) in red.
A ban is a termination (`banAccount` in `src/lib/accountBan.ts`, one transaction): it also cancels their active payment plans and every booked class (reason "Account banned", so no job re-books them), closes unpaid bills, ends complimentary access and the trial, clears and kicks their Discord link (best effort, after the transaction). Money paid is never touched, a payment waiting for review is left for the owner, and credits stay on the record. Lifting the ban does not undo any of it.

## Sessions can now be invalidated server-side

`User.sessionVersion` (a plain incrementing int) plus a check in the NextAuth
`jwt` callback (`src/lib/auth.ts`) is what makes "changing your password
signs out other devices" and the explicit "Sign out other devices" account
action (`signOutOtherDevicesAction`) actually work, every other open
session's JWT was stamped with the old version and fails on its next touch.
Don't reintroduce a separate ad-hoc "kill this session" mechanism; bump
`sessionVersion` instead.

## Security / review conventions actually followed in this repo's history

- A security review of the diff (this session used a dedicated
  general-purpose subagent prompted with the standard high-confidence /
  no-DOS / no-rate-limiting-findings ruleset) has been run before every
  push so far in this repo's Claude-authored history. Keep doing that for
  anything touching auth, money, or user data.
- Verification code flows (email/password change, 2FA, account deletion)
  all funnel through `src/lib/verification.ts`, one shared issue/verify
  function, rate-limited per (email, purpose), single-use, short expiry.
  Add a new `VerificationPurpose` enum value rather than inventing a
  parallel mechanism.
- Destructive/high-stakes admin and account actions get an explicit
  confirmation step in the UI (see the "Add confirmation steps for
  high-stakes admin actions" commit, and the Delete Account danger-zone
  pattern in `/account`), red button, explicit irreversibility copy,
  password + emailed code re-verified server-side on the final step
  regardless of what the client claims already happened.
- Touch targets: any button or link shorter than 36px gets the `tap` utility
  (`globals.css`), which enforces a 44px minimum on touch devices only, so
  desktop is unchanged. Links need `inline-flex items-center` for it to apply.
  Sits next to the 16px-input rule: both exist because the app is used mostly
  on phones. Check new screens at 390px.
- Phone card stacks: a group of cards shown in two places (a phone layout and
  a computer layout) must be rendered via a function called once per place it
  appears: reusing one element that contains a streamed `<Suspense>` in two
  spots breaks hydration. (The old `CardDeck` component was removed 2026-12-11;
  Home is rows, not a deck.)
- No em dashes in copy or code comments written for this project (a
  standing, explicit brand rule from `PRODUCT.md`, this repo's own
  history includes a dedicated cleanup commit for stray ones).

## Log in is a page (added 2026-11-14, kept 2026-11-15)

There is no slide-over Log in panel. Every "Log in" link goes to `/login?callbackUrl=<current path>`. `/login` and `/register` share the
full-screen photo `public/auth/login-bg.jpg` (`AuthBackdrop`) under the 21st.dev "Liquid Glass Login" card (`AuthGlassCard`: the bending
glass is `LoginGlass` with its own copy of the source's map in `src/lib/loginGlassMaps.ts`, source kept in `reference/liquid-glass-login.tsx`);
its buttons and fields get the source's glass from the `[data-auth-card]` block at the end of globals.css. Only these two pages use it.
The app-wide liquid glass and the studio photo backgrounds were tried on 2026-11-14 and reverted by the owner on 2026-11-15 (including
Home's dark studio photo): the rest of the app keeps the look it had before. Other auth pages keep the plain background.

**Neumorphism (2026-11-30, the owner: "remove all glass morphism, change the app to neumorphism").** It replaces the glass app of 2026-11-29 and every glass before it. No photo behind any screen (the studio photos and the sign-in photo are no longer shown; `AuthBackdrop` draws nothing). A surface is the page's own colour shaped by light from the top left and shade to the bottom right: cards and panels are raised (`--neu-raised-*`), fields and wells and a held button are pressed (`--neu-pressed-*`), defined in the `[data-surface="app"]` blocks of globals.css for each mode. Nothing blurs (a final rule removes every `backdrop-filter`) and nothing bends light: `GlassCards`, `GlassButtons` and the scale picture lens are gone, `solidSurfacesOn()` is always true (so `GlassLens` and `LoginGlass` never build a lens) and the Solid surfaces setting was removed. The end of globals.css ("Neumorphism") is the last word on surfaces, buttons, fields and the sign-in card; the old glass utilities stay only because pages still name their classes. The dock and the top bar are the navbar with `selector="neu"` (`NAV_SELECTOR`, `NAV_BEND = false` in `navSelector.ts`): a raised pill with the selector pressed into it and the current icon in orange. The sidebar is still an island from md up, as a raised panel. Do not bring back glass, blur or a photo background unless the owner asks.

**Redesign "Stage" approved (2026-11-30, the owner, later the same day; `docs/redesign/REDESIGN-PLAN.md`).** It replaces neumorphism in phases: liquid glass (`src/components/ui/apple-tahoe-liquid-glass-button.tsx`) only on what floats (dock, top bar, sheets, menus, toasts, Atom, the one main button over art), solid content surfaces with hairlines, both themes at once, a photo behind sign-in again, and the piano keys as the progress language. **Phase 0 landed (2026-11-30):** the `--neu-*` tokens now mean Stage surfaces (a hairline and a soft shadow, `#101010` on black, white on Mellow White; the names were kept so no call site changed), the final block of globals.css is "Stage", the blanket `backdrop-filter: none` spares only the glass lens (`[data-liquid-glass] > span`), the dock and the top bar use `NAV_SELECTOR = "stage"` (the pill is `Glass`, the selector a light orange capsule), and `GlassLens`, `LoginGlass`, `liquidGlassMaps.ts`, `loginGlassMaps.ts` and `solidSurfacesOn()` are gone. Every new glass piece goes through `Glass` / `GlassButton` (`src/components/ui/Glass.tsx`: follows the theme, frosted for chrome and clear over art, a budget of 16 live pieces with `.stage-float` as the solid stand-in); never use the raw component directly. Where the neumorphism paragraph above disagrees with this, this wins. **Phase 1 landed (2026-12-01):** the floating panels sit on glass through `GlassBacking` (`Glass.tsx`): put it first inside the panel and give the panel the class `stage-glass` (transparent, the floating shadow, `isolation: isolate`); a veil (`--stage-panel-veil`) keeps text readable. Done for `Dialog`, the command menu, `ActionMenu` (glass only while open, rows scroll in an inner wrapper so the glass never scrolls away), `ProfileMenu`, the notifications inbox and `SlideOverPanel`. Not glass, on purpose: toasts (the `sileo` library draws its own markup) and Atom's window (its animated border is an opaque layer over the whole panel). Removing a component's background layer can leave it see-through: the phase 0 removal of `GlassLens` did exactly that to dialogs and the command menu for a few hours (#447), so check a floating panel open, in both themes, after any surface change. **Phases 2 to 7 landed together (2026-12-01, one PR at the owner's ask):** the piano keys are the progress language: `KeysProgress` (`src/components/ui/KeysProgress.tsx`, pure rules in `src/lib/keysProgressRules.ts`, tested) is an octave of white keys lit in orange (white on a coloured band, where `.color-tile` turns the accent white), black keys between them carrying no meaning. Used for Home's Week tile (a key per day practiced), the Streak band (this week), every "Next class" band (Lessons, parent mode; the octave fills as the class nears, `classCountdownKeys`), the Roadmap card's three steps, the lesson-complete card (a key per lesson) and the metronome's beat. A band that carries progress keys drops its decorative keyboard (`HeroBand` `progress`). Home's hero button is `GlassButton onArt` (dark frosted glass, white words, over the artwork). `/login` and `/register` are the studio photo again under a glass card (`AuthBackdrop`, `GlassBacking forceAppearance="dark"`, `[data-auth-glass]`), always dark (`AuthPhotoMode` pins `data-theme="ink" data-mode="dark"`, as the public pages do); every other auth page keeps the plain page and solid card. The public nav is frosted glass once the page scrolls under it. Left solid on purpose (nothing scrolls under them, or they are content): onboarding's button row, the plan screen's checkout card (an owner decision), the parent child switcher, the pricing switch and the shop chips. Not done yet: a floating glass transport bar on Practice and a glass tool rail on the scale page (both need the screen restructured). Screenshots and checks: `scripts/stage/` (`shots.mjs` with `STAGE_PHASE`, every changed screen and the admin at 768 too; `axe.mjs`, 17 screens; `dock-closeup.mjs`; `overlays.mjs` with `AXE=1` for axe with each panel open), evidence in `docs/redesign/evidence/`.

**Elevate (2026-12-04, the owner: "apply it", no pass skipped; `.claude/skills/elevate/SKILL.md`, `DESIGN.md` "Elevate", ledger "Elevate").** Seven passes in order over the whole app: declutter (the AI button's halo and the sliding pill's glow are gone), group, the main button is a win (`HoverWin` + `win-host`: the label swaps to the gain on hover, exact money, plain accessible name), the room shows through (`.app-wallpaper` on the signed-in shell: the studio photo blurred ONCE and fixed, panels translucent through `--neu-alpha`; this replaces the "no photo behind any screen" line of 2026-11-30 for the signed-in app; `prefers-reduced-transparency` turns it off), order of work (`StepSection`, the admin Overview is four numbered steps; its heading takes text only), labelled navigation (profile menu groups) and search into the command menu (phone search icon, "Quick actions" first). Run the skill again for a new screen.

The rest of the layout from 2026-11-29 stands: a page heading with a title is plain text that scrolls away; the announcement and the bill notice are their own cards IN the page (`NoticesSlot.tsx`, `.page-notices`), from lg up in the page's right column when it marks one with `data-notices-slot` (Home), on any other page in a right column of their own from 1440px up (`.page-frame`), and below that side by side in one short row at the top; never on admin pages, the Roadmap or the lesson player (`QUIET_PATHS`). Neither can be closed. The bill notice is a plain grey row with the red Pay button while it is a friendly reminder, and the soft red tint once it is late (2026-12-11, to match the demos; this replaces "red at every stage"). Scale pictures on the Roadmap are clear, with no wash; the card's words carry a text shadow. A sideways row (`Shelf`) fades the edge that still has more cards into the page colour (`.shelf-edge`). The phone dock is full width up to 26rem, 58px (`.dock-nimbus`), and shrinks while the page scrolls down.

## UI and UX audits use every design skill (rule, added 2026-11-28, `docs/UI-AUDIT-RULE.md`)

The owner's standing rule: any UI or UX audit, revamp, polish or "make it premium" job runs EVERY installed design skill
(ui-design-review, ui-ux-behaves, dashboard-design, intuitive-software-design, design-skills, design, vectorlab-ux-skills, ux-ui-audit,
uxkin, website-design, copywriting-kit) over the WHOLE app, rendered in a browser at 390px and 1280px (admin also 768px), both themes.
Follow the order and coverage list in `docs/UI-AUDIT-RULE.md` and record every skill and screen in `docs/UI-AUDIT-LEDGER.md`: a skill is
either run or marked N/A with a reason, never skipped quietly. Owner decisions in this file and `DESIGN.md` win over any skill's advice:
log the conflict, do not undo the decision.
**Fixes need no questions (2026-11-29, the owner):** once a review pass is in the ledger, fix every finding one by one in order without
asking, deciding open points yourself as `docs/UI-AUDIT-RULE.md` "Fixing without asking" says (keep the owner's decision, change only what
the fix needs, write the reason in the ledger). Money, sign-in, access and data rules are not design findings. Merging still waits for the owner.

## Student pages audit decisions (2026-11-28, the owner)

- **Class times are Eastern, labelled "ET", everywhere** (`DESIGN.md` "Times"). `formatDateTime` / `formatEndTime` now always answer in ET Since 2026-12-23 (friction pass) the weekly time picker on the plan screen adds one line under the chosen ET time giving it in the viewer's own clock when that differs (`YourLocalTime`); every class time is still written in ET.
  (their time zone argument is ignored), and `viewerZone()` / `viewerLocale()` always return Eastern and US English. This replaces the
  2026-11-11 choice to show booking times in the viewer's own clock.
- **Tiles are actions only** (`DESIGN.md` "Band, sheet and tiles" 3): cross-link tiles were removed from Streak, Leaderboard, Profile,
  Practice, Mail, Payment history, Plans and Parent mode; `ActionTiles` icons are cream by default.
- The bill bar's friendly reminder is quiet, one line on phones, and steps aside on `/billing/*`; a late bill still shows everywhere.
  The plan pay sheet opens by itself only for a first or rejected payment; for a first payment its top line names the plan, the amount and until when the weekly time is held (`paySheetSummary`, 2026-12-11).
- `zelleHandle()` (`src/lib/zelleHandle.ts`) is the only way to read `ZELLE_HANDLE`; there is no placeholder address any more.

## Design system (added 2026-10-29, `DESIGN.md`)

**Hierarchy (2026-11-10, the owner: "everything looks similar and I can't focus on anything")**: `DESIGN.md` "Hierarchy" has the ten rules
(one focal point per card, three sizes and tones, value first with the label under it, status only when it is news, one primary button and
the rest in a More/Manage `ActionMenu`, destructive quiet, rows for lists, show a few and fold the rest). Build cards from
`src/components/ui/CardKit.tsx` (`CardHead`, `Facts`/`Fact`, `Meta`, `Callout`, `CardFoot`). `buttonVariants` now runs through `cn`, so a
caller's `className` (for example `text-red-300` on a ghost button) always beats the variant's own classes.

`DESIGN.md` at the repo root is the design system every screen follows: type scale (`text-caption` 12, `text-small` 13, `text-body` 16,
`text-title` 20, `text-headline` 24, `text-hero`, `text-figure`), corners (8 small, 12 controls and rows, 16 cards, 24 sheets, pills for
buttons), one orange accent. Tailwind's own size and radius names land on the same steps (`@theme` in `globals.css`), and `cn()` knows the
custom names. Use token classes (`text-slate-50/80`, `bg-signal/16`), never `text-[rgb(var(--c-s-50))]` or a px size. (The glass lens and its
`SOLID_FILL` list were removed with `GlassButtons.tsx`; nothing paints over a solid fill any more.)

**Apple Music look (2026-12-04, the owner: "redesign the whole color of the app to apple music colors. UI too"; replaces the 2026-11-12 font and the 2026-11-30 palette).** Type is Apple's system face (SF Pro on Apple devices, `.type-system` in globals.css; the Nunito and Baloo 2 files were removed, nothing is downloaded), titles bold and tight. Colours are Apple Music's: dark (`ink`, default) page #000000, content #1C1C1E, nested and menus #2C2C2E; light (`paper`) page #FFFFFF, content #F2F2F7, nested white. The accent is Apple Music red: fill #DE1F38 with a white label (4.8:1; Apple's #FA2D48 is only 3.8:1 with white), red text `--signal-fg` #FF7A8A dark / #C4102C light. Content is flat (no edge, no shadow), secondary buttons are Apple's grey fill (`--card-shade`), and the Elevate wallpaper photo behind the signed-in app is gone (the solid strip behind pinned headings then no longer shows as a black rectangle). The last word is the "Apple Music" block at the end of globals.css; `DESIGN.md` "Colour roles" has the table. Token names (`signal`, `neu-*`, `stage-*`) were kept so no call site changed. Where older lines in this file say orange, Burnt Orange, Mellow White, Nunito or the wallpaper, this wins.

## Higgsfield UI language (added 2026-12-12)

**The whole signed-in app uses higgsfield.ai's interface language in the studio's red, black, white and grey** (the owner: "Full app UI language = higgsfield ... Do it with my red black and white and gray"; `DESIGN.md` "Higgsfield", last block of globals.css "Higgsfield"). Dark page `#131416`, panels `#1C1E21`, floating `#23262A`, thin 8% edges; light page `#F4F4F5` with white panels. Buttons are 12px rounded rectangles (`buttonVariants`), the red main button with a darker lip along its foot (`hf-primary`). Inter for text and Space Grotesk bold uppercase for page titles, self-hosted with `@fontsource-variable` (imported in `src/app/layout.tsx`). Where the Apple Music paragraph above says SF Pro, a black page or #1C1C1E, this wins; the red stays.

## Clean look and the owner's Admin switch (added 2026-12-11)

**Clean** (`DESIGN.md` "Clean", the last block of globals.css "Clean"): the "See it work" demos on the home page are the reference. The
one highlight on a screen (`HomeHero`, every `HeroBand`, the current scale card) is the flat soft red `.clean-highlight` with theme text
and an ordinary solid button (no gradient, no decorative keyboard, no glass on art; the `artwork` / `keys` props are ignored now). Short
lists (`HomeRows`, `ActionTiles`) are separate 12px rows with an 8px gap and a 36px icon square. No coloured outlines for state. Then (same day, the owner: "clean like iOS apps"): every tab row and pill switch is an iOS segmented control (`.seg-track` /
`.seg-on`, grey, never red), selection is a fill not a ring, empty states have no box, notices are tints with no border, and a practiced
day is red (`DESIGN.md` "Clean" 6 to 14, the "iOS" block at the end of globals.css). A full audit with every design skill followed
(`docs/UI-AUDIT-LEDGER.md`, "iOS clean pass"): every list is separate rows (one CSS rule), large titles stop at 34px, one row of tabs per
screen, and a HeroBand's buttons sit inside its tint.

**Owner email**: `OWNER_EMAIL` still wins when set; unset, the owner is the studio owner's own account (named by the owner on 2026-12-11,
`STUDIO_OWNER_EMAIL` in `adminNotifications.ts`), so the owner tools work before the setting exists.

**Admin switch** (owner only, `AdminViewSwitch`, `src/lib/adminViewSwitch.ts`, tested): a switch beside the profile picture in the top
bar at every width (a shield and the switch on a phone, "Admin" and the switch on a computer). On is the admin view (any `/admin` page:
the dock and the sidebar show the six sections); off is the student view. Each side reopens the page last open there in the tab
(sessionStorage). The owner's student-view dock has Practice where other admins have Admin (`OWNER_NAV_ITEMS` in `AppDock`), and the
owner's sidebar shows the student menu in the student view and the six sections (no "Student view" row) in the admin view. Other admins
keep the Admin tab and the old sidebar.

## Card deck on computers (added 2026-10-30)

The phone card deck (cards stacking under a heading that stays put, `DeckStack.tsx`, `.deck-card` / `.deck-header` in globals.css) also runs
on a computer on the screens whose `WideLayout` has `deckDesktop` (Streak, Leaderboard). Home is no longer a deck (2026-10-30): one hero (`HomeHero`, the roadmap picture carrying today's step) and quiet rows with hairlines (`HomeRow` / `HomeRows`), colour only on the hero and the small icons. `docs/PREMIUM-AUDIT.md` ranks what is left. There each column is its own stack (cards
grouped by left edge), and the columns run the full height (`content-start`, no `items-start`) so a stack stays pinned to the end of the page.
Card grids (Roadmap's scales, the admin overview) keep normal scrolling on a computer.

## Releases (added 2026-11-11, `docs/RELEASES.md`)

**Where production deploys from today (checked by the owner in Netlify, 2026-11-28): Netlify's Production branch is still `main`.** Every merge to `main` deploys at once (15 credits each), a migration reaches the live database when its PR merges, and the `Release to production` workflow only moves the `release` branch, which nothing builds from yet. The rest of this section is the planned setup for once that setting is switched to `release`; update this line when it is.

Netlify bills 15 credits per production deploy, and merging 50 times in nine days used three quarters of a month's 1,000 credits ($9 plan, $5 per top-up). So production deploys from the **`release` branch**, not `main`: the
`Release to production` workflow (`.github/workflows/release.yml`, `scripts/release-to-production.sh`, tested in `tests/releaseScript.test.ts`) fast-forwards `release` to `main` once a day at 08:17 UTC, only to a commit whose CI passed,
and does nothing when nothing is new. The owner ships something at once from Actions > Release to production > Run workflow. Pull requests keep their free Netlify preview. A migration reaches the live database when the release builds, not when
the PR merges. Never push to `release` by hand and never force it; the script refuses a `release` that holds anything `main` lacks. The one-time Netlify settings (Production branch `release`, Branch deploys only for `staging`, Deploy Previews for all pull
requests) are in the doc: until they are set, Netlify still deploys `main` and the workflow is harmless.

**Netlify builds need a bigger Node heap (2026-11-12).** Every production build from #413 to #420 failed on Netlify with "JavaScript heap out of memory" (Node exit 134, which Netlify prints as "non-zero exit code: 2") while CI, whose machine has more memory, passed, so the live site stayed on #414 for a day. `netlify.toml` now sets `NODE_OPTIONS = "--max-old-space-size=4096"` under `[build.environment]`. A failed Netlify build with exit code 2 is not proof the code is wrong: open the deploy log first. For which branch production builds from, see the first line of "Releases" above.

## Workflow this session (and prior Claude sessions in this repo) actually follow

1. Branch per unit of work, PR against `main`, `subscribe_pr_activity`,
   watch CI (Netlify's own deploy-preview check is typically the only
   status check), merge (squash) once green and mergeable. **Today merging
   puts it live**, because Netlify's Production branch is still `main` (see
   the first line of "Releases" above), so merge only what is ready to ship.
   Once that setting is `release`, merging no longer puts it live: then never
   tell the owner it is live just because it merged.
2. If the assigned branch's PR was already merged, **restart it from the
   latest `main`** (`git fetch origin main && git checkout -B <branch>
   origin/main`) and cherry-pick only the genuinely new commits forward,
   never stack new work on top of already-squash-merged history, since
   that reintroduces the whole old diff against the now-different `main`.
3. Full verification before every push: `tsc --noEmit`, `next lint`,
   `next build`, plus the Postgres-backed migration/runtime check above for
   anything schema-touching, plus a security-review pass.
4. A LOT of independent work has landed on `main` outside any session this
   context remembers (mobile/accessibility fixes, a full homepage redesign,
   Discord + fretboard + Shop-page additions, admin self-service schedule
   management, the GlitchTip switch, family booking, session-versioning...).
   **Don't assume the state you last touched is still current**, `git log
   origin/main` and a targeted `git show origin/main:<path>` for anything
   load-bearing before making a change, the same way this file was written.

## Retired database models

`Account`, `Session` and `VerificationToken` (the NextAuth adapter tables, unused:
sessions are JWT), `LoginEvent` and `LessonBooking` (historical) are not read or
written by any code. They stay in the schema on purpose: dropping a table is
irreversible, so do it only in its own migration, after confirming with the owner
that nothing in production needs the rows.

## Pausing a plan (added 2026-10-21)

Settings > "Pause your plan" (`PausePlanCard`, `pausePaymentPlan` in `paymentPlans.ts`, pure rules in `planPause.ts`): a running, paid-up, non-family plan can pause 1 to 4
weeks, once per 90 days (`PaymentPlan.pausedAt` / `pauseUntil` keep the last one). The weekly slot stays reserved. In one transaction the next due date and the expiry of the
plan's unused `CreditGrant`s move out by the same whole weeks (the one place a grant's `expiresAt` is ever changed; its "expiring soon" flag resets), and classes inside the pause
are canceled with `canceledReason = "Plan paused"`, which `createReservedBookingIfAbsent` already reads as "do not book again", so both booking jobs skip them with no extra code.
Refused while a payment is under review or the bill is already due. The student and the owner are told, and `plan.pause` is audited.

**The studio can pause a plan too** (2026-10-25, `adminPausePlan` / `adminResumePlan`, buttons next to the Active badge in Admin > Billing > Plans and in the plan box on the student page): to a date up to a year out, or **indefinitely**. Same mechanics as the student pause (weekly time kept, next bill and credit expiry moved out by the span, classes inside it canceled with "Plan paused", an unpaid bill for the old date expired); an indefinite pause uses a fixed 10 year span (`INDEFINITE_PAUSE_MS`, no schema change: `pauseUntil` is 10 years after `pausedAt`, read with `isIndefinitePause`), and resuming moves both back by the time actually paused. `bookReservedWindowForPlan` books nothing while a plan is paused (`isPausedNow`), a student cannot pause on top of it, and students see "paused until the studio resumes it" instead of the far date. Not for family plans.

## Parent mode (added 2026-10-26)

Settings > Parent mode (`ParentLinksPanel`, `/parent`, `lib/parentLinks.ts`, table `ParentLink`): a parent adds a child's OWN account by email (the same account-exists check as group plans, `checkFamilyMember`), the child accepts once (bell notice `PARENT_LINK_REQUEST`, answered in the child's Settings), and either side can end it any time. `assertParentOf` is the gate every parent action goes through; a non-linked parent gets a 404 on `/parent/[childId]`. A linked parent sees the child's progress, practice and classes (`getChildView`), can book, move and cancel their classes and move their weekly time acting AS the child (same cutoffs and credit rules, the child is told; `parent/actions.ts`), and pays for their plan.

Paying (`createParentPlans`, `enrollParentPlanAction`, "Parent mode" button in the people area of the plan form, or `/billing/plans?who=parent`): a `FamilyPlanGroup` with `kind = PARENT`. Each linked child gets their own plan; ONE combined `FAMILY_PLAN_START` payment from the parent starts them all; later 28-day bills are the parent's (`listParentBills`, shown on `/parent`, the payer-may-submit rule is unchanged). The parent is never forced onto a plan: "I'm learning too" adds a plan for them at the same price, off by default needs no plan of their own, and leaving their own plan never ends the children's (`afterFamilyPlanEnded` only ends a FAMILY group when its payer leaves). Abuse guards (`tests/db/parentAbuse.test.ts`): link lookups are rate limited BEFORE they answer (the answers differ, so unlimited tries would list accounts), a pair is limited to 3 asks an hour, a child who ends a link is remembered like a decline (30 days), and a plan a parent pays for can only be ended by the parent (`parentEndChildPlanAction`), never by the child. One person pays the solo price, two or more the group rate (`parentPlanPerPersonCents`, `checkoutTotals({ parent })`). **Every person on it has their own weekly time** (decided 2026-10-29): each child, and the parent when learning too, picks one on the plan form (`parentTimeHolders`, one picker per person, times another person picked are hidden), `createParentPlans` takes `children: { email, scheduleId, chunkIndex }[]` plus `selfSlot`, refuses two people on one time (`duplicateWeeklyTime`) and checks each time with `assertSlotReservable` inside the transaction; the combined first payment books every plan's weekly class. The plan screen is two columns from md (plan and people beside the times) and ends with the price and Review (`CheckoutBar` is a plain card now, not pinned). **A linked child cannot change their own schedule**: while a parent link is accepted (`hasParentControl`), the child's own booking, cancel, reschedule and weekly-time actions in `lessons/actions.ts` refuse with "Your schedule is controlled by your parent.", and /lessons shows that line over a switched-off screen (`ParentLockedArea`); only the parent (through `/parent`) can change it. `changeReservedSlot` blocks only FAMILY groups, so the parent's move works. No one-group-per-payer limit and no change cooldown for PARENT groups.

**A child account is managed by its parent (2026-11-12, the owner).** "Child account" means an accepted `ParentLink` (`hasParentControl`). Beyond the schedule and payment lock above: the child cannot end the link (`endParentLink` refuses once accepted; only the parent, or an admin, can; a child may still turn down a request that is only waiting), cannot change their email or password or delete the account (`childAccountBlock` in `checkEmailChange`, `checkPasswordChange`, `verifyCurrentPassword`; Settings shows "Your parent manages this"), and every friendship with a child waits for a linked parent: when both sides say yes, `acceptFriendRequestById` sets `PARENT_REVIEW` instead of `ACCEPTED` and makes one `FriendParentApproval` row per child on it (both parents when both are children), the parent gets `FRIEND_PARENT_REVIEW` and approves or declines on `/parent/<child>` (`ChildFriends`, `friendParentReview.ts`); the friendship starts (`finalizeFriendship`) only when every row is approved. A parent can also remove any of the child's friends there. The leaderboard already leaves linked children out; Atom stays. Tests: `tests/db/kidAccount.test.ts`.

The old "family plan" is now called **Group plan** everywhere a person reads it (form tab "Me and others", Terms "Group plans", notices); code names (`FamilyPlanGroup`, `family*` files, the `#family-plans` anchor) are unchanged. "Family" still means a class session for several students (`bookFamilyClass`), which is a different feature.

## Interface polish (added 2026-10-26)

- **Shortcuts** (`lib/shortcuts.ts`, handled in `CommandMenu`): Cmd/Ctrl-K or `/` opens the command menu, `?` the shortcut sheet, `B` the sidebar, and "G then a letter" jumps (G H home, G M messages, admin G A / G Y / G C). Hints are `Kbd` keycaps (hidden on touch): in the menu rows, on sidebar hover, in the help sheet. A new destination with a shortcut goes in `GO_SHORTCUTS`, nowhere else.
- **Once-only requests** (`lib/idempotency.ts`, table `IdempotencyKey`, client `newIdempotencyKey()`): wrap a money or booking action in `runOnce(userId, scope, key, work, { isSuccess, whileRunning })`. The page makes one key per attempt and renews it after success; a double tap or retry gets the stored answer, a failure frees the key. Used by starting a solo or family plan and booking a family class. The daily `credit-expiry` job purges keys older than a week.
- **Motion**: a dock tap runs no view transition (2026-12-11: four or five animations stacked on every tap); `NavPendingGate` shows the skeleton only once a page has taken 150ms (`SKELETON_DELAY_MS`), so a preloaded page never flashes one, and the arrived content has no `wave-in` (it kept content invisible for up to a second). Dialog is a bottom sheet you can pull down by its handle or title on phones. The dock icon pop is a spring so a second tap takes over. `SwipeBack` (installed app only) drags the page in from the left edge to go back. **Keyboard actions never animate** (2026-10-30): every shortcut (and Escape) calls `markKeyboardAction()` (`lib/keyboardMotion.ts`), which sets `html[data-kb-motion="off"]` until the next pointer press or 2.5s; globals.css drops the command menu's, the page arrival's and the sidebar's motion while it is set. Gate any new animation a shortcut can trigger the same way. The page arrival is a 200ms fade (from 0.55 opacity) and 6px rise with no overshoot and no blur, because it plays on every navigation. The sliding pill (`SlidingPill`) moves by transform with no overshoot. The public pages' first screen (Home hero, pricing heading and plans) and the sign-in cards are visible in the first HTML: their entrance is CSS (`.rise-in` in marketing.css) or none, never a framer-motion fade from opacity 0. Atom and the command menu load after the page (`next/dynamic`, `LazyCommandMenu`), `data-sidebar` is set by a head script (`sidebarBoot.ts`), Lenis's frame loop sleeps when the page is not gliding (and Lenis does not run at all for reduced motion or on a touch screen, 2026-12-11), and the hero video pauses off screen.
- **Admin menu flyouts** use the safe triangle (`lib/safeTriangle.ts`): crossing another row on the way to an open flyout does not swap it. Reuse `isHeadingForFlyout` for any hover submenu.
- **Images**: `BlurhashImage` draws a BlurHash (made by `node scripts/make-blur-placeholders.mjs` into `blurPlaceholders.generated.ts`; rerun after adding a photo under public/marketing, shop or screenshots) until the photo loads. `useSwr` (`lib/useSwr.ts`) shows the last fetched copy at once and refreshes behind it. Chrome prerenders main-navigation links (`a[data-prerender]`) through `/speculation-rules.json`, sent as a `Speculation-Rules` header so the CSP needs no change; never mark a page whose opening changes data (Messages, a mail message).
- **Type and touch**: headings are balanced, paragraphs `pretty`, the signed-in shell uses tabular numbers, and EVERY rounded box uses `corner-shape: squircle` where supported (a universal rule in globals.css base layer; circles and pills, `rounded-full`, stay `round` because a squircle would square a circle; a rule that sets its own corner-shape, like the dock, wins). `hit-slop` extends a small control's touch target by 8px; `viewportFit: "cover"` plus `pad-safe-x` keep the shell clear of the notch. The emailed and texted code boxes already use `autocomplete="one-time-code"`; the SMS ones also read the code with WebOTP (`useWebOtp`).
- **Scrolling** (2026-10-30): the page and `#app-scroll` hide their scrollbars; a thin orange `.scroll-progress` line at the top shows how far down you are (scroll-driven CSS, no script). On phones and tablets, cards tagged `deck-card` (Home, Roadmap) form a deck (the admin overview does NOT: under its greeting it scrolls as a plain list, decided 2026-10-30): each sticks under the top bar and the next is drawn over it, earlier cards' tips showing (up to 5); `DeckStack.tsx` sets each card's stopping place (tall cards stop once their bottom is seen). A page heading marked `data-deck-header` (class `deck-header`) stays put above the deck (Home, Roadmap, Streak, Leaderboard, admin overview). Tag a new screen's heading and top-level cards the same way. **Pinned, the heading is part of the page, not a card (2026-11-29, the owner):** a frosted strip in the page's own colour (`--ground` at 86%, 24px blur) runs edge to edge behind it and fades out under it, and as the page scrolls on it shrinks: what sits above the title (Back, the small label, the date) fades, the title slides up and scales to 64% over the first 90px (`SHRINK_SPAN`, `TITLE_MIN` in `DeckStack.tsx`, which sets `--hp`, `--deck-lift` and `--deck-band`). A heading with anything after its title keeps its size and only gets the strip. The empty part of a pinned heading lets taps through. **Phones the same way:** the title in the top bar (`BarTitle.tsx`) shrinks over the same scroll (the date fades, the title slides up and scales to 72%), and the bar sits on the same edge-to-edge frosted strip (`.top-card`, its height `--bar-band`), not a solid rounded card. **The strip was then removed (2026-11-29, the owner: "remove the top blur please"): `.top-card` is hidden, and the phone's logo and buttons sit straight on the page.** **Then (same day, the owner: "let everything on top bar sit on one long pill that is exactly like the dock") the phone's top bar became the same liquid glass pill as on a computer (`LiquidTopBar` is no longer `plain` on phones): the logo is its first slot (`topbar-logo-slot`, phones only), it spans the screen like the dock with the buttons at the far end, and its rim bends light with no colour fringe; the page shows around it.** Only transforms move, so `--bar-h` and the page layout never change while scrolling. Menus that open over page text use `glass-menu` (mostly solid matte glass), not `glass-surface-elevated`.
- Toasts: `toast.undo(title, onUndo)` and `toast.run(promise, { loading, success, error })` in `ui/Toaster.tsx`.

**Moving the next bill (2026-10-31)**: "Bill date" on the student page's Scheduler tab (owner only, any running plan that is not paused, group and parent plans included) moves the next bill to a day from today to a year out (`changePlanBillDate`, rules in `billDateRules.ts`, tested). Only `nextDueDate` changes, by whole days so the bill keeps its time of day; credits, classes and the weekly time stay. An unpaid bill already sent for the old date is expired so the new date gets a fresh one. The student is told when Notify is on; audited as `plan.bill-date`. Made for fixing a date that went wrong; a paused plan is moved back with Resume instead.

**Moving a whole plan (2026-10-25)**: "Move time" next to Pause (Admin > Billing > Plans and the student page) opens the free weekly times and calls `changeReservedSlot(..., { byAdmin: true })`: the standing slot and every upcoming class on it move together (the old weeks are canceled with no charge and rebooked on the new day inside the paid period), with no 24 hour cutoff and family payers allowed. The student is told; audited as `plan.move-time`. The one-class mover on the attendance list is unchanged.

## Owner reservations (added 2026-10-25)

Admin > Classes > Schedule > Reserved (`AdminReservations`, `ownerReservationsAdmin.ts`, table `OwnerReservation`): the owner keeps a day (every window, `chunkIndex` null) or chosen hours for a named customer (name, email and phone required). Unlike a `SlotHold` (a reminder that never blocks), this BLOCKS: `bookClass`, `adminBookClass`, `bookFamilyClass`, `rescheduleClassBooking` and `bookExtraSessionOccurrence` refuse it ("reserved by the owner"), a plan's weekly auto-booking skips that week (`createReservedBookingIfAbsent`), and `getUpcomingOccurrences` marks it `isBooked` (+ `reservedByOwner`), so students just see the time as taken and never see the customer. Creating one is refused when someone already has a class in it. Release (two taps) frees it. Audited as `reservation.create` / `reservation.release`.


## Seats per slot (added 2026-11-10)

`ClassSchedule.seats` (default 1, whole number 1 to 1000, set in the Times form as "Seats per slot") is how many students share each hour-long class of a window; a weekly PLAN counts too, so up to `seats` live plans can keep the same weekly time. One rule everywhere (`src/lib/seatRules.ts` pure, `seatLoad.ts` queries): the seats used by an occurrence are the SCHEDULED `ClassBooking` rows at that exact (schedule, date, instant), one per student, plus live plan holders for that week who have no class there yet (`planHoldsOccurrence`); it is full when that reaches `seats`. A weekly plan group that shares one class (`familyGroupId`) is ONE seat. An ad hoc family class takes a seat each but never more than the slot has (`seatsNeededByParty`), so it still fits an empty one-seat slot as before. With 1 seat every old rule and message is unchanged. Sites: `getUpcomingOccurrences` (adds `seats` and `seatsLeft`; `isBooked` means full; students see "N left" only when 3 or fewer remain, `seatsLeftNote`), `bookClass`, `bookFamilyClass`, `rescheduleClassBooking`, `createReservedBookingIfAbsent`, `bookExtraSessionOccurrence`, `bookingRequests.ts`, `assertSlotReservable` and `changeReservedSlot` (`countLivePlanHolders`, `findFullInstant`), `getReservableSlots` (a time is offered while plan holders < seats), `weeklyTimeOptions.ts` (a class is a clash only on a week that is full), `weeklyWindowMove.ts`, restart canceled plan. Custom one-off times (`adminBookClassAtTime`, `oneOffOverlap`, `assertCustomTimeFree`) stay single occupancy on their own 1-seat hidden schedules, and an overlap with another window's class is still refused. Lowering `seats` below the most people on any upcoming hour (or plans keeping a time) is refused naming that hour (`assertSeatsStillHoldEveryone`). A new check that asks "is this time taken" must use `loadSeatLoad` / `countSeatUnits`, never a lone `findFirst` on `ClassBooking`. Tests: `tests/db/classSeats.test.ts`, `tests/seatRules.test.ts`.

## Staging and smoke checks (added 2026-10-27, `docs/STAGING.md`)

`APP_ENV=staging` (+ `NEXT_PUBLIC_APP_ENV=staging`) makes a deploy the safe testing copy (`lib/appEnv.ts`): a STAGING tag, `noindex`, no email to anyone outside the test allow-list (`stagingMayEmail`, guard in `sendEmail`), and the staging-only `/api/staging/open-test-payment` (404 elsewhere, needs `STAGING_SMOKE_TOKEN`). `scripts/seed-staging.mjs` (refuses without `I_AM_SEEDING_STAGING=yes`) makes the test accounts. `npm run smoke` (`scripts/smoke/`) runs five checks against `SMOKE_BASE_URL`: site and security, sign in and roles, classes and schedule, parent mode, payments pipeline (signed test bank emails through `scripts/send-test-bank-email.mjs`). `.github/workflows/staging-smoke.yml` runs them nightly and does nothing until the `SMOKE_BASE_URL` secret exists. A new feature that changes sign in, booking, parent mode or the payment email path should get a step in the matching check.

## Catching a broken change before CI (added 2026-10-27)

A file that starts with `"use server"` may only export async functions and types; a constant or class there fails `next build` but not `tsc` or lint, so it once reached CI and emailed the owner. `tests/useServerExports.test.ts` reads every such file under `src` (part of `npm test`, so CI too). `.githooks/pre-push` runs the type check, lint and all tests before every push; turn it on once per checkout with `npm run hooks:on` (`git push --no-verify` skips it). Still run `npm run build` before opening a PR that touches routes or actions.

## Payment receipts (added 2026-10-31)

Approving a payment (`approveZellePayment`) keeps the bell notice but sends a real receipt instead of the old plain "Payment approved" email
(`sendPaymentReceipt` in `src/lib/paymentReceipt.ts`, wording in `paymentReceiptRules.ts`, tested; email in `renderPaymentReceiptEmail`): the
BNP code as the receipt number, amount, date, payer (a bank's all-capitals name is title-cased), method, account, what it was for, the 28 days
it covers, classes added and the next bill. It goes out whatever the payments switch says (a payment result is the documented exception) and
never to a banned account. The same receipt is a printable page at `/billing/receipt/[paymentId]` (the payer or an admin; anyone else gets a 404),
linked from Payment history; only a VERIFIED payment has one. Admins reach every receipt from Billing > Payments and the student page's Money tab, and the owner is emailed
a "Receipt copy" of each one while the owner-only `RECEIPT_COPY` alert is on (Admin > People > Staff; never for the owner's own payment).

## Data page (added 2026-10-31)

Admin > Setup > Data (`/admin/data`, owner only, read only; `src/lib/adminData.ts`): four views in `?tab=`, shown as pills in System's own pill row (Tasks, Activity, Scales, Students, Collected, Insights; 2026-12-11), so there are only two rows of navigation. Scales: a checklist funnel per scale (open, module read,
practice done, finished), stuck 21+ days, first-try quiz pass, average quiz, median days to finish, lessons finished, and a student by scale grid. People: every
student's figures in four column groups (account, learning, classes and money, help), cards on phones. Collected: every kind of record kept, with live counts.
Insights: fixed checks over the studio's own numbers (`buildInsights` in `adminInsightsRules.ts`, pure and tested), each a finding with its numbers and one thing to
try; nothing is sent to Gemini or anywhere else, and a check needs `MIN_SAMPLE` (3) people before it speaks. Add a new check there with a test.

## Admin navigation pattern (added 2026-11-05, `docs/ADMIN-PATTERN.md`)

Two levels at most: six sections, each showing its everyday pages as tabs and the rest under a **More** tab (`more: true` in `adminNav.ts`, `splitHubPages`). A person's page is one scroll of six collapsible sections with a sticky index (no tabs hiding content; on a phone only the first two start open, and each header's choice is remembered on the device, `personSections.ts`, 2026-12-11; the index, `#hash` and `?do=` open what they need), a single top row (Message, Add credits, Book a class, one Notify switch) and one **Plan** menu (`ActionMenu`) whose rare owner tools sit under "Advanced". Cmd-K does jobs for a person (`?do=` links, `commandRecents.ts`), the Overview opens with **Needs you** (`needsYou.ts`), and a tap on an Accounts row opens a side summary on computers (`PersonPeekPanel`). A job appears once per screen; never add a third row of tabs.

## Admin Overview (reworked 2026-10-30)

`/admin` has no greeting or date, and no admin page shows a title (2026-10-31): the phone's "where you are" line and the section tabs pin together at the top (`deck-header` in `admin/layout.tsx`) and the content starts right under them; each page keeps a screen-reader `h1 className="sr-only"`. It shows only what the owner asked for: the schedule (today in the hero, a 7-day strip from `getWeekSchedule`, today's classes), the money (this week and this month with week and month bars from `getRevenueSummary` / pure `summariseRevenue` in `revenueSummary.ts`, tested; every 28 days; due in 7 days; all-time) and a rough "How it's going" (plans, full access, progress by scale folded away). Automatic tasks (`#tasks`) and page views live on Setup > Security; follow-ups behind the Follow up button; payments to approve on Billing > Payments. Put new operational panels on the page they belong to, not here.

## Activity log (added 2026-10-21)

Admin > Overview > Activity (`/admin/activity`, owner only) is a searchable view of `AuditLog`: text search over action, details and actor email, a kind filter
(the part of the action before the dot), a date range (30 days by default) and `?user=<id>` for one account's changes. 50 per page. Plain-English action names
live in `src/lib/auditView.ts`; an action not listed there shows as its code, so add a label when you add a new audited action. The student page's change log links to it.

## Personal calendar feed (added 2026-10-21)

Settings > "Your classes in your calendar" gives a signed-in student a subscribe link (`webcal://` and https) to `/api/calendar/me?u=<id>&t=<token>`: their SCHEDULED classes for the next
120 days with a 15 minute alert and the Discord link; a canceled class is simply absent so calendar apps drop it on refresh. Calendar apps cannot sign in, so the token is an HMAC of
the account id and `User.calendarVersion` (`studentCalendar.ts`, nothing stored); "Make a new link" bumps the version (`POST /api/me/calendar`, audited as `calendar.reset`) and the old
link 404s, as does a banned account's. The teacher's own feed (`teacherCalendar.ts`) is separate and unchanged.

## Push reminders (added 2026-10-21)

Settings > "Reminders on your phone" (`PushCard` in `AccountSettings.tsx`, `public/sw.js`, `/api/me/push`, `webPush.ts`, `pushRules.ts`): class and practice reminders also arrive as web push. `createNotification` pushes
only when its `emailCategory` is `reminders` or `classes` and the person's own switch for it is on (same rule as the email; a banned account gets nothing). `PushSubscription` rows are one per
browser; the push service saying 404/410 deletes the row. The endpoint a browser sends must be on an allow-list of real push hosts (`isAllowedPushEndpoint`), because our server POSTs to it.
**Needs three env vars to turn on**: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (make a pair with `npx web-push generate-vapid-keys`) and optionally `VAPID_SUBJECT` (`mailto:...`). Without the keys the card is
hidden and nothing is sent. On iPhone/iPad push only works once the site is on the Home Screen, so the card shows those steps first (the "Add to Home Screen" prompt).

## Offline (added 2026-10-31)

`OfflineNotice` (providers.tsx) shows a red "No internet connection" pill while the device is offline (the top banners step aside) and a short "Back online". `public/sw.js` is now installed on every visit (`ServiceWorkerSetup`, production only) and, besides push, serves the self-contained `public/offline.html` when a page is opened with no internet; it caches only that page and `/logo-mark.png` (`bnp-offline-v1`, bump the name when the page changes). Never add other caching there without a plan for stale pages.

## Referrals (added 2026-10-21)

Settings > "Invite a friend": each account has a `referralCode` (made on first view, `referrals.ts`); `/register?ref=CODE` carries it into sign-up, which records a `Referral` (own, unknown or banned-referrer codes are ignored; one referral per invited person).
When the invited person's FIRST plan payment is approved (`approveZellePayment`, installment 1) and their plan is a 3 or 6 month term (`isQualifyingReferralTerm`; Monthly earns nothing), `rewardReferralForFirstPayment`
claims the reward once (atomic `rewardedAt`) and gives BOTH people a 10% `AccountDiscount` for 3 months (`referralRules.ts`). The discount rides the personal-discount tool: `expiresAt` marks one that ends by itself, the owner's own
discounts have none, and setting a discount by hand clears any expiry. A reward never lowers a bigger or longer discount (`rewardWouldHelp`). The daily `credit-expiry` job runs `expireTimedDiscounts`, which deletes due discounts and
puts the running plan back to its list price. Audited as `referral.reward`.

## Teaching day screen (added 2026-10-21)

Admin > Teaching > Today (`/admin/today`, `src/lib/teachingToday.ts`): today's classes (Eastern day) grouped by start time, one row per student with the facts a teacher wants before class: first class flag, in person flag,
plan, current open scale, days practiced out of 7, credits left, Discord linked, overdue bill, and the newest teacher note. Read only; the sidebar "Today" card for admins opens it. Marking attendance stays on Schedule > Attendance.

## Payment plan screen (reworked 2026-10-24)

`/billing/plans` for a new plan is `NewPlanForm` (`billing/plans/`): Just me / Me and my family, plan length, family emails, then the weekday-and-time chips. `?term=TERM_3&who=family` (set by the pricing page's Start plan links, kept through the login redirect)
preselects everything but the time. The price and the next step live in `CheckoutBar` (fixed above the dock on phones, sticky from lg), and the family price follows every added row (`checkoutTotals`, `planCheckout.ts`, pure and tested). Each typed family email is looked up live
(`checkFamilyMemberAction` -> `familyMemberCheck.ts`, 40 a minute per account because each answer says whether an email has an account): a square loader, then a green check, or why not (no account, needs a first and last name, cannot join, your own, a repeat).
Review stays off until every row is a found account. The server still re-checks everything in `createFamilyPlans`.

## Weekly time waitlist (added 2026-10-21)

On Billing > Plans the weekly time picker (`WeekdayTimePicker`) shows the times other plans hold dimmed, right in the day and time chips (`getTakenSlots`, the chunks `getReservableSlots` does not return); tapping one offers "Tell me when it opens" / "Stop waiting"
(square loader while it saves), for up to 5 times (`SlotWaitlist`, `slotWaitlist.ts`). Joining a time also sends the OWNER only a notice, once per new entry: "<name> is looking forward to <Day>s at <time> becoming available.". The hourly `slot-waitlist` job (`netlify/functions/slot-waitlist.ts`, in `JOB_MAX_SILENCE_HOURS`) runs `notifyOpenedSlots`: for each waitlisted time that is open again it tells ONLY the first person in line
(`SLOT_WAITLIST_OPENED`, class-updates switch, so it also pushes), then waits 24 hours before offering it to the next; a time that is taken again resets the offer; entries older than 90 days, for a retired schedule, or for someone who now holds
that very time are cleared. Nothing is reserved for the person told: the time still goes to whoever starts a plan first.

## Tests that guard money and access (added 2026-10-21)

`tests/db/` now also covers `access.ts` (`accessGate`), `scaleApproval.ts`, `creditLedger.ts`, `creditAdjustments.ts` and `attendanceAutoCharge.ts`: who can open which scale, the teacher-approved drip and its two rules, FIFO draw-down and the
once-only expiry (floored at the real balance, never touching credits a booked class holds), admin credit changes that can never go below zero, and the unmarked-class charge happening once. Settings in tests go through
`saveSetting` / `resetSetting` (the raw table is cached for 10 seconds).

Icons: import every icon from `@/components/ui/appIcons` (never from an icon package directly). It maps the names the screens use to
Phosphor's duotone icons (soft, rounded, with a tinted fill; chosen by the owner 2026-10-30, replacing lucide), drawn solid when given a
`fill`; change the whole look there. Hand-drawn brand marks (Discord and the like) stay in `@/components/ui/icons`. Do not add another icon library.

Complimentary access (the `hasCurriculumAccess` flag) is visible and traceable: Admin > Accounts has a "Complimentary" tab and a badge on each such row, and every grant or removal is in the activity log (`access.grant` / `access.revoke`,
naming the account), including the rare old curriculum payment that is approved late (`approveZellePayment`).

## Add to Home Screen (added 2026-10-22)

`AddToHomePrompt` (mounted in `(dashboard)/layout.tsx`, `src/components/pwa/`) asks once per DEVICE (localStorage `bnp-add-to-home-seen`, not per account) to put the site on the Home Screen, with the numbered steps for iPhone/iPad and Android
(`HOME_SCREEN_STEPS` in `src/lib/addToHome.ts`; Chrome on Android also gets a one-tap Install button from `beforeinstallprompt`). Phones and tablets only, never when already running standalone, never over the first-visit tour or the "what's new"
card (it waits for a later visit), and only while the tab is visible. "Maybe later" or the X shows a short note pointing to Settings > Tutorials, where the same steps live permanently ("Add to your Home Screen" card).

**The dock and the computer's top bar are the liquid glass navbar (2026-11-29, the owner: "exact copy of the looks and mechanics").**
`src/components/ui/liquid-glass-navbar.tsx` is Nimbus UI's "Waterline" navbar copied as published (WebGL water, the drop that stretches,
splits and merges, ripples, the cursor's meniscus, each icon's scene, its own blue water, focus ring and font); the additions at its top
are optional props only (`linkComponent`, `item.render`, `item.attrs`, `item.onSelect`, `ariaLabel`, `plain`). Phones: `AppDock` is the
pill with the five tabs (icons only under 520px; tour hooks, preloading, tap-current-to-top, shrink on scroll kept), or on an admin page the six admin sections. Each tap animation (the `nv*` keyframes) runs about 400ms (2026-12-11; they were 0.8 to 1.3s), same shapes. Computers:
`LiquidTopBar` puts every top bar control (path, streak, credits, search, theme, notes, attendance, bell, alerts, profile) in the pill,
each mounted once in its own slot; the drop rests under the path and moves to whatever is tapped. Under 768px the top bar's pill is drawn
`plain`, so the phone strip keeps its look. It replaces the Instagram-style dock (2026-10-31). Keep this look unless the owner asks.
**The selector is now the neumorphic one (2026-11-30, see "Neumorphism"); history:** **the selector was a frosted round capsule, not the water drop (2026-11-29, the owner: the white water "doesn't go with the theme").**
`NAV_SELECTOR` in `src/lib/navSelector.ts` (`"frost"`; `"signal"` is the burnt orange version tried beside it, `"water"` the original)
drives both bars. A capsule selector turns the WebGL layer and the refraction filter off, so only the frosted pill and the capsule draw.
Every part of the navbar has `corner-shape: round`: the app-wide squircle rule had made the pill a rounded rectangle under the shader's
round pill, which showed as a second outline under both bars. The capsule also bends the light behind it at its rim (`NAV_BEND`, `lib/liquidGlass`
with `chroma: 0`, so no colour fringe, and no blur): it is drawn ABOVE the icons with taps passing through, so the icons it slides over bend
at its edge while the one inside stays sharp. The pill behind the items bends the page at its own rim the same way (no colour fringe, a light 3px frost). Chrome, Edge and Android only; elsewhere a clear capsule on a frosted pill.

## Notify student switch and Reschedule (added 2026-10-31)

Every studio action that changes something for a student takes a final `notify` argument and runs inside `withStudentNotice(notify, ...)`
(`src/lib/notifyScope.ts`, AsyncLocalStorage). With it off, `createNotification` and `sendEmail` skip anyone who is not an admin (the email is
logged as SKIPPED, "The studio chose not to notify the student"), so the change happens but no bell, Mail, email or push reaches the student;
the owner's own alerts and copies still arrive. The screens show `NotifyToggle` (`useNotifyStudent(place)`, off by default, remembered per
place on the device; `payments` and `applicants` default on, and so do the places that cancel or move several students' classes at once: `close-day`, `cancel-all` and `move-everyone`, 2026-12-11). A list of quick buttons gets one switch at the top (`NotifyPlaceToggle`), and the
student page, the Plans list, Pause and the plan builder share the `student-changes` place. A new admin action that can reach a student must
take `notify` and show the switch. Tested in `tests/db/notifyScope.test.ts`.

Reschedule (the arrows on a student's class, `StudentScheduler`) replaced Move: any class not yet marked Present or No-show, past ones too, moves to
any time, past ones too (`rescheduleClassBooking(..., { byAdmin: true, anyTime: true })`; the calendar's `allowPast` opens the last 180 days). A class
booked on the wrong day is put on the right one and marked there, with no refund and re-charge; a marked class must be undone first. A move into the
past never tells the student.

## Switches (added 2026-10-31)

Every on/off switch uses one look (`components/ui/switch.tsx`, the owner's request): off is a visible track (a tint of the theme's text color)
with a small orange dot on the left; on is a full orange track with the dot grown into a white knob flipped right. Use `<Switch>`; a hand-built
`role="switch"` button (one that carries its own label) draws `<SwitchLook on={...} />` inside it. Never style a switch some other way. The
dark/light choice in Appearance (`AppearanceTiles`) is a different control (a mode picker, not on/off) and keeps its own look.

## Studio tools on the student page (added 2026-10-31)

Each person on a group or parent plan has their own plan, so the studio manages it on its own: the plan builder, studio pause and late
settling accept a group member's plan once the group's combined first payment is approved (`assertGroupPlanStarted` in `planBuilder.ts`).
**Weekly time** (`AdminWeeklyTimeButton`, `adminWeeklyTime.ts`, any admin) moves one plan's standing time and every upcoming class on it
(`changeReservedSlot(..., { byAdmin: true })`). Owner only: **Plan settings** (`AdminPlanSettingsButton`, `adminPlanTools.ts`: length,
exact price per bill (refused while a personal discount sets it), next 28 days free as a $0 VERIFIED "Waived by the studio" installment
through `applyPlanInstallment`), **Restart canceled plan**, and in the Account card **Edit details** / **Send reset code** / **Free trial**
plus **Credit expiry** in the Class credits card (`adminAccountTools.ts`). Any admin: **Cancel all upcoming** (one notice) and Schedule >
Reserved > **Close a day** (`adminClassTools.ts`: cancels the day's classes and keeps the day as a "Studio closed" owner reservation, released
there to reopen). All take the Notify switch except the reset code, which always goes. Elements a server page passes into a client
component's slot prop need a `key`, or React warns in development.

Owner only, in `adminGroupTools.ts`: **Group** (Scheduler tab, `AdminGroupButton`) lists who is on a group or parent plan and who pays,
moves one person onto their own plan (`separateFromGroup`: same time, term and credits, solo price with their discount from the next bill,
their unpaid group bill closed; a group payer must hand over first) and changes the payer (`changeGroupPayer`: a running member of a group
plan, or for a parent plan a parent linked to every child). **Parent links** (Account card, `AdminParentLinksButton`) shows a person's links
both ways and links a parent and child directly as ACCEPTED (both told, the child can still end it) or ends one. **Fix** on an approved
payment in the Money tab (`adminPaymentTools.ts`) corrects its amount or day (`reviewedAt`, noon Eastern) without touching what it paid
for. Any admin: lessons can be renamed (`updateLessonText`) and announcements edited (`updateAnnouncement`, which also rewrites the bell
entries still carrying the old words).

## Scholarships and Set up plan (added 2026-11-09)

A scholarship (`ScholarshipCode`, `scholarships.ts`) is a percent off the **6 Month plan only** (`SCHOLARSHIP_TERM`, `discountPercentForTerm`); 100% makes it free. A $0 plan bill settles itself (`settleFreeBill`, `freeBills.ts`) through the ordinary `approveZellePayment`, so a full-scholarship student is a regular subscriber who never pays: `installmentsPaid` counts up, credits and weekly classes arrive each 28 days, access is PAID (access never looks at the amount), and no bill stays open, so there is no bill bar, lapse or lock. The approval's bell says "Covered by your scholarship" for a $0 bill (one notice; `skipStudentNotice` / `settleFreeBill(id, { quiet: true })` when the caller tells the student itself). Plan notices never mention a payment on a $0 plan (`nextBillSentence`, `pauseMovesSentence` in `planSetupRules.ts`).

**A full scholarship is never a bill (the owner's rule, 2026-11-11; `scholarshipPlans.ts` database side, `scholarshipWording.ts` pure wording, `tests/db/scholarshipBills.test.ts`, `tests/scholarshipWording.test.ts`).** A student at 100% is never given a bill to pay and never reads "pay", "bill ready", "installment due" or "$0.00". Every place that could show or announce a plan bill leaves a $0 one out or settles it: `getOrCreateOpenInstallmentPayment` (settles on open), the daily `payment-plan-installments` job (first thing, `settleCoveredBills` settles every open $0 bill on a running plan and brings an unsent bill of a now-$0 plan down to $0; `notifyInstallment` and `sendPaymentPlanInvoiceEmail` return for a $0 amount; the overdue loop settles instead of escalating), `lapsePlanForNonPayment` (a solo plan whose price is $0 is settled and never canceled or locked), `getBillDue` (the bill bar needs `amountCents > 0`), `planBillTarget` and `resendPlanInvoice` (no $0 bill to resend), and every "overdue" or "due" list for the studio (`getAdminPaymentPlans.isOverdue`, follow-ups and reminders, Needs you, `getSubscriptionStats`, `getDueWeek`, the Data page, Today's `billOverdue`), which all need `installmentAmountCents > 0`. A new list or notice about bills must add the same condition. A scholarship raised to 100% while a bill is open and unsent makes that bill $0 and settles it (`claimScholarshipCode`, Set up plan); a bill already sent in for review with real money stays for the owner. Only an UNCLAIMED code can be edited (`updateScholarshipCode`), so editing never touches a running plan. The covered notice is `coveredBillNotice` ("Your scholarship covers your next 28 days. ... Nothing to pay.", button "See your classes"), a price moved to $0 is told as "Your scholarship covers your plan" (`planPriceChangeNotice`), and the record page of a covered bill shows "Covered" with no amount, payer or method (`buildReceipt`).

**Renewal past the sixth bill**: when a plan's LAST bill settles (`applyPlanInstallment`) and `planContinuesOnScholarship` says yes (solo, 6 Months, price $0, a claimed scholarship of 100% that is not ended, the account not banned, not payment locked, not an admin), the SAME `PaymentPlan` row goes on inside the approval's transaction: `termMonths` grows by 6 (`SCHOLARSHIP_RENEWAL_CYCLES`), it stays ACTIVE and `nextDueDate` moves to the end of the cycle, so there is never a moment without a running plan (access, the weekly time, weekly classes and credits all read an ACTIVE plan as before; no new row, no schema change, installment numbers just count on 7, 8, ...). One winner per approval makes it happen once. The student gets ONE notice in place of the per-bill one ("Your scholarship plan continues. Nothing to pay.", `afterScholarshipRenewal`, payments switch for the email) and it is audited as `plan.scholarship-renew`. Safety net in the daily job (`renewCompletedScholarshipPlans`): a COMPLETED solo 6 Month plan whose paid 28 days end within the bill lead days (and are not over yet), whose holder has a 100% scholarship and no other running plan, is reopened with one conditional update (price $0, the old price kept in `listAmountCents`, next cycle starting where the paid one ended) and its first covered cycle settled quietly. A plan that ended before the lead window, or whose paid days are already over, is not brought back (use Set up plan). A claimed scholarship has no end date (`expiresAt` is only the last day to CLAIM), so "expired" means ended by the owner.

**A partial scholarship (1 to 99%) is an ordinary bill that says what is left**: the due notice, the overdue notice, the invoice email (`scholarshipNote`), Resend bill and the overdue follow-up reminder add `scholarshipDueLine` / `scholarshipOverdueLine` ("Your 50% scholarship covers $90.00 of this bill. $89.99 is left to pay." / "With your 50% scholarship, $89.99 is left to pay."), computed from `PaymentPlan.listAmountCents` (the price before the discount) and the bill's own amount (`describeBillScholarship`, `partialScholarship`). The scholarship is not named when it is not what set the price: another plan length, a bigger personal discount, an exact price set by the owner (no list price), or a group bill (a group member's bill just asks for their share; the wording above is for solo plans).

**Set up plan** (owner only, first item in the student page's Plan menu, `AdminPlanSetupButton`, `planSetup.ts`): weekly time, first class (this week up to 12 weeks out) and scholarship (keep, Full, or a percent) in one step, from no plan, a plan waiting for its first payment, or a running plan (not group or parent plans, not while paused). Any scholarship means 6 Months. A scholarship given here is a `ScholarshipCode` row created already claimed (note "Given by the studio"), so Billing > Scholarships shows and ends it like any other. `PaymentPlan.startsAt` (Eastern midnight of the first class) holds the start: `applyPlanInstallment` starts cycle 1 on it when it is later than the approval, and a running plan's next bill and credit expiry move by the whole weeks between its current first class and the new one (either way; the same date again moves nothing). The plan builder clears `startsAt` when it re-anchors from a past date. One notice to the student (`planSetupNotice`); audited `plan.setup` and `scholarship.grant`. Tested in `tests/db/planSetup.test.ts` and `tests/planSetupRules.test.ts`.

**One booking rule for every weekly class**: `createReservedBookingIfAbsent` (the only way a plan's weekly class is booked: daily job, approval, time move, resume) refuses a class before the plan's `startsAt` or inside a pause window (`planMayBookAt`). Before this, the daily job ignored pauses, so moving a paused plan's weekly time let it book classes during the pause.

## Scholarships on group and parent plans (added 2026-11-12, `groupShares.ts`, `groupScholarship.ts`)

A scholarship belongs to ONE PERSON, so on a group or parent plan it takes its percent off THAT person's share only, on the 6 Month plan only. The group still has one per-person price (the family bundle's per-student price, or the solo price for one child); `groupShareCents(base, term, percent)` (pure, tested) is a person's share, and the first payment is the shares added up (`checkoutTotals` returns `sharesCents` for the screen; `createFamilyPlans` and `createParentPlans` price the same way on the SERVER from each account's claimed codes, `scholarshipPercentsFor`, never from the browser). A member's plan row carries their share in `installmentAmountCents` and the group price in `listAmountCents` (null when they get no scholarship). The owner's general personal discount is still not used in a group.

- **Who types a code.** The payer, on that person's row on the plan form (the small "Have a scholarship code?" on the row's own status line, 6 Months only; the payer's own row and a parent's "I'm learning too" row use the ordinary claim). `claimScholarshipForMember` accepts it only when the person has an ACCEPTED, fresh (7 day) group invitation from this payer or an ACCEPTED parent link, the code was made for THAT person's own email, and it is unclaimed, unrevoked and unexpired (`claimScholarshipCode(..., by)`, one caller). The code binds to the MEMBER's account, the tries count against the payer (10 an hour), and the member is told by a notice. Group invitations are spent when the group is created, so after that a family member claims their own in Settings; a parent link persists, so a parent can type a child's code any time. The payer sees a person's existing scholarship percent only once that person has accepted them (`scholarshipPercentForAccepted`, so the price on screen is right), never for an arbitrary address.
- **The price check runs after the acceptance check.** `expectedFirstPaymentCents` is compared INSIDE the transaction after "everyone accepted", so a wrong guess can never be used to learn a stranger's scholarship. A screen that shows the plain group total is accepted (the person pays the smaller real amount).
- **A covered share is $0 and never a bill.** A member's $0 bill settles itself (`settleFreeBill`) and `syncGroupBundle` never holds a $0 bill in the payer's combined bill. A group whose every share is covered starts by itself (`settleFreeStart`, `freeBills.ts`): nothing to pay, every plan running. The Plans page shows a payer whose own share is $0 the group's combined bill (`groupBill`).
- **After the group is running** a scholarship claimed or revoked changes that person's share from their NEXT bill (`applyToRunningGroupPlan` in `accountDiscounts.ts`; nothing already open is rewritten). A payer switching in from a solo plan gets their own share (the start payment less the others' plans, `payments.ts`), and a lone survivor pays the solo price less their own scholarship.
- **Not done:** a 100% group member does not renew past the sixth bill (the group plan completes with everyone's), and notices for a group bill do not name the scholarship.
- Tests: `tests/groupShares.test.ts`, `tests/db/groupScholarship.test.ts`.

## Finish the job where you are (added 2026-11-09)

The owner's rule: one job, one screen. Never answer "go to X first"; fix the cause in the same dialog (`PlanFixError` / `resolvePlanFix` / `PlanFixPanel` in `planFixes.ts` for plan tools; Set up plan returns its own `fix`). Links that carry a job (`?do=`, `?id=`, `?slot=`) are built by the helpers named below, never by hand.

- **Booking at any time** (`adminBooking.ts`, `adminBookingRules.ts`): Book a class on the student page offers any day and a typed start time, made on the spot as a hidden one-off slot (`adminBookClassAtTime`); days off ask "You don't usually teach Saturdays. Use it anyway?"; a past day records a walk-in (booked and marked Present). The picker reads times as the student sees them (`getOpenSlotsAction(studentId)`): "Reserved for them" (released when booked), another plan's time ("Sam's weekly time", `overridePlanHold`, admin-assisted only), contact holds. `NoFreeCreditError`: students keep their wording; the owner gets "Add 1 credit and book" in place (Book, Requests, Reserved > Book it), owner only (`topUpForOneClass` checks). `/admin/schedule?view=RESERVED&name=&email=&phone=` prefills a reservation. A reservation kept at a typed time on a day off (`oneOffReservationClash`) blocks every kind of booking that overlaps it: Book, Reschedule, family classes, extra sessions and a plan's weekly auto-booking.
- **Weekly times in one step** (`weeklyTimeOptions.ts`, `weeklyTimeRules.ts`, `weeklyWindowMove.ts`): Set up plan, Weekly time and the plan builder list every time no other live plan keeps (`getWeeklyTimeOptions`; `getReservableSlots` stays the students' list), with clashes named ("Sam has Dec 2", fixed by starting after it or `moveClashClassAction`), holds and waitlists. "Another time…" makes a 45 minute window in the same transaction (`ensureWeeklyWindow`, audited `schedule.add-time`). Editing a window that moves people refuses naming them, with "Move everyone with it" (`moveWindowWithEveryone`). Close a day can move its classes instead (`moveClosedDayClasses`). `AdminPlanSetupButton` opens on the `bnp-open-plan-setup` event (`detail.slot` as "scheduleId:chunkIndex" or `{ scheduleId, chunkIndex }`).
- **Student page does everything**: `?do=credits|book|plan|payments|setup|message|note|scale|support|discord` (`personActionHref` in `commandRecents.ts`; Cmd-K person jobs come from `personActionsFor`). The Money section is `PaymentQueue personView` (approve, reject, Mark paid, refund with "also cancel their classes", cancel bill, fix, receipt) with its own Notify switch on by default (place `payments`), because a payment result is something the student waits for. The Plan menu adds Resend bill, Record payment, Settle late payment, Cancel plan, a personal discount in Plan settings, and Group for every group the person pays for (`AdminPlanMoneyTools.tsx`). **Mark paid** (`markBillPaid`, owner, audited `payment.mark-paid`) records money that came another way. `/admin/payments?user=` / `?id=` / `?q=` via `adminPaymentLinks.ts`. Unmatched bank emails: "Find the student" (`attachReceiptToStudent`) opens their next bill when they paid early; amounts must still match, and when a group's freshly opened total differs every bill that open made is put back exactly as it was (`undoOpenedBills`, serializable, only ever restoring a bill still unsent and open), so nothing is left open early.
- **Today, Needs you, support**: `/admin/today?day=YYYY-MM-DD` (`teachingDayRules.ts`); each class row has a More menu (`ClassRowMenu`: Reschedule, Cancel, Message, Note, In person, next scale with "Release anyway" via `releaseNextScaleAction`, audited `scale.release`), "Send Discord steps", "Message this class" and a "Still to mark" group; Attendance and the top-bar panel reuse `ClassMoveCancelButtons`. Needs you is built from `getAttentionItems` plus overdue follow-ups (`buildNeedsYou`); expandable rows act in place (`NeedsYouList`). A support thread shows `SupportAccountPanel` (payments, classes, scale) and "Next open chat". Admin alerts link to the exact person or payment. The raw scale Unlock sends the same notice as approval (`sendScaleUnlockedNotice`).
- **People**: a Contacts class form entry has a More menu with Send sign-up link (`sendRegisterInvite(..., { fromStudio: true })`: no referral code, `/register?email=`) and Hold a time (Schedule > Reserved filled in); a contact with an account offers Set up plan with their held time. Follow-ups expand in place, "Remind all N", and headings open filtered lists (Accounts `?filter=trial|credits|discord`). A group or parent bill's reminder and Resend bill go to the payer, for the combined bill (`planBillTarget` in `planBillPayer.ts`). Staff > Add staff (`staffAdd.ts`). `/admin/messages?to=<id>,<id>` (`messageComposeHref`) opens a filled composer (Accounts bulk bar, side summary). A person's change history matches their plans', groups', payments' and classes' ids too (`accountAuditWhere`, `accountAudit.ts`). Sent messages show "Replied". System > Automatic tasks has owner-only Run now (`runJobNow`, `jobRunNow.ts`; it waits for the run to end and answers with its real result, and a lock older than a minute is taken over): every scheduled function exports `runX = () => runJob(...)` and is listed in `RUNNERS`. Admin > Lessons lists the database scales (`listScalesForLessons`), so a scale added on Roadmaps gets lessons.
- **Students** (`inPlaceLinks.ts`): `/billing/plans?slot=` preselects a weekly time and `?who=parent&child=` a linked child; `/lessons?changeTime=` opens the weekly-time picker; `/billing/history?pay=<id>` opens that payment's sheet (rows have Pay / Resubmit); the approval notice opens `/billing/receipt/<id>`; a parent group's bill notice goes to `/parent`, and a rejected bill that someone else pays (a parent or group payer) is reported to that payer with a link to where they pay (`rejectZellePayment`), never to the child. Onboarding keeps `?next=` through the phone-confirmation step too. Sign-up and onboarding carry `callbackUrl` / `?next=` (`safeCallbackPath` for every redirect taken from a URL). Discord connect returns to where it started (path signed into the OAuth state, `makeState` / `readState`); `JoinClassButton` becomes "Connect Discord and join". A group member with no weekly time lands on "Book a class"; a group plan's time is changed by asking (Atom), never self-changed. Billing > Plans has Pause, Change length and Cancel rows (`PlanControls`). A scholarship code can be claimed on the 6 Months card.
- **Parents and invites**: friend requests, parent links and group invites (`GROUP_INVITE`, bell not Mail) carry `?answer=<id>` (`bellAnswers.ts`) so the bell shows Accept / Decline (`answerFromBellAction`, same functions as their pages); a Mail row in the bell opens its target directly. A parent's request for an email with no account is saved (`ParentLinkInvite`, 30 days, same answer either way) and claimed when that account confirms its email (`claimParentInvites`). Home shows "Your child(ren)" and Parent mode in the sidebar and profile menu (never the dock); a paying parent is not pitched a trial. "Ask my parent to move or skip this" (`parentAsk.ts`, `PARENT_CLASS_ASK`) opens `/parent/<child>?move=<booking>`. "Ask to book together" sends a friend request by email (`askToBookTogether`). Every ask is a `FriendEmailAsk` row (account or not), and the sender's /friends "Sent requests" lists asks only as the typed email and "Waiting" (`getEmailAsksSent`; the linked friend request is left out of `getPendingRequestsSent`), so the list never tells whether an address has an account; an accepted ask becomes a friend, a declined one still reads "Waiting" until it is 30 days old. An ask only makes (and owns) a request when no request row of any status exists between the two people and neither blocks the other (`makeAskRequest`); everything else is left exactly as it was. A request later sent by username stops being the ask's, ask-made requests skip and do not count toward the hourly friend request cap, withdrawing an ask deletes its request unless accepted, and the data export lists asks only by the typed email (an ask-made request appears once accepted). So no screen, limit or export changes depending on whether an asked email has an account (`tests/db/askPrivacy.test.ts`). A request to someone you are already friends with is refused, never a reset to waiting. An ask to an address with no account becomes a real request once that account confirms its email (`claimFriendEmailAsks`, next to `claimParentInvites`). Withdraw removes the ask and its unanswered request.

## Bill bar and the non-payment lock (added 2026-11-02)

`BillBar` (`components/billing/BillBar.tsx`, under the top bar on every signed-in screen, cannot be closed) shows from the day a renewal bill (second payment on) opens, `payments.installmentLeadDays` before it is due, until it is sent. It reads `billDue` from the live status (`getBillDue` in `meStatus.ts`; a parent sees a child's parent-plan bill and goes to `/parent`, the child never does). Wording is `billBarText` (`billBarRules.ts`, tested): a friendly reminder through the due day, red "we still haven't received your payment" for 2 late days, then "You will lose access in X days". When `payments.lapseAfterDays` pass, `lapsePlanForNonPayment` cancels the plan as before AND `lockForNonPayment` (`paymentLock.ts`) sets `User.paymentLockedAt` on whoever pays the bill (never an admin, never for a first bill that never arrived) and bumps `sessionVersion`. A locked account is refused like a ban (`authorize`, `loginStepOneAction`, `getServerAuthSession`) with `PAYMENT_LOCKED_CODE` (`paymentLockCodes.ts`, browser safe), and every sign-in screen then opens the public `/account-locked` page (contact support opens Atom). Only an admin lifts it ("Lift payment lock" on the student page, audited `user.payment-unlock`); the canceled plan stays canceled.

## Plan links: who pays and kids (added 2026-12-28)

The plan link builder (Billing > Plans > Plan links, `PlanLinkBuilder`) finds the person who pays by name, email or phone (`searchPlanLinkPeople` in `planOffers.ts`, terms from `planLinkSearchTerms`; owner only): accounts, class form senders and people added by hand are listed under the box, one row per email, and a typed full email works for someone new. Kids' accounts a parent manages, admins and banned accounts never show; a person with no email on file is listed but cannot be picked, because a link is tied to an email. **A kid on a parent plan needs only a first name and no email** (the owner, 2026-12-28): `parsePlanOfferDetails` and `createParentPlans` ask a child only for a name, because the parent pays every bill and a child's name is never matched against a bank email. The payer, a parent who learns too, and everyone on a group plan still need a first and last name. The email box for a kid is behind "They already have their own account". **Siblings can share a weekly time in a plan link** (the owner, 2026-12-28, later the same day: "Can I put them on the same slot"): in the builder the owner may pick the same time for two or more kids (and the parent). They then take one class together and hold ONE seat, by the existing rule that a plan group sharing a class is one seat (`holderUnit`, `ignoreGroupId` in `createReservedBookingIfAbsent`), so it works on a one-seat time too; each kid still has their own plan, price, credits and class row. The builder says who shares ("Noah and Lily share Tuesday 6:00 PM ..."), and the customer's page says "together with ..." (`sharedOfferTimes`). Only a plan link allows it (`allowSharedTime` on `createParentPlans`); a parent picking times on the plan form still gives each person their own (`duplicateWeeklyTime`). This replaces "every person has their own weekly time" (2026-10-29) for owner-built links only.

## Shared class discount (added 2026-12-28)

People who take one weekly class together (same day, same time) each get a percent off their own plan: `pricing.sharedClassDiscountPercent` (Admin > Billing > Plans > Prices, "Shared class discount", 10 by default, 0 is off; `PricingConfig.sharedClassDiscountRate`, `sharedClassPriceCents` in `groupShares.ts`, the usual .99 ending). The same percent on every plan length (the owner, 2026-12-28, after trying $300 and $280 flat: "flat 10% of all plans if they are in a group of two and above on the same day"): two people pay $359.98 instead of $399.98 on 1 Month, $323.98 instead of $359.98 on 3 Months and $295.98 instead of $329.98 on 6 Months. It is taken off the price BEFORE a person's own scholarship or personal discount, which then apply as always. Two ways in: (1) a plan link with two or more people on one weekly time gives it to each of them (`createParentPlans` with `allowSharedTime`, `quotePlanOffer`, `offerPeoplePriceLine`); (2) the owner's switch in a person's **Plan settings** ("Shared class discount", `setSharedClassDiscount` in `adminPlanTools.ts`, audited `plan.shared-class`, takes the Notify switch), for any running plan, solo ones too, turned on for EACH person who shares and off when they go back to a class of their own. `PaymentPlan.sharedClassListCents` (migration `20261228120000_shared_class_discount`) holds the price before the discount while it is on, so off puts back exactly that price; anything that takes a fresh price (a new length with its own price, an exact price) clears it. **It follows the schedule by itself on a group or parent plan (the owner, 2026-12-28: "I don't want to be obligated to change it back when they change days"; `src/lib/sharedClass.ts`):** after any weekly time move (`changeReservedSlot`, every caller) the moved plan and the group mates now on its time gain it, and mates left alone on the old time lose it (`syncSharedClassAfterMove`); after a plan ends or leaves its group, whoever shared its time loses it (`syncSharedClassAfterLeave`, from `afterFamilyPlanEnded` and `separateFromGroup`). The price changes from the next bill (open bills are left), the person who pays is told, and it is audited with no actor. Anything else that moves or ends a group member's weekly time must call one of the two. The switch is still there for what the schedule cannot show (two people on separate plans of their own). The studio may now move a person onto the time someone of their own group keeps (`changeReservedSlot` with `byAdmin`, `groupMates` in `adminWeeklyTime.ts`): they share it as one seat. Two people on separate solo plans can only keep the same time when that time has 2 seats (Schedule > Times). Tests: `tests/db/planOffers.test.ts`, `tests/planOfferRules.test.ts`.

**The plan link page names every discount (2026-12-28, the owner: "all of their discounts have to show clearly, for transparency").** `quotePlanOffer` returns `breakdown` (the regular price, everyone at the 1 Month price, then each discount with what it takes off: plan length, group, shared class; for one person also their own scholarship or personal discount, added in `getPlanOfferView`), and the lines add up to the price exactly (tested). `OfferPriceBreakdown` (`components/billing/`) draws it on the customer's page (signed out and signed in) and in the builder under "What they see on their page". A new discount that can change a link's price must be a line there. The customer's flow, checked in a browser: open the link, sign in or sign up with that email, read people, times and prices, tick the terms, "Accept and pay", and the Zelle sheet opens on the same page.

## Credits watch list (added 2026-12-28)

Two more follow-up reasons in `adminFollowUps.ts` (so they show in the Overview's Follow up list and the morning email with no other wiring): **Credits but no class booked** (`unbooked`: a student with at least one class worth of FREE credits, meaning the balance less what booked classes hold, `heldCreditsByUser`, and no class coming up; a paused plan is left out; each row shows the number, `FollowUpPerson.note`) and **Out of credits** (`outOfCredits`: no running plan, a class in the last 45 days, less than one class of free credits and nothing booked). Both have a one-click reminder (`followUpReminders.ts`, same once-a-day guard). A list about credits must subtract held credits, never read `classCredits` alone. Tested in `tests/db/followUps.test.ts`.

## Second parent (added 2026-12-28)

A kid can have up to TWO parents (`MAX_PARENTS_PER_CHILD`, `src/lib/coParents.ts`, table `CoParentInvite`, migration `20261228170000_co_parent_invites`; the owner: "I want to be able to add a second parent, with their email"). A parent who already manages kids asks another grown-up by email on the Parent page (`SecondParentPanel`, `parent/co-parent-actions.ts`); that person accepts from their own account (only the account whose own CONFIRMED email was asked can answer, once), and is then linked, as ACCEPTED `ParentLink` rows, to every kid the asking parent has that still has room. The answer to the asker is the same whether or not the email has an account (an address with none gets the sign-up invitation, and the request waits on their Parent page for 30 days). The studio does the same directly from **Parent links** on the first parent's page ("Add a second parent for their kids", `adminAddCoParent`, owner only, audited `parent.co-add`). **The one rule parent mode rests on still holds: a kid never picks who controls their account.** A kid's own "accept a parent" path still refuses a second parent (`hasOtherParent`); only an account that is already an accepted parent, and is not itself a child account, can ask. A second parent does everything `assertParentOf` allows (see progress, book, move and cancel classes, move the weekly time, answer friend requests). **Bills stay with whoever pays** (the group's payer): the second parent sees no bill and cannot end a plan. The accepted `CoParentInvite` row records who added whom: the parent who added them can remove them, the second parent can leave, and nobody removes the parent who added THEM (`removeCoParent`). A kid with no email of their own must always keep one parent, so with two, either may leave (`endParentLink`, `adminUnlinkParent`, `managedChildrenOf` count only a kid's LAST parent). A managed kid's class notices are copied to every parent (`copyToManagingParent`). Kids the first parent adds LATER are not shared by themselves: ask again. Tests: `tests/db/coParents.test.ts`.

## Confirming a deploy from outside (added 2026-12-28)

`/api/health` answers with `version`: the first 7 characters of the commit the running build was made from (`BUILD_COMMIT`, inlined by `next.config.mjs` from Netlify's `COMMIT_REF`; null off Netlify). After a merge, `curl https://bassnotepiano.com/api/health` and compare it with the merge commit: a match means that build is live, and `database: "ok"` means its migrations ran against a reachable database. Until it matches, the deploy is still building or failed (then read the Netlify deploy log). Netlify posts no status to GitHub, so this is the only check a session can run itself.

## Call-outs and makeups (added 2026-12-28)

A call-out is a student telling the teacher they cannot make a class (the owner: "if people call out it is getting harder to keep track"; `src/lib/callOuts.ts`). Cancel on any class row (`CancelDialog` in `ClassRowActions.tsx`) asks who is canceling: "I am canceling" or "They called out" (`adminCancelClassBooking(..., { calledOut: true })`, `canceledReason` then starts with `CALLED_OUT_REASON`, so the weekly job never books it again). Either way the credit is kept as a makeup that does not expire (`keepCreditsForStudioCancellation`), which is the existing rule for a studio cancellation: a call-out is the teacher agreeing to the miss. A no-show is still marked No-show and charged. Nothing then has to be remembered: the Follow up list (and the morning email) has **Makeup to book** (`listMakeupPeople`: kept `STUDIO_MAKEUP` credit for at least one class and no class coming up; the row shows the makeups owed and, from the second one, "called out N times in 60 days"), with the one-click reminder; and the daily `credit-expiry` job runs `sendMakeupNudges`, which reminds the student 3 and 10 days after the missed class, once per step per missed class (`makeup-nudge:` markers), and stops by itself once they book. Someone under Makeup to book is not also listed under Credits but no class booked. Tested in `tests/db/followUps.test.ts`.

## Admin detour pass (added 2026-12-30)

The owner's rule again ("I should be able to create the schedule while I'm changing their dates"): a picker in an admin dialog must let the owner make the thing it lists, and a refusal must carry the fix. `docs/UI-AUDIT-LEDGER.md` "Admin detour pass" lists the 25 detours found, the 9 fixed and the rest in order. Fixed: the plan link builder's time pickers have "Another time…" (`addPlanLinkTime` makes the weekly time at once, because a link names a time the customer accepts later); Schedule > Reserved takes a typed time on a teaching day when it does not touch a class time (`createOwnerReservation`); every cancel dialog has the call-out choice (`CancelWhoChoice` in `ClassRowActions.tsx`, the student page included); Follow up rows carry the job that clears them (`JOB` in `FollowUpList.tsx`, `personActionHref`). **Owner adds a kid by name** (Parent links on the parent's page, "Add a kid by name (no email)", `adminAddKidByName` in `kidLogin.ts`, audited `parent.kid-add`): a managed kid under an account that already exists, first name enough. It makes a NEW empty profile; it does not move lessons, credits or a plan off the parent's account.
**Second parent with no account (2026-12-30):** the studio's "Add a second parent for their kids" no longer refuses an email with no account. `adminAddCoParent` saves the request as if the first parent had asked (a PENDING `CoParentInvite`) and emails the steps (`coParentInviteEmail`, pure and tested: create the account with this email, confirm the code, Parent mode opens with the request, tap Accept); the link is `/register?email=&callbackUrl=/parent`. Nothing is shared until the account that confirms that email accepts, and the email names no kid.

## Top bar and dock for the owner (2026-12-30)

- **The Admin switch is one round button** (`AdminViewSwitch`): two arrows around a letter, A on the admin view and S on the student view; the arrows turn half a circle on a flip. Still `role="switch"` named "Admin view".
- **Attendance is a window again, at every width** (`AdminAttendanceQuickPanel`, `.toolbar-attendance`, beside the switch on phones too): a `Dialog` (a bottom sheet on a phone) listing the classes waiting for a mark ("To mark") and the rest of today's ("Later today"), each with Present, Absent and Move side by side under the name (2026-12-30, later the same day; Absent records a no-show; Move opens the studio's own `RescheduleDialog`, the window stepping aside for it and coming back after); a marked row keeps Undo until the window closes. Same rows and actions as Today (`getBookingFeedAction`, `markAttendanceAction`, `undoAttendanceAction`) and the same Notify place (`attendance`). This replaces the 2026-11 choice to make the button a plain link to Today. The profile menu's row ("Attendance") opens the same window.
- **The dock's selector is liquid** (`DockLiquid` inside `.mobile-tabs`, `navigation.css` "liquid selector"): the highlight behind the current tab is a drop. Its head runs to the tapped tab on a stiff spring, the tail follows on a soft one, and an SVG goo filter joins them, so it stretches, lets go, sheds two droplets and pools where it lands. It is the tab's own grey (`--c-ink` at 11%), not white water. Only while a tab changes; reduced motion jumps. `liquid-glass-navbar.tsx` is no longer what draws the dock (the dock is `AppDock`'s plain `nav.mobile-tabs`), so change the dock there, not in the navbar file.

## Transfer history: an account that was really the kid's (added 2026-12-30)

A parent signed up with their own email for a kid who had none, so one account carried the kid's lessons, credits, classes and plan under the parent's sign-in (the owner: "Move him. You have to move him"). Parent links > "Add a kid by name (no email)" has a **Transfer history** box (owner only, `addKidByNameAction(..., transferHistory)`, `makeAccountTheKids` in `src/lib/accountSplit.ts`, audited `account.make-kid`). Nothing is copied between accounts. **The account itself becomes the kid's profile**: same id, every record still on it, the kid's name, a managed (`.invalid`) email, no password or phone, sessions ended. **A new account is made for the parent** with the old email, canonical email, password hash, phone and payment lock, linked as the accepted parent, so the parent signs in exactly as before and opens the kid from the profile menu. What the old account did as a grown-up goes with the grown-up in the same transaction: kids it manages (`ParentLink.parentId`), `CoParentInvite.parentId`, groups it pays for (`FamilyPlanGroup.payerId`), `PayerAlias` rows (the names its bank uses) and push subscriptions. The kid's running plan (at least one bill paid, not already in a group) joins a new PARENT group of one paid by the parent: same price, dates, bills paid and weekly time, and the existing parent-plan rules then bill the parent (`listParentBills`, `familyPayerOf`). A plan still waiting for its first payment is left as it is. An empty profile of the same name added a moment ago is removed first; one with anything on it refuses. Refused for staff, a banned account, a kid's profile, an account that already has a parent, or when the kid's name equals the name on the account (rename the account to the parent first with Edit details). The page the owner is on stays the same address and is now the kid's page. The parent is told only with Notify on. Not undoable by a button. Tests: `tests/db/accountSplit.test.ts`.

## Families on the People list (added 2026-12-30)

Parents and the kids they manage sit together on Admin > People (the owner: "make it look like they're together ... a link, a chain"). `groupFamilies` (`src/lib/familyRows.ts`, pure, tested) takes the rows in name order and the ACCEPTED `ParentLink` rows between people on the list, and puts each family in one block where its first member stood: parents first, then kids, a second parent included. `UserList` draws one rail down the block with a chain mark (`Link2` in `appIcons`) on its first row, and each row's quiet line starts with "Parent of Yosef and Sara" or "Kid of Dawit and Mimi" (first names). A link to someone a filter hid joins nobody. A managed kid's placeholder email is not shown on the list.

## The sheet behind every name, the "+", templates and Recent (added 2026-12-30)

The owner asked for all 100 ideas from the admin audit, built in batches ("build all batch without stopping"); this is the second.
- **A student's name opens a sheet, not a page** (`src/components/admin/PersonSheet.tsx`): `PersonLink` is a real link to the person's page that, on a plain tap, opens the one `PersonSheetHost` mounted in the admin layout (Cmd or Ctrl click still opens the page; outside the admin no host is mounted, so it is just a link). The sheet (`personPeekAction`, now with `nextClass`) shows the facts, the next class with **Move it** (`RescheduleDialog`, the sheet steps aside) and **Called out**, **Note** inside the sheet, **Add 1 credit** (owner, two taps, `giveMakeupClassAction`), Message, and Book, More credits, Plan and Payments as links with the job open. Names use it on Today, Follow up, Billing > Payments and Plans, Schedule > Requests and the attendance window. A new admin list should use `PersonLink` for a student's name.
- **"+" on every admin screen** (`AdminNewButton`, `.admin-new` in navigation.css): a quiet round button above the dock (bottom corner on a computer) listing what the studio creates: Enroll a student and Plan link (owner), Add a person (`/admin/users?add=1` opens the form), Weekly class time, Reserve a time, Message or announcement. Hidden on a person's page.
- **Message templates** (`src/lib/messageTemplates.ts`, pure and tested): chips in the message sheet (`QuickMessageButton`) fill the title and words (Running late, Class starts soon, Book your makeup, Great work, Practice nudge); the teacher still reads and sends.
- **Recent** (`RecentPeople.tsx`): the last six students opened on this device are chips above the People list (localStorage `bnp-recent-people`, name and id only).

## Batch 3 of the admin ideas (added 2026-12-30)

- **The name sheet does the plan's jobs too**: `personPeekAction` now returns `plan` (id, paused, until) and `canEnroll`; the sheet shows Weekly time (`AdminWeeklyTimeButton`, which can make a new time) and Pause or Resume (`AdminPausePlanButton`) for a running plan, and "Enroll them" for the owner when there is no plan yet.
- **The day in one line on Today** (`daySummaryLine` in `teachingDayRules.ts`, pure and tested; call-outs counted by `countCallOutsOn`): "2 came · 1 absent · 1 called out · 1 to mark · 1 still to come" under the day's title.
- **A countdown on the class in progress** (`ClassTimer`, Today only): "32 min left", in the accent for the last five minutes; ticks twice a minute while the tab is visible.
- **Expected in the next 28 days** on the Overview's Payments step (`DueWeek.next28Cents` / `next28Count` in `adminDue.ts`, tested): every running plan's bill due in the window plus the late ones; a paused plan's far date leaves it out.
- **"Open the next scale by itself"** (Setup > Settings > Studio > Next scale, `scales.autoApprove`, OFF by default): the daily `credit-expiry` job runs `autoApproveReadyScales`, which calls the ordinary `approveNextScale` (nothing forced) for every student who is READY, so the checklist and the week still decide. Audited as `scale.release` with no actor. Tested in `tests/db/scaleApproval.test.ts`.
- **Plain questions in the command menu**: "Who owes me", "Who needs a makeup", "Who is not practicing", "Who is ready for the next scale", "Today's classes", "Enroll a student", "Make a plan link".

## Batch 4 of the admin ideas (added 2026-12-30)

- **The makeup is offered on the spot** (`MakeupOffer.tsx`): after a call-out in the attendance window or the name sheet, the student's next three open times show as buttons (`getOpenSlotsAction`, times held for a contact left out), and one tap books it (`adminBookAtSlotAction`, once-only key). The same component, worded for a class, sits in Schedule > Requests under Decline: "Or book them at another open time instead", which books and closes the request saying so.
- **A plan tool refused for a payment in review shows that payment** (`reviewFix` in `payment-plans/actions.ts`): Pause and Bill date now return `fix` and draw `PlanFixPanel` in their own box, like Plan settings.
- **Enroll moves the class in the way** (`ClashMover` in `OwnerEnrollment.tsx`), as Set up plan and Weekly time do.
- **Two more insights** (`adminInsightsRules.ts`, tested; inputs from `busiestHours` and `retentionFigures` in `adminData.ts`): the busiest and quietest weekly times from classes held in 8 weeks (at least 3 times and 12 classes before it speaks), and how long plans that ended had run (a warning when half ended within two cycles).

## Batch 5 of the admin ideas (added 2026-12-30)

- **"Send them a sign-up link" where an email has no account** (`SendSignUpLink.tsx`, `sendSignUpLinkToEmailAction` in `contacts/actions.ts`, the studio's own invitation, once a day per address): on Billing > Scholarships when the typed email has no account, and in Add staff. When the email cannot go out the link is offered to copy.
- **Turning a class time off gives each holder a new time in place**: `getWindowHolders` now returns `planId`, and the confirm box lists each person who keeps the time with a Weekly time button.
- The Overview's "Due in 7 days" row opens the Overdue list when someone is late.

## Batch 6 of the admin ideas (added 2026-12-30)

- **A year of money** (`src/lib/incomeYear.ts` pure and tested, `incomeYearData.ts` queries): Setup > System > **Income** (a sixth Data pill, owner only) shows the approved payments of a year by month (a table whose bars are decoration) with **Download for your accountant** (`/api/admin/income-export?year=`, one line per payment and a total; audited `data.export-income`). Every payer has a **Yearly statement** to keep or print (`/billing/statement?year=`, linked from Payment history; an admin opens anyone's with `?user=`, also from the name sheet; anyone else asking for another account gets a 404). A payment counts on the Eastern day it was approved; a group's combined bill is left out of the studio's sums (as in every revenue figure) and is the one payment on its payer's statement. Data > Students has **Download the student list** (`/api/admin/students-export`, audited `data.export-students`). Both routes answer 404 to anyone but the owner. `csvCell` puts an apostrophe before a cell a spreadsheet would run as a formula, because names are typed by customers: every new file goes through it.
- **Favorites** (`FavoriteStar` in `RecentPeople.tsx`): a star in the name sheet; starred students are chips above Recent on People. This device only (localStorage `bnp-favorite-people`, up to twelve).
- **"I am running late"** in the attendance window, beside Later today: two taps send each student still to come the Running late message with their own name on it (`sendMessageAction`, in the app and by email).
- **Class history in the name sheet** (`history` on `personPeekAction`, `historyLine`): classes taken and since when, no-shows, call-outs in 60 days.
- **Note starters** (`NOTE_STARTERS` in `messageTemplates.ts`): chips above the note box (Worked on, Homework, Went well, Next time, Arrived late, Left early). Two more message templates: We miss you, Ask for a review.
- **Stuck on a scale** is a follow-up reason (`listStuckPeople` in `adminFollowUps.ts`: a paying, unpaused student whose newest unfinished scale has been open 21 days or more; the row opens the scale job). No reminder is sent for it: the teacher decides what helps.
- **Two more insights**: the reason students pick most when ending their own plan (180 days, from `cancellationReason`), and who invites the most new students (a year of `Referral` rows).
- The morning email adds "Yesterday: 3 came · 1 absent · 1 called out · 1 to mark" (`daySummaryLine`), only when an email is going out anyway.

## Batch 7 of the admin ideas (added 2026-12-31)

- **Songs a student has learned** (`RepertoireItem`, migration `20261231090000_repertoire`, `src/lib/repertoire.ts`, `SongsEditor` behind **Songs** in the name sheet; admin only, audited `repertoire.add`): the teacher types a title (one clean line, 120 characters, the same title twice refused, 300 a student). The rows go with the account (cascade) and are in the student's data download (`songsLearned`).
- **Progress report** (`/progress?month=YYYY-MM&user=`, `progressReport.ts` pure and tested, `progressReportData.ts`): one student's month to read or print: classes and how each ended, practice days and minutes, scales finished and the one open, songs learned, and the teacher's notes that are not hidden. Who may open it is `reportViewer`: the student, the studio, or a parent with an ACCEPTED link; anyone else gets a 404. **A parent's copy carries no teacher notes** (`notes: null`): whether parents read them is the owner's decision and has not been made. A class the studio canceled or a pause removed is left off (`classOutcome`). Linked from the student's Profile, the parent's page for a kid, and the name sheet.
- **When your classes happen** on Data > Insights (`hourGrid` in `incomeYear.ts`, `classTimesHeld`): classes attended in 8 weeks by Eastern weekday and starting hour; every cell shows its number, the tint only repeats it. Shown from 8 classes.
- **Went quiet** is a follow-up reason (`quiet` in `adminFollowUps.ts`): no running plan, nothing booked, last class attended 45 to 180 days ago; the row opens Message. No automatic reminder.
- **Insight: new accounts to paying students** (`leads:funnel`, 90 days: class forms, new accounts, accounts with a paid bill).
- **Income** also shows the year before's total, **Who paid the most** (`topPayers`, one line per account) and a **classes download** for the year (`/api/admin/classes-export`, owner only, 404 otherwise, audited `data.export-classes`).
- The name sheet's history adds "8 in a row" once there has been a miss to count from and the run is 3 or more.

## Batch 8 of the admin ideas (added 2026-12-31)

- **Week** is a view of Schedule (`?view=WEEK&week=N`, `getWeekClasses`, pure `groupWeek` / `weekOffset` in `teachingDayRules.ts`, tested): seven Eastern days from today, free days included, every class a name that opens the sheet, "Open day" into Today for that day, Earlier and Later up to 8 weeks either way.
- **Next up** at the top of the attendance window (`nextUpAction`, `pickNextUp`): the first unmarked student today whose class is not more than 50 minutes past its start, with first class, in person, scale, practice out of 7, credits, Discord, the newest note (cut at 220 characters) and "Assign an exercise".
- **Family** in the name sheet (`family` on `personPeekAction`): each linked parent or kid is a chip that opens that person's sheet.
- **Songs you have learned** on the student's own Profile (first twelve, then a count).
- **Missing classes** is a follow-up reason (`missing`): a running plan and two or more no-shows in 30 days; the row opens Message.
- Two more message templates: Welcome, Progress report.

## Owner switches added with batch 8 (2026-12-31, all OFF by default)

The owner asked for the rest of the list; the ones that are a rule or send something by themselves ship as settings that do nothing until turned on (tests: `tests/db/ownerSwitches.test.ts`):
- **Parents read your notes** (`parents.seeTeacherNotes`, Settings > Studio > Progress reports): on, a parent's copy of the progress report carries the teacher's notes that are not hidden. Hidden notes never leave the studio. This replaces "a parent's copy carries no teacher notes" in the batch 7 section for a studio that turned it on.
- **Most classes in a day** (`booking.maxClassesPerDay`, 0 is no limit; `assertDayNotFull` in `bookClass`): a student's own booking is refused on an Eastern day that already holds that many classes ("That day is full."). The studio's bookings (`isAdminAssisted`) and a plan's weekly classes are never refused by it.
- **Messages sent for you** (`messages.autoWelcome`, `messages.autoMissYou`, Settings > Reminders; `sendAutoMessages` in `src/lib/autoMessages.ts`, run by the daily `credit-expiry` job): the Welcome template once when a first plan bill was approved in the last three days, and the We miss you template once to someone on the Went quiet list. Sent in the owner's name through `sendAdminMessage` (Mail, bell and email, the person's own switch respected), once per person by a marker row (`auto-welcome:` / `auto-miss-you:`), at most 20 of each per run.

Not built, on purpose (told to the owner the same day): the big rebuilds of money screens (one Change class flow, one Start someone flow, a Money inbox, drag and drop on a grid), late fees, loyalty and sibling discounts, gift cards, promo codes, partial payments and split bills (each changes what people are charged and needs its numbers and rules from the owner), text messages (a paid provider), kids' birthdays and emergency contacts (new personal data on minors, with a privacy policy change), a second teacher, swapping two students' weekly times, merging duplicate accounts, turning a kid's profile into an adult account, and marking attendance from Discord.
