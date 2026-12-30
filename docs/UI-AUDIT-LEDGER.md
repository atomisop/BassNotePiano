# UI and UX audit ledger

## 17 December 2026 · iPhone layouts

Reviewed on `codex/iphone-studio` from `5fddf988`. This targeted review covers the student and teacher changes in the [phone guide](../DESIGN.md#phone-layouts). The records and bookings are fictional. The public film, login and theme definitions are unchanged.

| Screen | Widths and themes | Review | Finding | Severity | Decision |
| --- | --- | --- | --- | --- | --- |
| Home | 320, 390, 1280, 1440 · Ink and Paper on phones | Golden, frontend design | The next exercise was a text link and the upcoming class could sit below the fold. | High | Show the actual phrase with the current instrument, pair the next class with its date and give joining priority when available. |
| Navigation | 320, 375, 390, 430, 768, 820, 1280 · Ink and Paper | Accessibility, frontend design | The current section changed when opening the piano. Secondary pages repeated the title and moved Back off screen. | High | Keep Practice selected, show one title and move Back from the toolbar into the page at tablet widths. Check keyboard focus after closing More. |
| Large text | 320 and 390 at 125% · Ink | Accessibility, web design guidelines | Overview and Billing nearly touched. The smallest phone truncated Setup and the search prompt. | Medium | Let longer tabs claim more room, keep the view switch compact and reflow the search tools. |
| Practice and duet | 320, 375, 390, 430 · Ink and Paper | Golden, accessibility | A small screen could hide playable keys under navigation. Key names used different spellings in different controls. | High | Keep the keyboard above the tabs. Use the same accidental in the picker, notation, keys and feedback. Keep stored key values unchanged. |
| Studio and Lessons | 320, 390, 768, 1280, 1440 · Ink and Paper | Golden, frontend design | A future class appeared as unmarked before the teacher could take attendance. Next week could omit the first class time. | High | Derive the week from Eastern dates. Show the next start even on a day without a class. Only prompt for today's attendance once class starts. Verified using past, upcoming and joinable test classes. |
| Setup and System | 320, 390, 768, 1280 · Ink and Paper | Golden, accessibility | Back lost the selected setting. Some System views were off screen on a phone. | Medium | Restore the row and focus in all 11 groups. Offer a native System picker at narrow widths. Keep the existing review steps for sensitive changes. |
| System student report | 320, 390, 1280 · Ink and Paper | Golden, accessibility | Opening the full roster from Scales could stall. A single record occupied most of the phone with 15 fields, some clipped. | High | Show ten names at a time, reveal details on tap, and preserve the current search when changing pages. |
| System insights | 320, 390, 768, 1280 · Ink and Paper | Writing guidelines, Impeccable | “Open it” gave no destination. One completed practice day in a week could count as a habit. | Medium | Name each destination. Report the number of students who reached a daily goal at least once, along with the dates compared. |
| People, Inbox, profile and billing | 320, 390, 1280 · Ink and Paper | Frontend design | Counts had different scopes and some empty states repeated their headings. | Medium | Keep totals beside the filtered list, shorten the search fields, show the student's instrument if provided and put plan history beside the plan title. |

### Evidence from the local test school

- The layout sweep covered 88 routes and states in each theme, including expected redirects. Across 514 captures, the checks found no page-wide overflow, cropped navigation or unexpected error pages at the default type size. We checked larger type and rotation separately.
- The automated accessibility scan found no violations in 27 screens and states per theme at 390 pixels. Keyboard checks covered More, the 11 settings groups, browser history, direct links and the student report.
- Both Chromium and WebKit passed 54 rotation and text-size layouts each. A focused WebKit test then changed widths 35 times with regular motion and 35 times with Reduce Motion. Neither run clipped the title or reported a resize warning. The toolbar measures before first paint and schedules later height updates outside the browser’s resize callback.
- Home played the opening phrase for each instrument without logging practice. A browser without Web Audio could still open the exercise. A saved D♭ duet played offline, including both parts. The test removed the download and returned to Practice after reconnecting.
- In System, a blocked transition could leave the previous report in view after its replacement arrived. Giving each report and set of filters its own loading state kept navigation available. Three circuits of the six views with each of three inputs passed, including checks on the destination content. Searching and changing pages also kept the query intact.
- A practice report built from six temporary histories showed the correct seven-day comparison. At 320, 390, 768 and 1280 pixels the reminder stopped for confirmation. Canceling sent nothing. A student account could not open either owner report. The test removed the six histories and verified cleanup.
- Two Chromium runs at 390 pixels recorded no unexpected layout shifts on Home, Practice, Studio, Setup and Students. The first audio tap varied with browser startup. One local interaction took 312 ms. These runs measure a local production build, not real-world speeds.

Golden and frontend design informed the student and teacher layouts. Accessibility, Impeccable, web design guidelines and writing guidelines informed the interaction and copy checks. Core Web Vitals, React best practices and composition patterns informed the measurements, loading states and shared report data. The named Mac plugins in the [audit rule](UI-AUDIT-RULE.md) remain unavailable here. The [Windows tool inventory](#tools-and-boundaries) lists them.

The local production build, type check, lint, 1,075 unit tests and 28 mobile browser tests passed. The mobile runs used [phone navigation](../e2e/rework/phone-navigation.spec.ts) and [piano](../e2e/rework/piano.spec.ts) at two widths.

Both guest forms showed the local human-verification configuration notice. No registrations or inquiries were submitted. The static offline page still logs its existing inline scripts under the report-only policy. Browser emulation does not cover every dialog or replace a physical iPhone test.

## 17 December 2026 · School redesign on Windows

This entry covers the local branch `codex/bass-note-redesign`. The tables below it describe earlier versions. The [design guide](../DESIGN.md) reflects the current colors, typography and navigation. The [teacher guide](TEACHING.md) and [school comparison](MUSIC-SCHOOLS.md) describe the main journeys. The test school contains fictional records. No changes were sent to a live site.

### What changed after review

| Area | Finding | Change | Evidence |
| --- | --- | --- | --- |
| Public home | Competing actions obscured what a visitor could play. Background video kept decoding under the header. | Studio video with pause control, one lesson button, first exercise available before sign-up. Playback stops below the header. | Chromium at 320, 390 and 1440. Motion, pause, reduced motion, play and navigation to the lesson. |
| Public plans and class requests | A group could lose its quote at sign-in. | Carry group size and billing term to the plan chooser. | Four-person quote followed through sign-in. No invitations, charges or real requests. |
| Sign-in | The prior local experiment had changed the original login. | Restore the school's original background, form and card. Protect form submission during startup. | Both local roles, keyboard, mobile, narrow and desktop onboarding. |
| Home and course | Students had to find their place again and connect their next task to an instrument. | Resume the current task, open the right key and use separate entry points for lessons and exercises. | Returning student, trial and full-access accounts. Worksheet navigation and a local film with chapter markers. |
| Practice | Guided and memory scores could obscure each other. Narrow keys overlapped on keyboard focus. | Separate scores by exercise, key and mode. Size the piano to the lesson panel and leave black keys accessible. | Keyboard and simulated MIDI runs, retry, playback-only, reload and pitch checks. |
| Teaching | A teacher could give instructions without a clear return path. | Assign from a student profile or the lesson library. Read an optional score or note and send feedback inside the app. | Guided piano and a written bass check-in, withdrawal, export and student-only access. |
| Admin | Empty data hid clipping. The list of controls made it hard to find or review a change. | Allow longer revenue and contact rows. Group settings under Classes, Students and Studio with search and review. | Test school with pending payments, contacts, bookings, two staff roles and all 77 controls in 11 sections. |
| Parent and booking | The child page skipped a heading level. The spoken weekday choice omitted the visible availability. | Label recent classes and expose the same day and availability to sighted and screen reader users. | Parent account, child with a class history, trial student and weekly plan selection. |
| Roadmap | The count measured complete scales and the percentage measured individual steps. | Use the same completed steps and total for the visible count, value and spoken progress. Count completed scales on the filter. | A sample with three finished scales plus one step reads 10 of 45 steps and 22%. |
| Duet | A student needs to hear a second part and then try the melody alone. | Offer a count-in, guide, accompaniment, adjustable tempo and transposed score with tabs. Changing key stops the current audio and preserves the chosen tempo. | Playback and exported files checked on three instruments. The test compares the recorded notes and count-in between modes. |
| Connection loss | A student lost access to the public exercise. Closing a saved duet offline could cause an unexpected navigation. | A student can keep one public duet on this browser. Close stops the music in place while offline. Reconnecting during playback waits for the student. | Test both themes, a failed replacement, score download, reconnecting during a note, returning to Lessons and removing the saved copy. |
| Browsers without Web Audio | Windows WebKit could play a studio film but could not synthesize notes. A recording inside the signed-in practice route sent visitors to login. | Serve the public exercise from `/audio/tizita`. Play only on request. Explain silent keys and offer recorded MP3s if WAV export is unavailable. | Verified byte ranges for 60 public tracks. Tested the four phrase selections, the right backing track, tempo, transposition, cancellation and recovery. [Guest regression tests](../e2e/rework/free-lesson.spec.ts) also require the practice workspace to stay private. |
| Feedback | A score alone cannot explain which change of position took practice. | Students can add a note and choose whether to share that attempt. Teachers can respond to the specific question. | With two fictional sign-ins, a student missed F once, sent a note and shared five correct notes in six attempts. The teacher’s exercise for D-flat to F was present in her inbox and private export. |

### Tools and boundaries

| Review tools | Status |
| --- | --- |
| Golden, frontend-design, Impeccable, web-design-guidelines and writing-guidelines | Applied to real examples, navigation, density, copy, visual hierarchy and motion. The local skill index lists sources. |
| Accessibility, Core Web Vitals, React best practices and composition patterns | Applied during implementation. Playwright, keyboard use, axe-core and explicit overflow checks supplied browser evidence. No field performance data was collected. |
| Mac-specific skill catalog in the [previous review rule](UI-AUDIT-RULE.md) | These named plugins were unavailable as installed Codex skills in this session. This includes UXKin, Behaves, VectorLab, Charles, intuitive software design, design, design skills, dashboard design, website design, copywriting kit, UI design review, UX UI audit and Superdesign. The checks above describe the tools actually used. |
| Interviews, live-account handoffs, email and phone delivery, real payments and physical printing | Outside this local review. No user research or legal certification is claimed. |

The Windows review exercised 100 account and route combinations across 87 distinct routes. It captured 502 views with sample records, including 306 owner views. Two guest routes, `/wrong-account` and `/verify-phone`, redirected to login in both widths and theme preferences. Separate tests covered 47 open menus, settings, teaching and billing states. The tests checked navigation, overflow, browser errors and automated accessibility rules.

The wider review used 390 and 1280 pixel views in both theme preferences, plus 768 for owner pages. The marketing pages deliberately retain Ink. Additional views used 320 and 1440. Guest attempts to access protected routes sometimes show the sign-in screen. A check of a redirect is not a review of the protected form. The previous checklist includes more combinations of transient states, delivery providers, browsers, assistive technologies and account permissions than were exercised here.


Filled in during each full audit, as `docs/UI-AUDIT-RULE.md` requires. One table per area. An audit is finished only when every skill in
the rule has a row (run or N/A with a reason) and every screen in its coverage list has been checked at the required widths and themes.

## Area 1: Admin (review pass, 2026-11-28)

**How it was checked.** Local build of `main` at `6fc41ff` plus the audit tools, Postgres seeded by `scripts/audit/seed-audit.mjs` (14 students in
every state: paid, late, waiting for first payment, paused, scholarship 50% and 100%, trial, complimentary, canceled; bills, classes this week,
bank emails, contacts, chats). `scripts/audit/crawl-shots.mjs` followed every link under `/admin` signed in as the owner: **53 pages and views**,
each shot at 1280, 768 and 390 in the dark theme and 1280 and 390 in the light theme (265 screenshots, full length), with axe (WCAG 2.2 AA),
overflow and counts of orange elements, buttons and small targets per page (`docs/ui-audit/admin/manifest.json`). A handful of shots are kept
in `docs/ui-audit/evidence/`; the full set is regenerated by the script and is not committed (46 MB).

**Not checked yet (rule 2):** 320px spot checks, loading and error states (a fault would have to be injected), keyboard pass, dialogs opened from
the student page (Set up plan, Plan settings, Book a class, Weekly time, Group, Mark paid, Fix payment), the owner with an empty studio.

**Seed artifacts, not app bugs:** "2 of 1 bills paid" on Liam (the seed gave a 1 Month plan two paid bills), classes shown under the wrong
window name ("Sat, 4:00 PM ... Monday evening"), every scale showing "No lessons yet" (the seed adds no lessons).

### Findings, most important first

| # | Screen | Width / theme | Skills | Finding | Severity | Decision |
|---|---|---|---|---|---|---|
| A1 | Whole admin | all | colour-palette, anti-slop, DESIGN.md Colour roles | **Orange is used for status and counts, not just the one next action.** Measured orange elements per page: Settings 68, Data 49, Overview 38, Plans 31, Schedule 19. It carries count badges, plan-length eyebrows ("6 Months plan"), weekly-time chips, "waiting for review", "Not linked", "First class", "Still to mark", every progress bar, the Times day tiles and every "No lessons yet" link. DESIGN.md says orange is the accent only, never a state; 60-30-10 fails on Overview, Plans and Data. | Must | fix |
| A2 | Overview, sidebar, top bar | all | dashboard-review, ui-review (Purpose), Hick | **The same waiting work is counted in six places with six different numbers**: Needs you 9, Follow up 8, sidebar 1 / 2 / 2 (phone bar 5), Do next 1 / 2 / 2, the clipboard 8, the alerts triangle 3. The owner cannot tell what the real number is. | Must | fix |
| A3 | Payments, Plans, Inbox, Schedule, Lessons, System | 390 and 1280 | page-patterns, ui-ux-tabs, CLAUDE.md "never a third row of tabs" | **Three or four rows of navigation before any content.** Payments: page tabs, 4 view pills, then 8 status pills. On a phone the section bar, page tabs and two pill rows take about 350px, and both pill rows are cut mid-word ("C", "Re", "Ca", "Attend") with no sign they scroll. | Must | fix |
| A4 | Billing > Plans | all | Hierarchy 6 and 8, ui-ux-table (rowActions) | **Ten plans are ten 200px cards** (2,600px on a computer, 3,250px on a phone), and every card's first button is a red "Cancel plan": ten destructive links on one screen, each placed where the eye starts. | Must | fix |
| A5 | Admin chrome | all | dashboard-layout (navigation), anti-slop | **The admin carries the student app.** The sidebar lists Main menu and Community (Home, Roadmap, Practice, Lessons, Friends, Leaderboard) above Admin; the top bar shows the owner a streak "0" and credits "0"; the bar holds 10 round controls. | Should | fix |
| A6 | Setup > Settings | all | forms, ui-ux-form, Hierarchy 9 | **73 controls on one page about 7,000px long.** The area links look like plain text, so they read as a sentence, not a jump list. | Should | fix |
| A7 | System > Data > Scales | all | data-display, dashboard-review (Numbers), empty-states | **15 large cards, 8 of them empty**, each repeating "None / No quiz yet / No quiz yet / None yet". One row per scale with its funnel, and "8 not opened yet" folded, says the same in a fifth of the space. | Should | fix |
| A8 | Student page | all | ui-ux-tabs, ADMIN-PATTERN.md | **Tabs and collapsible sections for the same six parts**, two ways to reach one thing. The facts card is off-grid ("Not linked" and "Remind" sit lower than their neighbours). On a phone the five quick actions are five large outlined pills. | Should | fix |
| A9 | Schedule > Attendance, Today | all | ui-ux-table, Hierarchy 6 and 8 | **One card per class even with one student** (a box inside a box), four text actions on every row including a red Cancel, and "Still to mark" listed on both Today and Attendance. | Should | fix |
| A10 | Schedule > Times | all | page-patterns (calendar), A1 | Seven orange-tinted day tiles that only show a count; nothing about the times is visible until a tap. | Should | fix |
| A11 | Inbox | 1280 | page-patterns (split pane) | List only on a computer: one conversation, two pill rows, half the screen empty. CLAUDE.md describes a two-pane inbox. | Should | fix |
| A12 | Overview | all | dashboard-review | The hero names the same three students as "Today's classes" right under it; "$0 This week, $0 This month, -100% vs last month" leads the money column while the useful figures sit below it. | Should | fix (owner chose these figures; reorder only) |
| A13 | Billing > Payments > Emails | all | ux-copy | Bank names shown in ALL CAPS ("JORDAN SMITH"); receipts already title-case them. | Nice | fix |
| A14 | Sidebar, light theme | 1280 light | colour-palette | The count on the selected item becomes a black blob with no readable number. | Should | fix |
| A15 | People | 1280 | axe | One serious axe finding: a `ul` with a child that is not an `li` (`.glass-surface`). The rest of the admin is axe-clean. | Should | fix |
| A16 | Activity, Data, Lessons > Roadmaps | 1280 | ux-ui-audit (targets) | 10 to 15 controls under 24px per page (sort and arrow buttons). | Should | fix |
| A17 | DESIGN.md | n/a | design-systems | The Colour roles section still describes the Linen and Espresso palette that CLAUDE.md says was replaced on 2026-11-12 (black, cream, Burnt Orange). The design system document no longer matches the app. | Should | fix (doc) |
| A18 | Every list page | all | Hierarchy 6 | The Notify switch is a full-width row above every list (6 pages). | Nice | owner decision (the switch stays); only its placement could move into the toolbar, ask first |
| A19 | Settings, everywhere | all | A1 | Every "on" switch is an orange track. | n/a | owner decision ("Switches", 2026-10-31): not changed |

### What already works

No horizontal overflow on any of the 53 pages at any width; axe is clean everywhere except A15; the payment review card has one clear focal
point (the amount) and one orange Approve; the People list is real rows with a hairline frame.

### Fix pass (2026-11-28, the owner: "fix them all in that order", one PR)

| # | What changed | Files |
|---|---|---|
| A1 | Counts are a cream `CountBadge`; plan eyebrows, time chips, progress bars, day tiles, week dots, Data bars, "First class", "Starts", "No lessons yet" are cream or slate; admin warnings moved from `amber-*` (the accent's own peach) to `yellow-*`; the Overview tiles are drawn with `tone="quiet"`. | `ui/CountBadge.tsx`, `ui/ActionTiles.tsx`, `ui/CardKit.tsx`, `ui/StatusDot.tsx`, admin views |
| A2 | One number: Needs you on the Overview. The sidebar and the phone section bar show a cream dot, the Do next tiles say their count in words. | `AppSidebar.tsx`, `AdminNav.tsx`, `admin/page.tsx` |
| A3 | Status filters are one compact "Show: ..." menu (`AdminFilterTabs desktop="compact"`) on Payments, Plans, Inbox and People; pill rows show names only on a phone and fade at the edge when they scroll. | `AdminFilterTabs.tsx` + 4 pages |
| A4 | Plans are rows (name, plan, weekly time, bills paid; next bill and amount on the right) that open for details; Cancel plan is the last, red item of More. | `PaymentPlanList.tsx` |
| A5 | The admin's sidebar lists Admin first, then "Student view", then More, with a cream selection instead of solid orange; the top bar no longer shows an admin the streak 0 and credits 0. | `AppSidebar.tsx`, `SlidingPill.tsx`, `TopBar.tsx` |
| A6 | Settings shows one area at a time beside a list of the areas on a computer (phones unchanged: tiles, then one area). | `SettingsPanel.tsx` |
| A7 | Only scales someone has open get a card; the rest are one folded line. | `admin/data/_view.tsx` |
| A8 | All six sections of the student page start open, so the index is the one way around it; facts align at the top (`Fact` is top-aligned in a taller row, app-wide); the quick actions wrap as buttons on a phone. | `CustomerProfile.tsx`, `CardKit.tsx` |
| A9 | Attendance is one list per group with the time in each row; Move and Cancel are in More (`ClassMoveCancelButtons folded`), also on Today and the support account panel; fully canceled classes are not counted. | `AdminAttendanceRoster.tsx`, `ClassRowActions.tsx`, `today/_view.tsx`, `SupportAccountPanel.tsx` |
| A10 | Times is seven rows with each day's times written out. | `AdminScheduleManager.tsx` |
| A11 | Rechecked: a conversation already opens as chat beside the person's account, so no third pane was added; its Move and Cancel were folded (A9). | |
| A12 | The hero says "3 students in this class · 3 today"; the names are listed once, in Today's classes. Money order unchanged (owner's figures). | `admin/page.tsx` |
| A13 | Bank names are shown title-cased (`displayName`); the exact spelling stays where it is matched. | `UnmatchedEmailList.tsx` |
| A14 | Gone with A2 (the admin's sidebar has dots, not a count on the orange pill). | |
| A15 | `ViewMore inList` makes "View more" an `li`; axe is now clean on all 45 pages. | `ViewMore.tsx`, `UserList.tsx`, `DiscordMembersList.tsx` |
| A16 | Text links in Activity, Data and Roadmaps rows are at least 24px tall. | |
| A17 | DESIGN.md "Colour roles" rewritten to the current palette, with the count and warning rules. | `DESIGN.md` |
| A18, A19 | Not changed: owner decisions (the Notify switch, orange "on" switches). Also left: the clipboard's orange count ("Always orange", an owner instruction in `AdminAttendanceQuickPanel.tsx`) and the bell's, which is shared with students. | |

**Measured after (same seed, same crawler, 1280 dark unless said):** orange elements Overview 38 to 0, Plans 31 to 6, Settings 68 to 14,
Data 49 to 4, Schedule 19 to 3, Roadmaps 19 to 3; all 1280 pages together 553 to 199. Page length Plans 2,616 to 1,151px (phone 3,245 to
1,436), Settings 7,000+ to 1,274px, Data 2,943 to 2,100px (phone 5,395 to 3,388), Attendance 1,892 to 1,452px. No horizontal overflow
anywhere; axe (WCAG 2.2 AA) clean on every page. The crawler reached 45 pages this time (53 before): the Overview tiles no longer carry
filter links of their own. Before and after pictures are in `docs/ui-audit/evidence/`.

**Checks:** `tsc --noEmit`, `next lint` (no new warnings), `npm test` (882 passed), `npm run build`, `npm run test:db` (657 passed, 1 failed:
`billing28Migration.test.ts` fails the same way on unchanged `main`, a date-dependent expectation, not this change). An independent review
of the diff found no correctness or security bugs; its three small points (chevron while a confirmation is open, `aria-controls`, a fully
canceled class) were fixed.

**Still to do for this area (rule 2):** 320px spot checks, keyboard-only pass, loading and error states, the student page's dialogs.

## Skills (area 1, review pass)

| Skill | Status | Notes |
|---|---|---|
| uxkin:no-ui-slop | run | Ground rules; DESIGN.md and CLAUDE.md read first |
| dashboard-design:dashboard-review | run | A2, A7, A12 |
| ui-design-review:ui-review | run | Purpose, hierarchy, states across all 53 pages |
| ui-ux-behaves:review | run | Heuristics H4 consistency (A2, A8), H8 minimalism (A1, A4, A6, A7) |
| ui-ux-behaves:ui-ux-table | run | A4, A9 |
| vectorlab-ux-skills:ux-audit, colour-palette, anti-slop | run | A1, A5, A14; 60-30-10 judged from screenshots |
| intuitive-software-design:intuitive-software-design | run | REVIEW mode; A2 is an Orient break, A3 a Navigation friction |
| ux-ui-audit (measured probes) | partly | Overflow, axe, target counts and orange counts measured by our own script; the skill's own probes (Hick, Fitts, focus-ring contrast) still to run |
| design:design-critique, design-skills:design-critique, design:accessibility-review, design-skills:accessibility-audit | pending | Keyboard and screen reader pass on the fixed pages |
| vectorlab: typography, spacing, viewports, page-patterns, surfaces, icon-buttons, forms, labels, defaults, verbs, errors, empty-states, loaders, keyboard, motion, transitions, reduced-motion | pending | Applied while fixing each page (fix phase) |
| ui-ux-behaves: ui-ux-active, ui-ux-form, ui-ux-tabs, ui-ux-dialog, ui-ux-passive, ui-ux-date, ui-ux-chart, copy-check, walkthrough | pending | Fix phase; walkthrough for "owner morning" and "unmatched bank email" |
| dashboard-design: data-display, chart, build, dashboard-layout | pending | A7, A10, A12 fixes |
| intuitive-software-design: purpose-first-redesign, decision-support-design, multi-role-workflow, user-task-walkthrough, product-mental-model | pending | purpose-first only if a page needs rethinking (propose first) |
| ui-design-review: polish, compare | pending | Fix phase |
| design-skills: design-elevation, interaction-design, design-systems, ux-writing; design:ux-copy, design:design-system | pending | Fix phase; design-systems for A17 |
| ui-ux-behaves:audit | pending | Ratchet at the end of the admin fixes |
| website-design, copywriting-kit | N/A for admin | Marketing pages only |
| design:design-handoff, design:user-research, design:research-synthesis, design-skills:ux-research, journey-mapping, ux-strategy, design-ops, intuitive-software-design:behavioral-evaluation | N/A | No separate engineering team, no user research data, or tests the plugin itself |

## Area 2: Student pages (review pass, 2026-11-28)

**How it was checked.** Same local build and seed, with student data added to `scripts/audit/seed-audit.mjs` (20 lessons over 4 scales,
friends and a waiting request, notifications, an announcement, a parent linked to a child). `scripts/audit/crawl-shots.mjs` (now with
`CRAWL_EXCLUDE` / `CRAWL_EXTRA`) followed every signed-in student link as **Maya** (6 Month plan, bill opening in 7 days): 22 pages; and 8
pages each as **Hana** (free trial), **Grace** (trial over, no plan), **Pat** (parent, no plan of their own) and **Olivia** (child linked to
Pat). Each at 1280, 768, 390 dark and 1280, 390 light, with axe. The browser ran in UTC, which is what exposed S1.

**Measured:** no horizontal overflow on any of the 54 page captures; axe (WCAG 2.2 AA) clean on all of them. The student side is in much
better shape than the admin was; the problems are repetition and consistency, not breakage.

**Not checked yet:** `/messages` (chat between students was removed), `/support` (404, not linked from anywhere: fine), onboarding, the
first-plan form filled in (Grace's screen was captured empty), dialogs (book, move, cancel, pause), 320px, keyboard pass.

| # | Screen | Width / theme | Skills | Finding | Severity | Decision |
|---|---|---|---|---|---|---|
| S1 | Home, Lessons, sidebar card, Parent mode | all | ui-ux-date, walkthrough (H4 consistency) | **One class, three different times.** Maya's Saturday class reads "4:00 PM ET" on Home, "9:00 PM UTC" in the Lessons band, "Sat, Nov 28, 9:00 PM" (no zone) in the sidebar card and the class list, and the weekly time "Every Monday at 5:00 PM ET". Olivia sees "Mon 11:00 PM" for the class her parent sees as "Mon 6:00 PM ET". Anyone whose device is not on Eastern time (travel, a relative abroad paying, a phone set to UTC) cannot tell when class is. | Must | fix: one rule, every class time in the studio's time (ET) with the zone written, or the viewer's own time with the zone written, never mixed (owner to pick) |
| S2 | Billing > Plans | all | ui-ux-dialog, ui-ux-active | **The pay sheet opens by itself** over the page whenever a bill is open, even 7 days before it is due (`ZelleUnlockGate startOpen` defaults to true). Pause, Change length and Cancel sit hidden behind it on every visit. | Must | fix: open by itself only for a first payment or a bill that is due or late |
| S3 | Every signed-in page | 390 | viewports, Hierarchy 10 | **Two banners before every page on a phone**: the announcement and the bill bar take about 240px (more than a third of the first screen) above the page's own title, on every page including the lesson player. | Should | fix: the bill bar becomes one line on phones ("$175.99 due Dec 5 · Pay"); it stays unclosable (owner decision) |
| S4 | Home | all | dashboard-review, Hierarchy 1 | **"Next class" three times on Home**: the This week card, the Credits tile ("Next class in 5 hours") and the sidebar card ("in 5h 29m"), plus the bill bar's Pay now competing with the hero's Go to practice. | Should | fix: keep the This week card; the Credits tile says credits only; the sidebar card skips "next class" on Home |
| S5 | Plans, Payment history, bill bar | all | Hierarchy 6 | **Two Pay buttons on one screen**: the bill bar's Pay now plus the page's full-width orange Pay $175.99 (Plans and Payment history). | Should | fix: the bill bar hides on the two pages whose band is the bill |
| S6 | Streak, Leaderboard, Friends, Profile, Lessons, Payment history | all | anti-slop, colour-palette, Hierarchy 9 | **Every page ends in the same orange-icon tiles** ("Where to next", "Go to", "What do you want to do?") linking to places the sidebar and dock already reach (Leaderboard, Streak, Friends, Settings). With the orange band above them, most pages carry 5 to 11 orange elements before any content. | Should | ask: "Band, sheet and tiles" is an owner decision (2026-11-11). Proposal: keep tiles only where they are actions on that page (Lessons: Book, Weekly time), drop cross-links, quiet icons |
| S7 | Practice | 1280 | colour-palette | Finger numbers on the exercise are orange (26 orange elements on the page); they are information, not actions. | Nice | fix: cream |
| S8 | Settings (light) | 390 light | colour-palette | Each settings row has an orange-tinted icon box (six in a column). | Nice | fix: quiet icons |
| S9 | Lessons (child) | 1280 | walkthrough, Hierarchy 6 | A linked child sees four identical long "Ask my parent to move or skip this" buttons, then the same classes again in the switched-off band below. | Should | fix: one "Ask my parent" per list, the band hidden while the schedule is the parent's |
| S10 | Roadmap | 390 | Hierarchy 6 | Two "Continue" for the same scale (the band's button and the "You're here" card's link) and orange in band, progress, ring and card border. | Nice | fix: the card shows status, not a second Continue |
| S11 | Top bar (parent with no plan) | all | A5 | The streak 0 and credits 0 show for a parent who has no plan of their own, like they did for the admin. | Nice | fix: hide both when the account has no plan and no credits |
| S12 | Profile | 1280 | labels | The row of seven white weekday circles has no label; it is the practice week, but nothing says so. | Nice | fix: a caption ("Practiced this week") |
| S13 | Pay sheet | all | errors | The Zelle address falls back to `payments@yourplatform.com` in code when `ZELLE_HANDLE` is unset (`billing/plans/page.tsx` and 9 other places); production sets it, so this only showed locally, but a missing variable would tell students to pay a placeholder. | Should | fix: one helper that refuses to show a pay sheet without a real address |

### What already works

Lesson player (outline, player, keyboard diagram), Settings' grouped rows with values under titles, the Friends list, the payment history
rows, the trial and no-plan Home heroes (one clear next step each), the parent's Home, and the child's "Your schedule is controlled by your
parent" line.

### Skills run for area 2

ui-design-review:ui-review, ui-ux-behaves:review and :walkthrough (task: "pay my next bill" as Maya, and "move my class" as Olivia),
intuitive-software-design:decision-support-design (the plan and pay decisions), dashboard-design:dashboard-review (Home),
vectorlab-ux-skills:ux-audit / colour-palette / anti-slop / viewports, uxkin:no-ui-slop, ux-ui-audit (measured: axe, overflow, orange and
target counts). Pending for the fix pass, as in area 1.

### Fix pass (2026-11-28, the owner: Eastern time labelled ET everywhere; tiles only for actions; same PR)

| # | What changed |
|---|---|
| S1 | Every class time is Eastern with "ET": `formatDateTime` / `formatEndTime`, `viewerZone()` / `viewerLocale()`, the Lessons band, the sidebar card. Recorded in `DESIGN.md` "Times" and `CLAUDE.md`. |
| S2 | The plan pay sheet opens by itself only for a first or rejected payment (`PlanBillSheet`, `PaymentPlanEnrollmentFlow`). |
| S3 | The bill bar's reminder is quiet (no orange frame), one line on phones ("$175.99 due Dec 5 · Pay now"); a late bill keeps every word. |
| S4 | Home: the Credits tile says credits ("Ready to use"), and the sidebar card leaves out the next class on Home. |
| S5 | The reminder steps aside on `/billing/*` when its bill is paid there; a late bill still shows. |
| S6 | Cross-link tiles removed from Streak, Leaderboard, Profile, Practice, Mail, Payment history, Plans, Parent mode, Friends and Lessons; `ActionTiles` icons are cream. `DESIGN.md` "Band, sheet and tiles" 3 updated. |
| S7, S8 | Finger numbers and Settings row icons are cream. |
| S9 | A child's classes are one list with a short "Ask to move" per row. The switched-off screen under it stays (owner decision). |
| S10 | The current scale's card has no second Continue. |
| S11 | `LearnerTally` hides the streak and credits for a parent with a linked child and nothing of their own. |
| S12 | Profile: "Practice this week" over the seven days. |
| S13 | `zelleHandle()` is the only reader of `ZELLE_HANDLE`, the daily bills job included; no placeholder address remains anywhere. |

**Measured after (Maya, 1280 dark):** orange elements Practice 26 to 5, Lessons 5 to 1, Profile 4 to 0, Friends 4 to 0, Plans 4 to 0,
all student pages together 133 to 67. Phone lengths: Practice 2,173 to 1,871px, Profile 1,911 to 1,562px, Streak 1,616 to 1,303px, Payment
history 1,500 to 1,204px. No overflow, axe clean on every page. Before and after pictures in `docs/ui-audit/evidence/student_*`.

**Checks:** `tsc`, eslint on every changed file, `npm test` (882 passed), `npm run build`, `npm run test:db` (657 passed, the same one
date-dependent failure as on `main`). An independent review found one bug (the daily bills job still read the placeholder address),
fixed, and one small point (a parent's reminder on billing pages), fixed.

## Area 3: Public site and sign-in pages (review pass, 2026-11-28)

**How it was checked.** `main` at `0d304e0` (#435 merged), signed out. `crawl-shots.mjs` covered 16 pages (`/`, `/classes`, `/pricing`,
`/shop`, `/terms`, `/privacy`, `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`, `/verify-phone`,
`/account-locked`, `/wrong-account`, `/unsubscribe`, `/offline.html`) at 1280, 768, 390 dark and 1280, 390 light, with axe. The home page
is built from screen-height, scroll-driven sections, which the "grow the window" capture distorts, so it was re-shot one screen at a time
with the new `scripts/audit/scroll-frames.mjs` (15 phone screens, 13 desktop screens).

**Measured:** no horizontal overflow; axe finds 2 serious issues (P7). Home is 12,380px on a phone (15 screens) and 10,005px on a computer.

| # | Screen | Width | Skills | Finding | Severity | Decision |
|---|---|---|---|---|---|---|
| P1 | Log in, Create account | 390 | accessibility-review, labels, web-review (Accessibility) | **On a phone the form sits over a sharp, busy photo.** The desktop backdrop is blurred and darkened (`md:blur-[14px]`), the phone one is not, so guitars and an orange body show through the see-through fields; "Email", "Password", "Forgot?", "Email me a code instead" and the terms line are hard to read. axe cannot measure text over a photo, so it passed. | Must | fix: blur and darken the photo on phones too; the photo and the glass card (owner decision, 2026-11-15) stay |
| P2 | Home | 390, 1280 | web-review (Layout), motion, viewports | **15 screens on a phone, and a scroll-jacked "Four steps" section**: it pins and slides sideways, so text is cut at the left edge ("OW IT WORKS", "eep scrolling", "our teacher / week") and it asks the visitor to "Keep scrolling". | Should | fix: the four steps become a plain vertical list on phones (and with reduced motion) |
| P3 | Home, "See it work" | all | anti-slop, web-review (Generic look) | The app demos are mostly grey placeholder bars (skeleton rows under one real row), which reads as a page still loading. | Should | fix: fill the demo rows with real-looking content, or show fewer rows |
| P4 | Home, every public page | all | colour-palette, web-review | The header is see-through while scrolling: section titles and text show through behind the nav ("The source", "The coverage" overlapping the menu). | Should | fix: a near-solid header background once the page scrolls |
| P5 | Pricing | all | decision-support-design, Hierarchy 9 | **The prices are shown twice**: the three plan cards, then a "Plan length" block that repeats the same plans and prices with a large empty panel. | Should | fix: keep the cards; fold the "One bill" and "Group plan" facts under them as two short lines |
| P6 | Home hero | all | anti-slop, colour-palette | "STUDIO" is drawn in a cyan glitch effect: a second accent colour and decoration on the one line every visitor reads first. | Should | ask: it may be a deliberate brand moment |
| P7 | Home, Pricing | 1280 | axe | A switch on Home (`.ss-toggle`) has no name for screen readers; the unselected "Group (2+ students)" tab on Pricing fails text contrast. | Must | fix |
| P8 | Account locked | all | errors, ux-copy, anti-slop | A red cartoon face with crossed-out eyes and "Your account has been flagged ... all access to your BNP account is taken away". It reads as punishment; the person needs to know why and the one way back. | Should | fix: a plain icon and wording that says what happened and how to get back in (facts kept: non-payment, contact support) |
| P9 | Shop | 390 | viewports | The price filter row is cut off at the screen edge ("O...") with no sign it scrolls. | Nice | fix: the same edge fade as the admin pills |
| P10 | Pricing | all | copy-diagnose (Positioning) | The headline leads with the tool ("Learn live with us on Discord.") rather than what the visitor gets; Discord is how, not what. | Nice | ask: copy change, owner's words |

### What already works

The hero says what it is and for whom ("Ethiopian music, taught live. Piano, guitar and bass lessons with a real teacher") with one main
action; the class form is short and labelled; the FAQ answers billing and cancellation before sign-up; Forgot password, the offline page and
the "link is not valid" page each give one clear way forward; the plan cards state the full price of each plan.

### Skills run for area 3

website-design:web-review (and the review-page command), copywriting-kit:copy-diagnose (Home and Pricing), ui-design-review:ui-review,
design:accessibility-review with axe, intuitive-software-design:decision-support-design (Pricing), vectorlab-ux-skills: anti-slop,
colour-palette, viewports, motion, errors, labels, uxkin:no-ui-slop. Pending for the fix pass: copy-edit, landing-page (only if Home is
restructured), ui-ux-behaves walkthrough of sign-up to first lesson.

### Fix pass (2026-11-28, the owner: title in plain cream, Pricing headline kept, new PR)

| # | What changed |
|---|---|
| P1 | The sign-in photo is blurred and darkened on phones too (`AuthBackdrop`); the photo and glass card stay. |
| P2 | "Four steps" is a plain vertical list on phones and with reduced motion; the pinned sideways track runs only from 768px with motion allowed (`ScrollTimeline`). |
| P3 | The demos' grey placeholder rows are real rows (`DemoLine` in the stageshow kit: practice days, reminder switches, a child's classes, taken times, locked scales), without the 70% fade that made them fail contrast. |
| P4 | The header is 94% solid once the page scrolls (was 72%). |
| P5 | Pricing's "Plan length" panel is gone; its two facts are two short lines under the cards. |
| P6 | "BNP STUDIO" is one title in cream; the cyan glitch is gone. |
| P7 | The demo switch has a name; the Pricing contrast issue left with the removed panel. axe is now clean on every public page. |
| P8 | Account locked: a plain lock and "A bill wasn't paid in time, so your account is locked for now. Message us and we'll help you sort it out and get back in." |
| P9 | The Shop filter rows fade at the edge on phones. |
| P10 | Not changed: the owner kept the Pricing headline. |

**Measured after:** Home on a phone 12,380 to 11,057px (14 screens); no overflow; axe clean on all public pages. Pictures in
`docs/ui-audit/evidence/public_*`.

## The checks left open in areas 1 to 3 (2026-11-29, the owner: "do the remaining checks for all three areas")

320px, a keyboard-only pass, loading and error states, and dialogs, for the admin, the student pages and the public site and sign-in
pages. Local build of `main` at `6c3240e` plus these fixes, same seeded database. New audit tools, all local only:

- `scripts/audit/crawl-shots.mjs` takes `CRAWL_PLAN` (the 320px run used `dark:320:640,light:320:640`) and now lists anything that runs
  past the right edge outside a box that scrolls sideways on purpose.
- `scripts/audit/keyboard-pass.mjs` presses Tab from the top of a page and flags a first stop that is not a skip link, a stop with no
  visible ring, one off screen, covered or with no size, and two stops in a row with the same name.
- `scripts/audit/dialog-pass.mjs` opens each dialog with the keyboard and checks its name, that focus moves in, Tab stays in, Escape
  closes it and focus comes back to the button that opened it (or to the menu's button when it was opened from a menu).
- `scripts/audit/loading-shots.mjs` holds every page request for 6 seconds and shoots what shows while it waits.
- `scripts/audit/error-shots.mjs` is run with the database STOPPED, so every page that reads it fails for real.

**Coverage.** 320px: 51 admin views, 29 student pages, 13 public and sign-in pages, both themes (186 shots). Keyboard: 7 public, 6 student
and 7 admin pages, up to 60 stops each. Dialogs: 23 cases (Message, Book a class, Set up plan, Weekly time, Parent links, Message and Set up
plan at 390, the search window for a student and the owner, Notifications, the pay sheet at 1280 and 390, Atom from the app and the public
site, the public phone menu). Loading: 14 student and 9 admin pages at 390, and taps on real links at 1280. Errors: 8 public, 6 student
and 5 admin pages with the database down; the login, sign-up and class forms with wrong or empty input.

### Findings and fixes, most important first

| # | Area | Finding | Fix |
|---|---|---|---|
| R1 | All | Escape did not close the search window (Ctrl-K): Escape turns off motion for keyboard actions, which took the closing animation away while it ran, so Radix waited for an end that never came and the window stayed on screen. | The keyboard rule makes the animation 1ms instead of removing it (`globals.css`, `.cmd-window`). |
| R2 | All | Closing ANY dialog (Message, Book a class, Set up plan, the search window...) left keyboard focus at the top of the page: Radix returns focus only to its own `Dialog.Trigger`, which no caller uses. | `useReturnFocus` (new, `src/hooks/`) remembers what had focus when a dialog opened and gives it back; used by `Dialog` and the search window. A dialog opened from a Plan or Manage menu item goes back to that menu's button. |
| R3 | Student, admin | With the database down, every signed-in page showed the last-resort "The app failed to start": an error in the signed-in LAYOUT is not caught by that group's own error screen. | `src/app/error.tsx` catches it and shows "This page didn't load" with Try again, inside the normal theme. |
| R4 | Admin | A keyboard user could not see which quiet admin button was focused: the rule that makes admin buttons quiet removes every shadow, and the focus ring is a shadow. | The same buttons draw the ring as an outline when focused from the keyboard. |
| R5 | Admin | The actions in a Plan or Manage menu could only be reached by Tab after the whole page: the menu is drawn at the end of the page. | Opening a menu moves focus to its first action, Tab walks the actions, leaving the menu closes it, Escape returns to the button (`ActionMenu`). |
| R6 | Public | The phone menu covered the screen but was not a dialog: Tab walked the hidden page behind it and focus never came back to the menu button. | It is a modal dialog now (`useDialogFocus` in `MarketingNav`). |
| R7 | Student, admin | No "Skip to main content" in the signed-in app, and the side menu came after the whole page in Tab order. | A skip link is the first stop; the side menu comes before the page in the code (it is fixed, so nothing moves on screen). |
| R8 | Public | The instrument gallery's folded panels had invisible "Start" links that still took focus. | Tabbing onto a panel opens it; each link says which instrument. |
| R9 | All | "Try again" on an error screen re-tried only what was already in the browser, so a page whose server render failed failed again. | It fetches the page from the server again first (`router.refresh`), then resets. |
| R10 | Public | An error on a public page fell through to "The app failed to start". | `src/app/(marketing)/error.tsx`. |
| R11 | Admin | Data > Scales at 320px: the figures and the scale cards ran off the screen (a title that never wraps widened its grid column). | Columns clamp to the screen (`grid-cols-1`), the figures wrap their labels. |
| R12 | Admin | Schedule > Times at 320px: "5:00 PM to 8:00 PM" broke over four lines next to the day. | Each clock time stays whole and on a phone "7 booked" moves under the times. |
| R13 | Student | Home's three tiles at 320px lost letters and figures ("Stre...", "2 classes" without its 2, "Goal 70 m..."). | Under 360px the tile icon steps aside, the figure never shrinks and the last line may wrap. |
| R14 | Public, sign-in | On a phone the floating Ask AI on the sign-in and locked pages stretched into a bar across the whole screen. | It stays a pill at the right. |
| R15 | Student | Payment history at 320px: "Waiting for your payment" kept one line and squeezed the date and plan into a column a word wide. | The status takes at most 45% of the row and wraps. |
| R16 | Admin | Inbox > Sent at 320px: the three filters cut "Everyone" to "Everyo". | Two filters a row under 380px. |
| R17 | Public, admin | Several links and buttons shared one name, so a screen reader could not tell them apart: nine "View on Amazon", three "Start plan", a list of "Lock". | Each says what it is for to a screen reader (the product, the plan, the scale). |
| R18 | Sign-in | After a wrong password, focus fell to the page (the button is switched off while it checks). | Focus goes back to the password box; the error is announced as before. |
| R19 | Student | Settings > Appearance was three Tab stops for one choice. | One stop; the arrow keys move between Light, Dark and System (the radio pattern). |
| R20 | Admin | Settings, the student notes box and the payment note had no focus ring. | They have the standard ring. |

### What was checked and is fine

- **Loading:** every signed-in route has a skeleton (`loading.tsx` per page or the group's), and a tap on a real link shows the page at once
  (it was preloaded) or its skeleton. Pages moved to from code without a link stay on the old page until the new one arrives; no person does
  that.
- **Errors:** the public pages keep working with the database down (Pricing says it could not load the latest prices). The sign-up and class
  forms use the browser's own required-field check, which focuses the first empty field and names it. Wrong password says so in an alert.
- **Dialogs:** every Radix dialog has a name, keeps Tab inside and closes on Escape; Radix leaves out `aria-modal` and hides the rest of the
  page from screen readers instead, which does the same job. Add credits, Reject, Pause, Change length and Cancel plan open in place (not as
  dialogs) and move focus to their first field or keep it on their button, with a visible ring.
- **Keyboard flags that are not problems:** the Appearance tiles and the admin filter selects draw their ring on the box around them; the
  Log in page goes Email, then "Forgot?", then Password (the link sits on the password's label row, as on most sign-in pages); the shelves
  and tab rows that scroll sideways at 320px do so on purpose.

### Skills run for this pass

ui-ux-behaves: ui-ux-dialog, ui-ux-passive, ui-ux-form, ui-ux-tabs; vectorlab-ux-skills: keyboard, viewports, loaders, errors,
empty-states, reduced-motion, transitions; design:accessibility-review and design-skills:accessibility-audit (WCAG 2.2: 2.1.1, 2.1.2,
2.4.1, 2.4.3, 2.4.4, 2.4.7, 2.4.11, 1.4.10 reflow at 320px, 4.1.2); ux-ui-audit:ux-ui-audit (focus rings and targets, measured);
design-skills:interaction-design (the command menu's close, the menu's focus).

**Still open after this pass:** the owner with an empty studio; Plan settings, Group, Mark paid and Fix payment were not opened by the
dialog script (they need a plan or payment in a state the seed does not give the test student), so they rest on the shared `Dialog` fix.

## Area 4: The glass app, whole app (review pass, 2026-11-29)

**How it was checked.** Production build of `main` at `af46978` (the glass app, #441), seeded local database, stand-in scale photos.
`scripts/audit/crawl-shots.mjs` crawled the student area as maya (21 routes), the admin as the owner (31 routes) and the public site
(106, 156 and 51 shots: dark 1280/768/390, light 1280/390, with axe). Three reviewers then opened dialogs, menus, the bell, Atom, the
pay sheet and 1024/320 widths themselves. The admin reviewer measured text contrast against the rendered photo pixels (axe cannot judge
text over an image and stayed clean). Nothing was fixed in this pass.

### Findings, most important first

| # | Screen | Width / theme | Finding | Severity | Decision |
|---|---|---|---|---|---|
| G1 | Every page with its own columns (Settings, admin Overview, admin Settings, Inbox thread, Streak, Lessons extra, Data, student page) | 1024 to 1280, both | **The notices column (24rem + gap, `.page-frame`) squeezes the page.** Settings' content is ~45px at 1024 (the name breaks one letter per line); the admin Overview hero reads one word per line and tile names overlap ("PaymAttendInbox"); the admin reply field disappears at 1024; Streak's cards overlap. The student notice ("Your weekly class moves to Friday") also shows on every admin page. | Must | ask owner (today's decision) |
| G2 | Every page, text straight on the photo | light, 1280 and 390 | **Light-mode text on the photo is unreadable.** Titles, greeting, section labels, legends, Back, Notify rows. Measured: Overview 37 of 140 text items under AA, Today 32/106, Settings 25/72, Plans 23/86; "How it's going" 1.04:1, "$0" 1.08:1, "Export CSV" 1.03:1. Dark mode fails 0 to 6 items per page. | Must | fix the readability, keep the photo |
| G3 | Pay sheet (Zelle) and People side summary | both | **Dialogs and sheets are see-through**: the page's "$175.99" and "Pay" bar read through the amount and code. | Must | fix (solid sheet) |
| G4 | Warning callouts (Payments "Bank emails may have stopped", Lessons) | both, worst light | Translucent tint over the photo; title 1.49:1 in light; the BNP logo inside the box on phones. | Must | fix (solid Callout) |
| G5 | Practice | both | Exercise tabs and instructions sit on the photo with no card; white keys draw dark grey in light so the note letters vanish; faint letters in dark. | Must | fix |
| G6 | Home bottom | 320 and 390 dark | Two floating round buttons over the dock cover "Scale of the day". | Must | fix |
| G7 | Studio photos | all | The photos carry their own lettering ("BassNote / LEARN · PLAY · CREATE", "BASSNOTE / PLAY · LEARN · GROW") behind titles; the two themes show different slogans. | Should | ask owner (crop or clean the photos) |
| G8 | Lessons > Extra sessions | 1280 dark, 1024, 390 light | 175px day column: "4:00 / PM", time stacked "6:00 / PM / to", Buy button over the time; three rows of pills; the day picker twice. | Must | fix |
| G9 | Hero cards with an action strip (Roadmap, Plans, History, Leaderboard, Mail, Profile, Lessons, Practice) | all | The glass strip is drawn half over the hero's bottom edge, like two cards colliding. | Should | fix |
| G10 | Counts | admin 1280 | Regression of A1/A2: Needs you 13, Follow up 9, clipboard 8, bell 3, alerts 3 (its own list adds to 8), phone avatar 9+; orange count chips in the alerts panel. | Should | fix |
| G11 | Desktop top bar selector | 1280 both | The selector's rim bend shows as bright arcs at its ends, touching the pill edge ("M;" at the avatar); text scrolling under the pill reads through in light. | Should | fix within the owner's design |
| G12 | Log in / Create account card | all | Second outline at every corner (round rim over squircle fill), the same mismatch fixed on the navbar. | Should | fix |
| G13 | Parent (no child yet) | 1280 | Broken-looking layout: Start a plan tile, a 140px empty card and the Link form misaligned; offers to pay before any child is linked. | Should | fix |
| G14 | Admin Plan menu, Overview money bars | 1280 | The glass lens draws 4 of 13 menu rows as pressed pills and the tallest money bar as a slider knob. | Should | fix (leave them out of the lens) |
| G15 | Admin Data, Security | 1280 | Three tab rows on Data (rule: never a third); Security's table cut at the edge and 42 rows unfolded (3,095px). | Should | fix |
| G16 | Admin Lessons, Inbox thread | 1280 | Red trash on every lesson row; red Delete beside Mark resolved. | Should | fix (into More) |
| G17 | Bell panel, Reset/Verify with a missing email, auth pages in light | 1280, all | Bell is a flat grey sheet and its scrim greys the hero; "Missing email. Start over." is a bare strip; sibling auth pages mix black, grey and beige backgrounds in light. | Should | fix |
| G18 | Dates and labels | student | Past classes listed as Upcoming; history date one day off from the receipt; an open bill shows its open date, not "Due Dec 5"; "Scales 22%" and "Scales 20%" mean different things; breadcrumb "Online lessons" vs title "Lessons". | Should | fix |
| G19 | Small things | various | Friends search button two styles; Profile black practice dots in light; three button styles on the next-class row; Atom chip "How much does the curriculum cost?"; Book a class dialog does not close on Escape at 1280; Set up plan says "1 mo/3 mo/6 mo" with four orange fills; 30-line screen-reader text on the practice strip; "Back  to homepage" double gap; duplicate "Primary" nav names; Pricing phone carousel opens on 6 Months. | Nice | fix or ask |

Seed or environment, not app bugs: stand-in scale photos, "2 of 1 bills paid", classes under the wrong window name, scales with no
lessons, $0 this week, Unsplash instrument photos blocked by the sandbox proxy.

### What already works
No sideways scroll on any page at 320 to 1280 in either theme; dark mode keeps card text readable on the espresso photo; the red bill
notice reads well and shrinks to one line on phones; the dialogs opened trap focus, close on Escape and return focus (except G19's one);
the dock shrinks on scroll as designed; the command menu, bell and Atom open and close cleanly.

### Skills run for area 4
Admin reviewer loaded and ran every skill in the rule's sections 1 to 4 and 6 (list in its report): no-ui-slop, ui-ux, design-systems (both),
product-mental-model, ui-review, behaves review, design-critique (both), intuitive-software-design, ux-audit, ux-ui-audit with three probes,
dashboard-review, data-display, chart, all 19 VectorLab rules, all 8 Behaves focused skills, decision-support-design, accessibility (both),
copy-check, ux-copy. Student reviewer loaded ux-audit, ui-review, ux-ui-audit, behaves review, copy-check, design-critique, ux-copy,
accessibility-review, dashboard-review, no-ui-slop, anti-slop, surfaces, decision-support-design, and applied the rest as criteria without
loading each. Public and shell reviewer loaded no-ui-slop, web-review and ux-audit, and applied the rest as criteria. N/A this pass: journeys
(walkthroughs, multi-role, connected experience: need real sent email), motion rendered (static shots), `ui-design-review:compare` (UXKIN
server failed to connect), research, handoff and ops skills (no data or team), fixing skills (review only).

### Fix pass (2026-11-29, the owner: "fix all one by one without asking me any questions and full approval")

Done under the new rule in `docs/UI-AUDIT-RULE.md` ("Fixing without asking"): every finding in order, open points decided here with the
reason. Checked rendered at 1280 (and 1024, 390, 320 where the finding was about width) in both themes; `tsc`, lint, 882 tests and the
build pass; axe (WCAG 2.2 AA) is clean on every changed screen in both themes.

| # | What was done | Decision and reason |
|---|---|---|
| G1 | The notices' own column only from 1440px; below that the two cards sit side by side in one short row at the top. Not shown on admin pages. | Keeps the owner's "own cards, never over the page" and "content keeps its place" where there is room; between 1024 and 1440 the column was what broke Settings, Streak, Lessons and the admin. The announcement is written to students and the studio has no bill, so the admin does not show them. |
| G2 | Light mode: grey text outside any card is drawn in the darkest ink with a soft, wide white halo on its letters. Re-checked at 2x: "This week", "Studio", Notify rows and titles read over the amp and the monitor. | No veil (the owner removed it); the fix is on the letters only. |
| G3 | Dialogs, sheets, the pay sheet and the side summary are nearly solid (`.surface-solid`, sheet tint 0.95/0.96). | Glass stays on cards; anything floating over the page has to be read on its own. |
| G4 | `Callout` keeps its tint over the card's own fill. | Same reason. |
| G5 | Practice: picker and instructions on one card; white keys white in both themes. | |
| G6 | Phones: 192px under the last content, so it clears the dock and the two scroll buttons. | |
| G7 | New `studio-dark-v2.webp` / `studio-light-v2.webp`: the wall's wordmark and slogan filled with the wall around them; the logo, room and grade unchanged. | The photo is the owner's; only the lettering that read as page text went. New names so no browser keeps the old one. |
| G8 | Fixed by G1 (the booking column has its width back); the day list no longer stacks "4:00 / PM". | Not rebuilt further: with room, the screen reads as designed. |
| G9 | `HeroBand`'s button strip joins the band's foot as one card instead of overlapping it. | DESIGN.md's "sheet over the band" read as two cards colliding once both were glass. |
| G10 | The alerts badge is the sum of its own list (today's classes, which are news, add nothing); counts in the panel are cream. | One number per list. The other counts (Needs you, Follow up, attendance, bell) count different things and stay. |
| G11 | Selector bend softened (-5, border 0.12); the computer's top bar pill is denser (light 72%, dark 62%). | The navbar look is the owner's; only the arcs and the read-through went. |
| G12 | `corner-shape: round` on the sign-in card and everything in it. | Same fix as the navbar. |
| G13 | Parent page before a child: only the link form, one card, one column; "Start a plan" once a child is linked. | |
| G14 | The glass lens skips menu rows (`[role=menu]`) and cards marked `data-no-lens` (the money figures). | Bars stay unlabelled: the figure above each states the value; the knob came from the lens. |
| G15 | Data views as a "Show:" menu; Security reports show 8, the rest folded, long cells truncated with the full text on hover. | |
| G16 | Lesson bins and the thread's Delete are quiet grey until pointed at or focused, then red. | DESIGN.md "destructive quiet"; both still sit behind their confirm. |
| G17 | Bell panel on the card surface with a dark scrim; the missing-email pages have a heading, a sentence and a button; Shop, Privacy, Account locked, Wrong account and Unsubscribe join the always-dark signed-out pages. | The offline page keeps following the app's theme on purpose (signed-in people see it). |
| G18 | Upcoming lists only classes not yet over; history shows the paid day (same as the receipt) and an open bill's due date; Roadmap shows Home's progress figure; breadcrumb, tab title and shortcut say "Lessons". | |
| G19 | Next-class row: More (Move, support, Skip) then one primary Add to calendar; a single action tile spans the row; practiced days orange (as on Streak); "You're here" cream on pictures; the current path card keeps its frost under the tint; badges show what is earned plus the next one per category ("Show all"); no Copy without a Zelle address; each page lights its own dock tab; Shop photos blend into the well; demo lock screen in espresso and burnt orange; Four steps fades at its edges; landmarks "Main menu" and "Tabs"; "Back to homepage" single space; Set up plan says 1 Month / 3 Months / 6 Months with cream-ringed chips; the practice strip is one sentence to a screen reader; Atom's chip asks "How much are classes?"; the admin sidebar folds the six student pages into one "Student view" row with a flyout; the avatar says "new" only on phones; long admin pill rows wrap on a computer; three axe name mismatches fixed. | Not changed, with reasons: Pricing's phone carousel opens on 6 Months (deliberate, `FEATURED_INDEX`); the 6 Months colour and its stars (`COLORED_TERMS`, owner decision); the drum frame in the home video and the "Classes" nav label (the owner's content); the Friends Search button is grey only while the field is empty (disabled); "Edit profile" stays in the practice strip; the "Book a class" Escape problem no longer reproduces (re-tested: Escape closes it). |

## Area 5: Neumorphism and the new palette, full app audit (review pass, 2026-11-30)

**How it was checked.** Production build of the branch after the neumorphism switch (#444), seeded local database.
`scripts/audit/crawl-shots.mjs` crawled the student area as maya (24 pages, 120 shots), the admin as the owner (41 pages) and the public site
(dark 1280/768/390, light 1280/390, with axe). Reviewers then opened menus, the bell, Atom and the command menu, checked focus with the
keyboard, and measured every colour pair from the rendered pixels with `charles-color-analysis` (`color.py contrast`). New this time: the
charles skills (installed 2026-11-30) and a security and legal pass with `charles-app-audit`.

### Security and legal (charles-app-audit, read only, code and git history)

| # | Area | Finding | Severity | Decision |
|---|---|---|---|---|
| S1 | Children | No age question at sign-up; a child's account collects name, email and phone and can use Atom (Gemini) before any parent links. If a student is under 13, COPPA asks for a parent's consent first; the privacy policy has no children's section. | High (if under 13) | needs the owner (sign-up and access rule) |
| S2 | Payment inbox | (a) A sender-written `X-Mailgun-Dkim-Check-Result: Pass` header could outvote Mailgun's own Fail form field. (b) Alignment only checks that SOME `DKIM-Signature` has `d=` the bank, not that the signature which passed is that one. | Medium | (a) fixed; (b) fixed 2026-11-30: a pass is trusted only when every signature belongs to the sender's domain, otherwise the payment is held for the owner |
| S3 | Invitations | A student's free-text name (120 characters) went into the subject and body of an email sent under the studio's name; phishing text could ride on it. | Medium | fixed |
| S4 | Privacy | Anonymous Atom calls keep the visitor's IP in `AssistantRateLimit` with no purge; feedback, escalation and support rows keep it as long as they live. The policy says it is kept only briefly. | Medium | needs the owner (data retention) |
| S5 | Privacy | Delete Account leaves the person's support threads and class-form entries (name, email, phone, transcript). The policy says the account is removed straight away. | Medium | needs the owner (data) |
| S6 | Email law | Announcements and personal emails had no postal address (only the designed template did); `MAILING_ADDRESS` missing from `.env.example`. | Medium | fixed (set `MAILING_ADDRESS` in Netlify) |
| S7 | Dependencies | Next.js 15.5.28 has three moderate advisories. | Low | fixed (15.5.29) |

Checked and fine: no secrets in git history, env files or the client bundle; every admin action gated; webhooks signed; Atom limited;
lesson files gated and watermarked; no open redirects; security headers; sign-in limits. To check by hand: Gemini key on paid billing,
spending alerts at Google AI, Netlify, Resend and Upstash.

### Student pages and shell, findings, most important first

| # | Screen | Width / theme | Finding | Severity | Decision |
|---|---|---|---|---|---|
| S5-1 | Shell, every control | 1280, both | No visible keyboard focus: the focused sidebar link has no outline and its pill is 1.0:1 against the card (WCAG 2.4.7, 2.4.11). | Must | fix |
| S5-2 | Every text field | all, both | Field edges invisible: the pressed well is 1.05:1 (dark) and 1.35:1 (light); 1.4.11 asks 3:1. | Must | fix (hairline on fields, pressed look kept) |
| S5-3 | Practice keys | both | White keys still hard-coded cream and espresso (`PracticeClient.tsx`), 1.1:1 on the white card; no black keys drawn. | Must | fix |
| S5-4 | Home hero | all, both | The warm artwork's top (#E17B49) under white "Today" and the title: 2.94:1. | Must | fix (stronger veil at the top; artwork kept) |
| S5-5 | Streak | 768 dark | Page cut off on the right: hero, heatmap and "Practice now" run off screen. | Must | fix |
| S5-6 | Every dark screen | dark | Raised cards blend into the page: #0C0C0C on #000 at 1.07:1, the light edge barely shows. | Should | fix (stronger light edge; palette kept) |
| S5-7 | Lessons > Extra sessions | all | 61 to 63 orange elements: every bookable day ringed in orange with orange dots. | Should | fix (orange only for the selected day) |
| S5-8 | Top bar, avatar, profile menu | all | Count badges filled orange; DESIGN.md: counts are grey. | Should | fix |
| S5-9 | Settings | 1280 | Two orange fills for one place (sidebar and sub-nav); "Reconnect" has no button shape beside "Edit email". | Should | fix |
| S5-10 | Home path, done scale | both | Done scale text dimmed by opacity to 2.72:1 (light), 3.87:1 (dark). | Should | fix |
| S5-11 | Home "This week" | 1280, 390 | "5:00 / PM ET" breaks; "Join opens 30 minutes bef…" cut on phones. | Should | fix |
| S5-12 | Profile badges | 1280 | Four empty locked tiles, ~600px; a bare "1" under a lock. | Should | fix |
| S5-13 | Practice selectors | 390 light | "Selected" drawn two ways on one screen. | Nice | fix |
| S5-14 | Profile, Streak | 1280 | Practiced days in orange (orange as a status). | Nice | fix (G19's choice, not the owner's) |
| S5-15 | Roadmap filter | all | "Active 9+" for 12 scales. | Nice | fix |
| S5-16 | Scale page behind the practice gate | 390 | Only the gate card: no scale name, no Back. | Nice | fix |
| S5-17 | Code | n/a | Old espresso #241C18 left in tokens, tier styles, Roadmap keys, global error, email and OG image; comments still describe espresso labels. | Nice | fix the app; emails and OG image follow |

Working: no sideways scroll at 320 or 390; no glass, blur or photo left; label on orange 4.81:1 (Lc 77); orange 8 to 13% per screen; the
red bill notice; the pressed dock and bar selector; axe clean on every student screen.

Skills (student reviewer): loaded vectorlab-ux-skills:ux-audit (gates 9 and 10 fail as above) and uxkin:no-ui-slop; read and used
charles-design-laws, charles-design-tips, charles-unslop, charles-polish, charles-unreasonable-craft (judged only), charles-ux-animation
(static), charles-color-analysis (measured). Applied as criteria, not loaded: ui-ux, ui-review, behaves review, design-critique,
intuitive-software-design, ux-ui-audit (own Playwright measures), dashboard-review (Home), accessibility-review, copy-check, ux-copy. N/A:
onboarding (seed account already set up), live motion timing.

### Admin, findings, most important first

| # | Screen | Width / theme | Finding | Severity | Decision |
|---|---|---|---|---|---|
| A5-1 | Set up plan, "First class" chips | all, both | Picked chip's date `text-slate-950/80` (left from cream fills): 1.38:1 dark, invisible light. | Must | fix |
| A5-2 | 11 primary buttons with `text-black` (Activity/Sent Search, Scholarships, Pricing, BulkBar, InlineConfirm, BulkConfirmButton) | all | `--color-black` is still espresso #140E0B; label on orange 3.95:1 (axe on 5 pages). | Must | fix |
| A5-3 | Today | all, both | Past classes dimmed with `opacity-70`: meta 4.19:1 / 3.78:1, "Bill overdue" under AA; these are the rows still to mark. | Must | fix |
| A5-4 | Overview "Do next" tiles | 1024 dark | Tiles do not shrink: names run together, one word per line. | Must | fix |
| A5-5 | Student page Plan menu | all | 4 of 13 rows drawn as raised pills (`buttonVariants("secondary")`), the rest flat. | Should | fix |
| A5-6 | Disabled main buttons | all | Disabled is a solid light grey fill, the most solid thing in a dialog. | Should | fix (flat when disabled) |
| A5-7 | Student page action row, side summary, Today, Export CSV | all | Ghost buttons are bare text until hovered; on touch they never look tappable. | Should | fix (toolbar actions raised at rest) |
| A5-8 | "Show [select]" filter | all | A raised label pill with a pressed rectangle sticking out of it. | Should | fix |
| A5-9 | 1 Month plans | all | "Installment 3 of 1", "2 of 1 paid", "2 of 1 bills paid". | Should | fix (wording only) |
| A5-10 | Class times across the admin | all | No "ET" on admin class times; DESIGN "Times" says ET everywhere. | Should | fix |
| A5-11 | Sub-page pills on phones | 390 | The row scrolls to the current pill and cuts the first ("lay") with no hint. | Should | fix |
| A5-12 | Student page index and top buttons | 1280 | Float over the payment cards' right edge and figures. | Should | fix |
| A5-13 | Inbox | all | Three stacked control rows (Chats / Messages, Chat / Email, Show); "Chats > Chat". | Should | fix (Chat and Email into one Show menu) |
| A5-14 | Overview money bars | all | Empty current period as a hairline, the past peak a fat rounded blob with no value; "-100% vs last month" on $0. | Nice | fix |
| A5-15 | Alerts panel | 1280 | The owner's own "Link your Discord" card above "Needs you now". | Nice | fix |
| A5-16 | Plan settings dialog | all | Four commit buttons that look alike; Save price under a full-width field. | Nice | fix |
| A5-17 | Prices | all | "Family $199.99 per person" under "Group plan extra discount"; CLAUDE.md says Group. | Nice | fix |
| A5-18 | Settings | 1280 | "Message shown while paused" field cuts its text. | Nice | fix |
| A5-19 | Lessons > Lessons, Inbox > Chats > Chat | all | Section tab and pill share a name. | Nice | fix |
| A5-20 | Warning yellow in light | light | #854D0E reads close to the accent. | Nice | owner decision (DESIGN colour table), not changed |

Not changed (owner decisions the skills flagged): orange switches, orange current tab at two levels, nine pages, the Overview hero
artwork, red "No-show" on each row. Working: no sideways scroll at 390 to 1280; tabular money with words beside colour; row hairlines;
one orange fill per screen; Danger last in the Plan menu; axe clean apart from A5-2 and A5-3.

Skills (admin reviewer): charles-color-analysis run (measured); dashboard-review, data-display, ui-review, ux-audit, ux-ui-audit (own
measures), decision-support-design, behaves review, accessibility-review, charles-design-laws, -design-tips, -unslop, -polish applied
as criteria. N/A: motion (static), 320 (covered by the student pass's shell check).

### Public site, sign-in and journeys, findings, most important first

| # | Screen / step | Width / theme | Finding | Severity | Decision |
|---|---|---|---|---|---|
| P5-1 | Parent mode, the Move picker, Lessons day list | all | Class times without "ET" (`formatEtShort` imported as `formatDateTime`, hero and day lists). | Must | fix |
| P5-2 | Public site | all | Still the old warm palette: cream and beige text ramp, espresso panels, an old orange in a demo. | Should | fix (public pages stay dark by the owner's decision; only the colours follow the new palette) |
| P5-3 | Offline page | all | "Try again" label black on orange (4.35:1); old tokens. | Should | fix (and bump the cache name) |
| P5-4 | Pay sheet | all | Says "Ask us with Ask AI" where Ask AI is hidden. | Should | fix |
| P5-5 | Parent > child > Cancel class | 390 | Confirm reads only "Sure?". | Should | fix |
| P5-6 | `/verify-email`, `/reset-password` | all | Two Back links on one screen, to different places. | Should | fix |
| P5-7 | `/register` | 390 | No message on blur for a one-word name or a bad email; "Passwords don't match yet" drawn with the met-state check. | Should | fix |
| P5-8 | New plan | 390 | Review grey with no reason; picked day marked by orange text only; a taken time listed first. | Should | fix |
| P5-9 | Marketing home, Atom demo "Our team" | 1280 | #D23A00 on dark panel 3.96:1. | Should | fix |
| P5-10 | `/login` | 1280 | Tab goes Email, "Forgot?", Password. | Should | fix |
| P5-11 | Marketing home opening | all | The H1 is the brand; the real difference arrives on the second screen. | Should | owner's content: not changed, offered as a suggestion |
| P5-12 | Marketing home gallery | all | Piano and Guitar photos hot-linked from Unsplash. | Nice | later: needs the photos downloaded (the sandbox cannot reach Unsplash) |
| P5-13 | Marketing home back-to-top | 390 | Covers the end of FAQ questions. | Nice | fix |
| P5-14 | Pricing, 1 Month card | all | "No commitment" twice. | Nice | fix (keep "every 28 days" once per idea, owner wording) |
| P5-15 | Lessons next-class More | 390 | "Add to calendar" is the primary and the first More item. | Nice | fix |
| P5-16 | Child view class rows | 390 | Subtitle is the window's name ("Monday evening" on a Sunday). | Nice | fix |
| P5-17 | Review and start sheet | 390 | Rolling digits on uneven baselines in a static sheet. | Nice | fix |
| P5-18 | `(auth)/layout.tsx` | n/a | Comment still describes the photo and glass card. | Nice | fix |

Working: no sideways scroll at 320 to 1280; sign-in pages plain with a raised card and one orange; labels and autocomplete right; Atom
focus and Escape; plan review requires the terms tick; locked and unsubscribe pages each give one way forward.

Skills (public and journeys reviewer): loaded copywriting-kit:copy-diagnose; applied web-review, ui-review, walkthrough,
user-task-walkthrough, multi-role-workflow, ux-audit, accessibility-review, copy-check; read and applied charles-color-analysis
(measured), charles-design-laws, charles-unslop, charles-polish, charles-ux-animation (static), charles-unreasonable-craft (judged). N/A:
Google sign-in (not configured locally), real email-code steps (they send email), verify-phone (off by default).

### Fix pass (2026-11-30, under "Fixing without asking")

Every finding above in order, open points decided here with the reason. `tsc`, lint, 884 tests and the build pass; checked rendered in
both themes at the widths each finding named.

| # | What was done | Decision and reason |
|---|---|---|
| S2, S3, S6, S7 | Every copy of Mailgun's DKIM verdict must say pass; invitation subject fixed and the sender named by first name only; postal address on personal emails; Next.js 15.5.29. | S1, S4, S5 and S2(b) change sign-up, access or data rules: left for the owner. |
| S5-1 to S5-17 | Focus outline; field hairline at 3:1; real piano keys; hero veil (5.5:1); fluid heatmap; stronger dark card edge; neutral booking days; neutral count badges; Settings menu pressed with orange text and Reconnect a button; narrow shelf fade; time kept on one line; badges in one row; exercise chips like the tabs; practiced days in the text colour; real tab counts; the practice gate names the scale with Back; old espresso and cream replaced. | Palette and neumorphism kept; only edges, contrast and accent use changed. |
| A5-1 to A5-6, A5-8 to A5-19 | Picked chip date readable; black labels on orange become the white ink; past classes say Over; tiles follow their container; menu rows flat; disabled main buttons flat; the Show select part of its pill; 1 Month bills numbered; ET on admin class times; pill rows fade both edges; a lane for the scroll buttons; Inbox source and status in one Show menu; square bars and no change figure on an empty period; work before the owner's Discord card; commit buttons right aligned; Group, not Family; long settings wrap; Lesson files. | A5-7 not changed: admin quiet buttons are plain text by the owner's decision of 2026-11-07. A5-10 left the calendar picker's time chips without "ET" (too narrow); its heading says Eastern. A5-20 owner decision. |
| P5-1 to P5-10, P5-13, P5-14, P5-16 to P5-18 | ET on every short class time (`formatEtShort`, parent mode, the booking rows); public pages on the new ramp and "cream" text now Mellow White; offline and maintenance pages on the new palette with a white label on orange (cache `bnp-offline-v5`); the pay sheet's "Ask us" opens Atom; the parent's cancel confirms with a sentence and Keep it; one Back on verify and reset; register checks name and email on leaving the field and shows a cross for a mismatch; Review says what is missing, chosen chips ringed, open times first; the demo label in the readable orange; Forgot? after the password field; FAQ rows clear the back-to-top button; "One bill at a time" instead of a second "No commitment"; a window's name only when it names the class's day; plain figures in the static review; auth layout comment. | P5-11 is the owner's own words on the home page: offered as a suggestion, not changed. P5-12 needs the two photos downloaded into `public/marketing` (the sandbox cannot reach Unsplash): later. P5-15 not reproduced: the next class's More holds Move, support and Skip; Add to calendar appears once. |

After the fixes: axe (WCAG 2.2 AA) is clean on Home, Streak, Practice, Lessons, Settings, Plans, the admin Overview, Inbox, Today, Payments,
Parent mode, Log in, Create account and the public home, in both themes (the public home's scroll-reveal words now start at 72%, not 55%,
3.08:1 before). The Streak heatmap shows 12 weeks where its column is narrow (phones and 1024) and six months at 768 and from 1280.


## Redesign "Stage", phase 0: shared surfaces and glass (2026-11-30)

Plan and owner decisions: `docs/redesign/REDESIGN-PLAN.md`. Phase 0 changes the meaning of the shared surface tokens and puts the dock
and the top bar on the new glass; it adds no screen of its own, so the per-skill review of each area is done in that area's phase.

| Check | Result |
|---|---|
| Rendered before and after (`scripts/stage/shots.mjs`): Home, Lessons, Practice, Roadmap, Settings, Plans, admin Overview, admin Payments, Log in; 390 and 1280; ink and paper | `docs/redesign/evidence/phase-0/{before,after}`. Cards now read by a hairline instead of a faint top glow (dark) and as white on Mellow White (light); no layout moved. |
| Dock glass close-up, 2x, page scrolled under it (`scripts/stage/dock-closeup.mjs`) | Both pills draw in `refract` mode (Chromium); the rim bends the cards above it. The light pill is a little grey (the component's frosted tone turns white into about #EEE): revisit in phase 1 with the sheets. |
| axe-core WCAG 2.2 AA (`scripts/stage/axe.mjs`): 7 screens x 2 themes x 2 widths | 0 violations. |
| `tsc --noEmit`, `next lint`, `npm test` (885), `next build` | Pass. |
| Skills applied | `uxkin:no-ui-slop` (work from the existing tokens, change the system not the screens), `vectorlab-ux-skills:colour-palette` and `anti-slop` (glass only on the floating layer, never decorative), `vectorlab-ux-skills:reduced-motion` (Glass inherits the component's reduced-motion handling). The rest run per area in phases 1 to 7. |

## Redesign "Stage", phase 1: the floating layer on glass (2026-12-01)

| Check | Result |
|---|---|
| Regression from phase 0 | Removing `GlassLens` left the Dialog sheet, the command menu, the theme switch knob, the lesson video slider thumb and the round glass buttons without a fill. Fixed and live in #447 (confirmed by the live page's release tag). |
| Rendered, both themes (`scripts/stage/overlays.mjs`): command menu, admin phone menu (Dialog), Edit profile slide-over, notifications inbox, profile menu, admin Plan menu | `docs/redesign/evidence/phase-1/after`. Every panel draws in `refract` mode; the page reads softly through the frosted glass and the text stays sharp. |
| axe-core WCAG 2.2 AA with each panel open (`AXE=1`) | 0 contrast findings over glass. One older finding, two unlabelled fields in Edit profile, fixed (`aria-label` on Display name and Username). |
| axe on the 7 main screens x 2 themes x 2 widths; `tsc`, lint, 885 tests, build | Pass, 0 violations. |
| Not on glass, with reason | Toasts (drawn by the `sileo` library, no place to put a backing); Atom's window (its animated border is an opaque layer across the whole window, so glass behind it would not show). |
| Skills applied | `ui-ux-behaves:ui-ux-dialog` (focus and Escape unchanged, the sheet still drags to close), `vectorlab-ux-skills:surfaces` and `anti-slop` (glass only on what floats), `colour-palette` (veil sized for contrast, measured by axe), `reduced-motion` (unchanged). |

## Redesign "Stage", phases 2 to 7 (2026-12-01, one PR)

| Check | Result |
|---|---|
| Rendered after (`STAGE_PHASE=phase-2-7 scripts/stage/shots.mjs`): Home, Lessons, Practice, Roadmap, scale page, Settings, Plans, Streak, Leaderboard, Profile, Friends, Mail, About, Payment history, Parent mode, Log in, Create account, Forgot password, public home (scrolled), Pricing, Shop, and the admin Overview, Payments, People, Schedule, Inbox, Settings and System at 390, 768 and 1280; both themes | `docs/redesign/evidence/phase-2-7/after`. |
| Found and fixed while checking | The keys' black keys took the page colour, so in the light theme they turned white and merged with the lit keys (Streak, parent band): now a fixed near-black with a ring in the card's colour. A band showing progress keys over its decorative keyboard read as two keyboards: the decorative one now steps aside. The Lessons countdown first went to an unused band: all four "Next class" bands now carry it. |
| axe-core WCAG 2.2 AA (`scripts/stage/axe.mjs`): 17 screens x 2 themes x 2 widths | 0 violations. |
| `tsc`, lint, `npm test` (888, including `tests/keysProgressRules.test.ts`), build | Pass. |
| Left solid, with reason | Onboarding's button row (short steps, nothing scrolls under it); the plan screen's checkout card (owner decision: a plain card); the parent child switcher, the pricing switch and the shop chips (in the page, not floating). |
| Not done | A floating glass transport bar on Practice and a glass tool rail on the scale page: both need the screen restructured. |
| Skills applied | `uxkin:no-ui-slop` (one signature built once and reused), `vectorlab-ux-skills:anti-slop` and `surfaces` (glass only where something floats over content or art), `colour-palette` (dark frosted glass on art for white words, measured by axe), `reduced-motion` (key press animation off), `ui-ux-behaves:ui-ux-chart` (keys for steps, bars kept for continuous amounts). |

## Elevate, the seven passes over the whole app (2026-12-04, `.claude/skills/elevate/SKILL.md`)

From the reel the owner shared (a dashboard improved in seven prompts). Rule: no pass skipped; a screen a pass leaves alone says why.
Rendered after: `STAGE_PHASE=elevate scripts/stage/shots.mjs` (every screen of phases 2 to 7, 390 and 1280, admin also 768, both themes),
close-ups in `docs/redesign/evidence/elevate/check` (`scripts/stage/elevate-check.mjs`).

| Pass | Screen | What changed, or "nothing: reason" |
|---|---|---|
| 1 declutter | Whole app (`scripts/stage/find-glows.mjs`) | The AI button's spinning orange halo and glow (`button-33.tsx`, Ask AI in the top bar and sidebar) became a plain hairline; the sliding pill's coloured glow removed. |
| 1 declutter | Every other screen | Nothing: the glow scan found no other coloured shadow, gradient without meaning or double border (phase 0 already removed the neumorphic shade). |
| 2 group | Lessons | The Discord card and the plan summary were two separate cards on one subject (how you attend): now one group (`.setup-group`). |
| 2 group | Admin Overview | Regrouped by job inside pass 5 (money owed together, today's work together, figures together). |
| 2 group | Home | Nothing: owner decision 2026-10-30, one hero then quiet rows. |
| 2 group | Every other screen | Nothing: each already follows `DESIGN.md` "Hierarchy" (one focal point, facts in one card) after the 2026-11-28 audit. |
| 3 win | Home hero | "Keep your N-day streak" / "Start your streak today" / "Pick up where you left off". |
| 3 win | Bill bar | Pay now: "Keep your classes". |
| 3 win | Billing > Payments (and the student page Money section) | Approve: "Collect $X" with the exact amount. |
| 3 win | Log in, Create account | "Pick up your roadmap"; "Start your N-day free trial" (from the owner's trial setting) or "Start learning". |
| 3 win | Admin Overview | Open today: "Teach today's classes". |
| 3 win | Roadmap card, Plans, Practice, scale page, Streak, public nav | "On to scale N", "Lock in your weekly class", streak line, "Unlock the next lesson", "Start learning today". |
| 3 win | Settings, Friends, Mail, Profile, Leaderboard, About, history, Parent, admin lists | Nothing: no single primary button (lists and forms where every button is a plain action). |
| 3 win | All | Accessible name stays the plain action (the gain is `aria-hidden`); phones get a press nudge; reduced motion and keyboard actions do not animate. |
| 4 glass | Signed-in shell | `.app-wallpaper`: the studio photo blurred once, fixed, behind every screen; content panels translucent over it (`--neu-alpha` 0.8 dark, 0.74 light). No per-card blur, so phones stay smooth. `prefers-reduced-transparency` hides the wallpaper and makes panels solid. |
| 4 glass | Conflict, logged | Overrides the 2026-11-30 "no photo behind any screen" line for the signed-in app: the owner asked for the video's method with no pass skipped. Reversible in one class on `(dashboard)/layout.tsx`. |
| 4 glass | Public site, auth, receipt | Nothing: public and auth already have their own photo or art; the receipt prints. |
| 5 order | Admin Overview | Four numbered steps in the order of a working day: 1 Collect what's owed, 2 Clear today's list, 3 Check the numbers, 4 When you have time (folded). `StepSection`, native `details`. |
| 5 order | Plans, onboarding, sign-up | Nothing: already step forms in working order. |
| 5 order | Student screens | Nothing: one job each (practice, book, pay); numbering them would add noise. |
| 6 nav | Profile menu | Groups labelled ("Studio" or "Updates", "Account"), every row has an icon. |
| 6 nav | Sidebar, admin menu, Settings menu, dock | Nothing: already grouped, labelled and iconed. |
| 7 search | Top bar on phones | A search icon opens the command menu (computers already had "Search Ctrl K"). |
| 7 search | Command menu | "Quick actions" first: admin (Approve payments, Mark attendance, Reply to people waiting, Message students, Add a person, Keep a day free), student (Start today's practice, Book an extra class, See or pay your bill, Continue on your roadmap). |
| 7 search | People, Payments, Lessons search fields | Nothing: they filter the list under them, so they stay. |
| Checks | axe WCAG 2.2 AA, 17 screens x 2 themes x 2 widths, and every overlay open | 0 violations (the first run found a link inside step 3's heading: moved into the body, `aside` typed as text only). `tsc`, lint, 888 tests, build pass. |

## iOS clean pass (2026-12-11, the owner: "make the real app the same as the demos ... clean like iOS apps")

Reference: the home page's "See it work" demos (`src/components/stageshow`), Apple's segmented control, inset lists and large titles,
Things 3 and Flighty (one key fact large and calm, the rest quiet). Rendered: 166 full-page screenshots, every signed-in student, parent
and admin screen at 390 and 1280 (admin also 768), both themes. Rules written to `DESIGN.md` "Clean" 6 to 14.

### Skills
| Skill | Result |
|---|---|
| uxkin:no-ui-slop | Run (UXKIN references unreachable: the MCP failed to connect) |
| ui-ux-behaves:ui-ux, :review, :ui-ux-table, :ui-ux-tabs, :ui-ux-active, :ui-ux-form, :ui-ux-dialog, :ui-ux-passive, :ui-ux-date, :ui-ux-chart, :copy-check, :walkthrough (book, move, cancel) | Run |
| ui-design-review:ui-review | Run (student and admin) |
| design:design-critique, design-skills:design-critique | Run |
| intuitive-software-design: intuitive-software-design, decision-support-design, multi-role-workflow, product-mental-model, user-task-walkthrough (solo plan and pay), connected-experience-design | Run |
| vectorlab-ux-skills: ux-audit, anti-slop, colour-palette, typography, spacing, empty-states, page-patterns, surfaces, icon-buttons, viewports, motion, transitions, reduced-motion, keyboard, loaders, forms, labels, defaults, verbs, errors | Run |
| ux-ui-audit:ux-ui-audit | Run (screenshots and code; contrast measured by the axe run below) |
| dashboard-design: dashboard-review, data-display, chart | Run (admin, and student Home) |
| design-skills:design-systems, design:design-system, design-skills:interaction-design | Run |
| design:accessibility-review, design-skills:accessibility-audit, axe-core | Run: 0 serious or critical, every axe screen, 2 themes, 2 widths |
| design:ux-copy, design-skills:ux-writing | Run |
| website-design:web-review, copywriting-kit:copy-diagnose, copy-edit | N/A: marketing pages are outside this job (the signed-in app) |
| charles-* skills | Not installed in this session |

### Fixed
| Area | Change |
|---|---|
| Tabs | Every tab row and pill switch is an iOS segmented control (`.seg-track`, `.seg-on`), grey, never red; no icon-only segments; a row never wraps; Piano practice modes and the Lessons month tabs use it too |
| One tab row per screen | Admin Inbox: "From" and "Show" menus replace the second segmented row; Payments: every status in the Show menu, the "Also:" link line removed, no "0 waiting" over the empty state |
| Selection | A fill, never a ring: chips, times, answers, cards, Settings menu, admin section tabs (underline in the text colour), sidebar flyout, Overview day strip, lesson outline (no red left bar), dock selector (no ring) |
| Highlights | One red tint per screen: HeroBand's buttons sit inside the tint; the Roadmap's current scale card is grey with its pill; row icons are grey squares |
| Lists | Every hairline list is separate 12px rows with an 8px gap (one rule in globals.css) |
| Surfaces | Empty states have no box; warnings, errors and confirmations are tints with no border; banners have no border; outlined ghost buttons and Ask AI are grey buttons; Dialog scrim has no blur |
| Colour | Yellow text as a third accent removed from admin (plans, people, Today, money check, security, person facts); status is a small grey pill (`StatusDot`) |
| Type | Large titles stop at 34px (iOS large title) |
| Gradients | Pay sheet and quiz shine bars, onboarding glow, plan screen wash, scroll line glow and the lesson video's title gradient removed (the title no longer covers the video error); video controls stay dark in both themes |
| Streak | Practiced days are red dots and squares, as in the streak demo |
| Motion and time | Undo toasts last 10 seconds; the task spinner respects reduced motion |
| Admin tasks | Run now and Resume are grey buttons (light-theme contrast; the red is the status beside them) |

### Conflicts with owner decisions, not changed
The red bill bar on every screen; KeysProgress keys (and their ring on the current key); the switch look; the liquid glass dock and top bar
and their light red selector; the coloured 3 and 6 Month plan cards (`COLORED_TERMS`); the Overview's numbered steps; one Notify switch per
screen; plan names "6 Months" (CLAUDE.md names them so); the piano's red target ring (it teaches).

### Left for a separate pass (not part of the look)
Error copy ("Something went wrong" in many places, a few raw error messages), a guard before a dialog with typed input closes, People's
always-on checkboxes (a Select mode), the person page's action row and section index at 390, one field look for admin selects and search,
labels on admin search fields, Activity's raw action codes, Skip / Cancel and Move / Reschedule wording, and Add to calendar vs Move on the
Next class card.

### iOS clean pass, second round (2026-12-11)

The four items the first round left for a separate pass are fixed:

- **Error copy**: all 158 "Something went wrong" messages now say what did not happen and what to do ("That didn't go through. Try again.", "Your plan didn't start. Try again.", "That code didn't work. Ask for a new one."). No code compared those strings.
- **Typed text is never lost by a stray tap**: `Dialog` asks "Discard what you typed?" (Keep editing / Discard) when the X, the backdrop, Escape or a swipe down would close it after a text field inside was edited. A page closing it after a save is not asked.
- **People checkboxes**: hidden until "Select" (beside the search box), "Done" hides them and clears the choice, as iOS lists do. The payments queue keeps its checkboxes (bulk approval is its daily job).
- **Wording on Lessons**: one set for a class: "Move this week" and "Skip this week" for the weekly plan class, "Move class" and "Cancel class" for a one-off. Parent mode keeps "Move this class" / "Skip this class", consistent within itself.

Kept by the owner's earlier decisions (not design findings to undo): the red bill bar, the coloured 3 and 6 Month plan cards, the piano-key progress, the glass dock and top bar.
Checks: tsc, lint, 987 tests, build, axe serious/critical 0, the guard and Select mode tried in a browser at 390 and 1280.
- **Later the same day, the owner repeated "make the real app the same as the demos. Use the same UI basically!"**, so the two kept exceptions follow the demos too: the plan cards are plain grey tiles (no plan colours, no rising stars; 6 Months is the one soft red highlight), and the bill reminder is a plain grey row with the red Pay button, turning to the soft red tint only once the bill is late.
- **Final sweep (2026-12-11)**: 132 full-page screenshots of every audited screen (student and parent at 390 and 1280 in both themes; the owner's admin at 390, 768 and 1280 dark plus 1280 light) on the build with both rounds. Every screen follows the Clean rules. The last joined lists found (Billing > Plans, Schedule > Times, Attendance, the parent's locked class list) are now separate rows. A late bill (soft red tint) and a failed send ("That didn't go through. Try again.") were seen on screen. axe serious/critical: 0.

## Buttons pass (2026-12-11, the owner: "use one UI design language that fits the app. redesign the whole app's buttons and functionalities the way they are meant to be based on laws and rules")

- `buttonVariants` rewritten as one flat iOS set (`DESIGN.md` "Buttons"): primary red, secondary grey, ghost, destructive tint, danger, link; press feedback is opacity, every size carries `tap`. The old lift, liquid and press classes are no longer emitted.
- Colour overrides on primary buttons removed (9 files); the last hand-built pills (plan builder Add, People Select, the dialog's Keep editing / Discard) moved onto the variants.
- Labels: "Confirm" on credit, payment, access and role steps replaced by the verb (Add credits, Take credits, Record payment, Remove access, Give access, Make admin, Remove admin); bulk steps default to their own label.
- Checks: every destructive button has a confirm or undo (the six without one are a dialog's own Discard, a file picker's Remove, clear-filter links and a cancel that opens its own confirm); no icon-only button lacks a name. Screens at 390 and 1280, both themes, sign-in pages included.
- Follow-up (same day): counted the red buttons on 22 rendered screens at 390 and 1280. Only Settings had extra primaries ("Copy link" on the invite card, "Subscribe on this device"); both are now secondary. Settings' delete-account and email steps, the payment sheet's Done and the quiz's Back and Done were hand-built pills and now use the variants. The bill notice's Pay is the one standing exception (owner decision). Every button with an async click handler that the scan found disables while it works.
- Whole-app count (same day): every signed-in page route (37, plus the Schedule and Payments views and a person's page, 42 in all) rendered at 390 and 1280: none shows more than one red button of its own; the only second red is the bill notice's Pay.
- Visual review (same day): every signed-in page route (35) shot at 390 in the dark theme and 1280 in the light theme, 70 shots, reviewed on contact sheets. All follow the button rules; no new findings.

## Higgsfield pass (2026-12-12, the owner: "Full app UI language = higgsfield ... Do it with my red black and white and gray")

- Measured from higgsfield.ai's own stylesheets: cool near-black greys (page #131416, panels #1C1E21, floating #23262A), 8% white edges, 12px button and 16px card corners, Inter for text, Space Grotesk bold uppercase for display titles, and a main button with a darker lip along its foot. Their lime accent, logo, imagery and content were not used.
- Applied in the studio's colours: the app surface tokens (dark and light), `buttonVariants` (12px corners, `hf-primary` red with a darker red lip, `hf-secondary` grey with the thin edge), panels with a thin edge and no shade, segmented controls as a faint track with the chosen chip one surface up, 12px fields, page titles in Space Grotesk uppercase. The fonts are self-hosted (`@fontsource-variable`), so the CSP's `font-src 'self'` holds. The browser's theme colour follows the new page colours.
- Light theme: page #F4F4F5 with white panels (the content grey #F2F2F7 was too close to the new page and made the panels disappear).
- Kept by the owner's earlier decisions: the glass dock and top bar, the piano-key progress, the soft red highlight (now tinted toward the new panel colour), Eastern times.
- Checks: tsc, lint, 987 tests, build, axe serious/critical 0 on every signed-in screen; screens at 390 and 1280 in both themes (Home, Lessons, Settings, admin Overview, a person's page, the public home page).

## Admin detour pass (2026-12-30, the owner: "group it better ... I should be able to create the schedule while I'm changing their dates")

Scope the owner named: the admin (Overview, Billing, People, Classes, Inbox, Setup), looking for one thing: a job that sends the owner somewhere else first. This pass was a code sweep of every admin screen, dialog and refusal message, not the full every-skill rendered audit of `UI-AUDIT-RULE.md` (design skills: not run in this pass; the findings are about flow, not look). 25 detours were found.

Fixed in this pass:

| # | Where | Detour | Now |
|---|---|---|---|
| 1 | Plan link builder, every time picker | Only listed existing weekly times; a new one meant Schedule > Times first | "Another time…" adds the weekly time and picks it in place |
| 2 | Plan link builder, a person with a running plan | "use Set up plan on their page" as text | A link that opens Set up plan for them |
| 3 | Schedule > Reserved, a teaching day | A typed start time only worked on a day with no classes | "Another time…" beside the day's hours keeps 45 minutes that day (refused only if it runs into a class time) |
| 4 | Student page, Cancel a class | No "They called out" (only Today, Attendance and the chat panel had it) | Same choice in every cancel dialog (`CancelWhoChoice`) |
| 5 | After "They called out" | "It is on your Follow up list" | The toast has "Book the makeup" |
| 6 | Overview > Follow up | Rows only had Remind and a plain link | Book (makeup, credits unbooked), Add credits (out of credits), Plan (no weekly class) open the person's page with that job ready |
| 7 | Inbox > chat's account panel | "None booked." | "Book a class" link |
| 8 | Schedule > Requests | Settings link opened the top of Settings | Opens the Booking area |
| 9 | Parent links | Kids could only be linked by an existing account's email | "Add a kid by name (no email)", and each linked name opens that person's page |

Left for the next pass, most painful first (needs more than a link): a booking request that is full can only be declined (offer another time); refusals that say "move or cancel it first" on Reserved, on editing a time with reservations, on lowering seats and on turning a time off (show the people with their move buttons); Pause and Weekly time missing from Billing > Plans rows; "Settle it first" on Pause and Bill date (use `PlanFixPanel`); Enroll's refusals and clashes (link to the person, `ClashMover`); Weekly time and Plan settings vanish while a plan is paused; changing a parent plan's payer needs a second parent linked elsewhere; scholarships and staff for someone with no account (send the sign-up link there); "still on an older price" rows (set the price on the row).
Needs the owner: adding a person to a running group (a billing rule); renaming "Hold a time" (two different things share the name); moving pages between sections (Enroll under People, Discord and Staff under Setup, Close a day on Today, Schedule opening on Today).
