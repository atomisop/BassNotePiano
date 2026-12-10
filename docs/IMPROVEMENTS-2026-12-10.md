# What could be better: student tasks, teacher tasks, loading, and a design check (2026-12-10)

The companion to `docs/PROBLEMS-2026-12-10.md`. That file lists what is broken; this one lists what is slow, confusing,
repeated or should not be there at all, found by actually doing every task in the app.

## How this was made

Four reviewers worked on a local production build with seeded data (students, a parent, a trial that ended, a plan waiting
for its first payment, the owner):

- **Student walkthrough**: 11 tasks done by tapping, at 390px (phone) and again at 1280px for the hard ones.
- **Teacher walkthrough**: 10 owner tasks at 1280px, 390px and 768px.
- **Design check**: about 200 screenshots of 50 screens, both themes, phone and computer, plus every floating panel.
- **Loading, scrolling and motion**: measured with a slowed phone (4x CPU, slow network) and an unthrottled computer.

Skills used: ui-ux-behaves (walkthrough, active, passive, form), intuitive-software-design (user-task-walkthrough,
multi-role-workflow), dashboard-design review, ui-ux-table, ui-ux-tabs, ui-ux-dialog, vectorlab-ux-skills (anti-slop, spacing,
typography, loaders, motion, transitions, reduced-motion), design critique, ui-review, audit-suite web-animation-design.
The uxkin reference server could not connect from this environment, so nothing was compared with outside products.

**Not product problems (environment only):** no Turnstile site key, no Gemini key, no Zelle handle and no email sending locally;
images.unsplash.com and the R2 video are blocked here. Some seed rows are odd on purpose (classes on days with no window).

Numbers in **bold** after an item are the taps or seconds measured. Each item says where it is and the suggested fix.
Owner decisions are not undone here; where a finding runs into one it is listed at the end under "Conflicts".

---

## 1. The ten worst, in order

1. **Lessons: "Book a class" and "Move this week" do nothing when tapped.** The address changes to `?tab=extra` but the tab
   only reads the address on first load (`ClassBookingClient.tsx`, `useState<TabId>("book")`). Works from Cmd-K or a reload.
   The main way to book and the only way to move one class are dead taps. Fix: follow the address on every change.
2. **Teacher: Reschedule can dead-end, with the error hidden under the dialog's footer.** Moving a class asked for a second
   credit ("You have 0 credits free") or showed the student wording "message support if you need a second class" to the owner.
   Fix: show the error by the button; an admin move reuses the class's own credit or offers "Add 1 credit and reschedule".
3. **Teacher: money actions take 10 to 11 seconds** (Approve, Attach and approve), and a credit grant left at "Applying..." after
   3 seconds never landed. Fix: return as soon as the money is recorded, send the receipt and email after; warn before leaving.
4. **Student: one tap on "Buy extra · $55" opens a real bill** with no confirm step and no way for the student to cancel it.
   Fix: a confirm row ("Book Tue, Dec 15, 6:00 PM ET for $55?") and "Cancel this bill" while unpaid.
5. **Student with 4 credits sees only "Buy extra · $55" on every open time** and nothing says why. Fix: one line, "Your credits
   cover your weekly class. Extra classes are $55."
6. **Teacher notes are visible to the student by default** (`StudentNotesEditor.tsx`, `useState(false)` for "Hide from student").
   Notes like "Left hand is lagging" are usually private. Fix: default to hidden, or ask who sees it on save.
7. **Home's "Go to practice" lands on the Final assessment**, while the hero and the Roadmap say practice is next. Fix: open the
   scale on its practice step, or call the button what it opens.
8. **Practice has no place in the phone navigation**, and the Home tiles are swapped: "Streak" opens Practice and "Week" opens
   Streak. On Practice the dock lights Roadmap. Fix: swap the tiles back and add Practice to the profile menu.
9. **The same number is told differently in many places.** Credits (top bar 4, Lessons "2 classes left", student page "Credits 3"
   meaning total, not free); Needs you 9, alerts 6, attendance badge 8, Today "2/3 marked"; scale "8" in the hero and "7" on the
   path ring, with a missing Scale 7 and "6 of 14" beside scales numbered to 15. Fix: one source and one name for each.
10. **Every admin page jumps 50 to 105px when the page finishes loading** (layout shift 0.10 to 0.18), because the server-drawn
    top bar and dock are a different size from the glass ones. Fix: draw the same box on the server; let loading add only the lens.

---

## 2. Student tasks

### Getting in (new visitor)
- Home is 11,163px tall on a phone (13 screens). **First cold load 4.8 to 5.3s.**
- Pricing never mentions the 3-day free trial that the sign-up button promises. Add one line under the plans.
- The pricing carousel opens on card 3 of 3. Start on the recommended plan, with the edges showing there are more.
- Pricing "Start plan" and the nav "Get started" are black text on red (`bg-amber-400 text-black`); the rule is a white label.
- Sign-up shows the browser's "Please include an '@'" bubble on top of the app's own error, and after errors "Create account"
  drops below the fold at 390px. Add `noValidate`, keep the button reachable.
- If the human check has no site key in production, the form shows no check yet the server answers "Please complete the human
  check". Show the "check could not load" state and switch the button off, as for "blocked".
- The home hero photo shows a drum kit, while drums are "coming soon".

### Today's step and lessons
- **Lesson player:** Previous and Next are greyed with no reason. Add "Finish this lesson to go on".
- "Mark as complete" is allowed on an empty video (0:00 / 0:00), and once marked the video is replaced by the done card.
- "Lesson 1 of 5" next to an Outline saying "1/6"; "0 of 1 done" printed twice in the Outline sheet.
- A completed Scale 1 still has four locked lessons. Open every lesson of a finished scale.
- "Passed 80/20" should read "Passed, 80%".
- At 1280px the piano runs past its card; at 390px the keyboard and the Tempo rail touch the screen edge.

### Practice
- Reached on a phone only through a tile labelled "Streak" (see the top ten).
- The Right hand and Left hand keyboards light no keys; the finger chips above are not connected to the drawing.
- Piano practice uses the browser's blue volume slider and native checkboxes.
- The exercise chip row is cut mid-word at 390px ("C n") with no fade.

### Classes (Lessons)
- **Book:** the "Book a class" tile is dead (top ten). Working path: Extra sessions tab, day, time (**3 more taps**).
- **Skip:** More, Skip, Skip (**3 taps**), then a 10s undo, then the row vanishes and the credit badge silently goes 4 to 5.
  Keep one safety step (the undo), and end with "Skipped Mon, Dec 14. 1 credit back."
- **Weekly time:** Change, day, time, Confirm (**4 taps**), ends with "Your weekly time changed." Good. But the "Weekly time"
  tile opens the picker below the fold, half under the dock, without scrolling to it.
- Every class row reads "7:00 PM ET ET" (seen on Lessons in both themes).
- The window name contradicts the day: "Friday, Dec 11 ... Wednesday evening". Drop it when it is not that weekday.
- The weekly-time cards and the parent page say "5:00 PM to 5:45 PM" with no "ET".
- "Your classes 4" lists 3 rows (the fourth is the Next class card).
- "Weekly time" appears twice (a tile and a "Change" row).
- Discord "Disconnect" is the first control on Lessons. It already lives in Settings.
- Nested pill rows: My weekly class / Extra sessions, then Book / Upcoming / Past, then Just me / Me and my family.

### Paying
- Plan: **2 taps**. History: **3 taps**. Receipt: **4 taps**.
- Payment history rows show "Receipt:" with nothing after it, and a $0 covered bill reads "Paid November 12".
- The Payment history band copies the first row word for word.
- **Daniel (plan waiting for its first payment):** Home says "Choose a class plan" though he has one, his time is held only until
  today and $219.99 is due. Make Home say exactly that, with "Pay $219.99" as the button.
  His plan page offers "Pause your plan / Pay for your first month before pausing" and says "Bill 1 of 1" and "4 classes left"
  before anything is paid.
- **Grace (trial ended):** Home is word for word Daniel's. Nothing says the trial ended, and a scale link silently sends her to
  the plan form. Say "Your 3-day trial ended", what she keeps, and why she was sent to plans.

### Settings
- Theme **1 tap**; notification switches **2 taps** with no "Saved" afterwards. Add a small "Saved".
- "Edit name" leaves Settings for /profile. Pause lives under Membership, not Account.
- Label repeats: "Account" over "Account", "Delete account" over "Delete my account", "About" over an "About" tab.
- Membership says "Next 28 days start: None" while the plan page says "Sun, Dec 27".

### Friends and social
- Friends **1 tap**, add a friend **2 taps**, answer an invite from the bell **3 taps**, "Accepted". Good.
- /messages sends you to Home and a friend row offers only "Nudge". Either add "Message" or remove the leftover mentions.
- "Invite a friend · Share your link" opens Settings instead of sharing. Open the share sheet or copy the link in place.
- Leaderboard is reachable on a phone only from a Home tile; it shows a badge icon on avatars that have "0 badges".
- A whole band is spent on "Friend 1"; Mail spends a full red band on "No mail yet" with a "Go home" button.

### Atom
- Opens in **1 tap**, handoff in **2 taps / 3s** ("You're connected"). Good.
- The fallback reply prints "/pricing" and "/terms" as plain text, says "message the studio directly" with no link, and does not
  offer the handoff itself.

### Parent (Pat)
- Child page **1 tap**.
- **Move** is a flat list of 40+ times (students get a calendar). A time from the same week was offered, then refused with
  "add an extra session from the Extra sessions tab", which this page does not have. Leave out times the rule refuses, reuse the
  calendar, and write the message for a parent.
- Bill shows a date with no amount or payer.
- "End this plan" comes before "Change weekly time".
- Olivia shows three times with the same facts (band, "Your children", "Linked"); unlinking is a tiny unlabelled icon.
- The empty "Olivia's friends" card sits second, above Progress and Classes.
- A parent with no plan of their own still gets "How it works" cards, and Parent mode twice on Home.
- The student says "Skip this class" in a More menu; the parent says "Cancel" beside every class. Use one word.

### Getting around
- The dock lights Roadmap on /practice, /practice/piano and /streak, and Settings on /billing, /mail and /parent.
- The phone top bar's logo sits inside the red selector, so it reads as a selected tab on every page.
- Back links on top-level pages (Leaderboard, Practice) the sidebar already reaches; secondary pages stack Back, an eyebrow, a
  breadcrumb and the title.
- Confetti replays on every Home visit until "7 days in a row" is closed (`CelebrationCard.tsx` stores "seen" only on close).
- The "No classes on Thanksgiving" announcement still shows on Dec 10 above every page and cannot be closed.

---

## 3. Teacher (owner) tasks

### Morning check
- Overview **1.7 to 7.3s** to load. Needs you, Follow up and alerts are **1 click** each.
- The same work is counted in five places with different numbers (top ten, item 9).
- "This month $374, -74% vs last month" on Dec 10 compares 10 days with all of November. Compare Nov 1 to 10 or drop the %.
- "$0 This week" and "$0 This month" sit over bars that are not zero.
- A finished step still shouts: "Today's classes are done" with a red "Open today" button at 3/3 marked; "$0.00 Due in 7 days".
- The week's schedule (13 classes) is folded under "When you have time".
- Alerts is a different list from Needs you, includes a "Link your Discord" promo, and leaves out unmatched emails and overdue bills.

### Teaching today
- Overview to Today **3.2s on a computer, 7.5s on a phone**, through a client-side redirect that loads the app twice (139 requests).
  Link straight to `/admin/schedule?view=TODAY` and make old addresses a real 307.
- Mark present is **1 tap** and instant, but the row jumps to the bottom 1.5s later and loses its "First class" flag.
- Reschedule is **5 taps**; 2 of 3 tries dead-ended (top ten, item 2).
- Cancel is **3 taps** plus Undo, and the dialog stays open 2.5s with a spinner. Its reason field says "shown to the student"
  while the text above says the student is not told.
- Today, Attendance and the top-bar panel all mark attendance, with different words ("Absent" vs "No-show", "Move" vs
  "Reschedule"); the panel's "this week" list includes last week.
- Attendance rows all say "Put in the practice", even for a student at 0/7 days.

### Money
- Approve **2 taps then 10.2s**. Attach a bank email **6 actions, 11s**.
- Find the student needs typing, though the email carries an amount (4 students pay it) and a BNP code. List likely matches first.
- Overdue reads as "Next bill Dec 6" in yellow on the side panel, "Bill was due" / "Awaiting transfer" on the student page.
  Use "Overdue since Dec 6 · $219.99" in red with Remind and Mark paid beside it.
- The Plan menu has 13 items: three ways to record money (Record payment, Settle late payment, Mark paid) and three date tools
  (Bill date, Fix bills paid or date, Rebuild plan from a date). On a phone it runs under the dock and hides the danger items.
- Payments filter has 8 statuses under "To review"; the empty state still explains a case that is not there; Escape does not
  close the reject box.
- Plans has a "Feedback" pill among plan statuses.

### A person
- Cmd-K "Add credits for Liam" **12.4s** before the field is ready. Row click opens a side panel in **3.4s**, then a second click.
- The student page is 4,350px on a computer, 5,498px on a phone. The summary grid repeats the section cards; "None" shown large six
  times; the person's name repeated on every payment card on their own page.
- Add credits: Review with no reason does nothing, silently. The amount box cuts its own placeholder ("e.g. 4 or ·").
- A typed-time booking needs **3 confirmations**. Make it one button that lists the facts.
- Pause defaults to tomorrow (a 1-day pause) and lists no consequences before "Pause".
- Unlock and Lock a scale act in one tap with no toast, and unlocking skipped the drip rule without a warning.
- Set up plan shows two red date chips with no label.
- On a phone the section index is not pinned and the tabs cut off Money and Support; floating buttons cover "Credit expiry".

### Inbox and messages
- Into a thread **1 click**, Send **1.6s**, Mark resolved **2.6s**, then "Next open chat". Good.
- The support panel shows "$219.99 Not paid yet" to a student who wrote "I sent my payment" but offers no Mark paid.
- A prospect's email thread links to no People entry and offers student-only quick replies.
- Email threads hide behind a 7-option "Show" select.
- The message composer picks one person at a time, its result row is clipped in half, and there is no "today's class" or
  "everyone on a plan".

### Schedule and people
- New weekly time **4 steps, 3s**. Close a day previews the classes it cancels. Good.
- A reservation appears about 10s after "Reserve", and one never appeared. Show the result or error at once.
- Reserving a whole day off asks "Use it anyway?", which means nothing for a day with no classes.
- "Reserve" means two opposite things: a contact's "Reserve this time" blocks nothing; Schedule > Reserved blocks students.
  Rename the contact one "Hold a time (reminder only)".
- Send sign-up link fails with "Try again later" and no "Copy link" or "Text it", though the contact has a phone number.
- The sidebar lights "Overview" on contact pages.
- People mixes admins with students in no stated order, with an unrelated "Notify students when I release a scale" switch on top.

### Setup
- Prices: live preview and a confirm. Good. "Save prices" is a quiet grey button though it is the page's one action.
- Two "Settings" with the same gear (studio and your own account); at 768px two identical gear icons.
- Run now is an unlabelled icon next to code names ("payment-plan-installments"). The tasks header says "all running" while every
  row says "not run yet".
- System leads with the security report table the owner cannot act on, and "System" is both a tab and a pill.
- Scholarships: six filter pills reading "0" plus a search box over "No codes yet".
- Insights says "Send the reminder from the Overview" instead of offering the button.
- Routine toasts are titled "Note" with a lifebuoy icon and cover the breadcrumb.
- A red progress line stays at the top long after a page has loaded.

---

## 4. Loading, scrolling and motion

Phone, 4x CPU, slow network, quiet machine:

| Page | First paint | Main content | Layout shift | Longest freeze |
|---|---|---|---|---|
| / | 1.6s | 7.0s | 0 | 0.9s |
| /pricing | 1.2s | 5.1s | 0 | 0.2s |
| /login | 1.4s | 8.0s | 0 | 1.3s |
| /dashboard | 0.9s | 7.4s | **0.15** | 2.6s |
| /lessons | 1.1s | 7.2s | 0.03 | 2.3s |
| /admin | 1.0s | 7.2s | **0.10** | 2.1s |
| /admin/users | 1.0s | 8.7s | **0.10** | 3.4s |
| /admin/today | 0.4s | 0.4s | **0.18** | 2.6s, 139 requests |

First-load JavaScript is about 510 to 530 KB compressed on every page. Scrolling is smooth (0 to 2 slow frames over a long
scroll, nothing ends under the dock, no sideways scroll). Hidden tabs make no requests.

1. **The sign-in card is invisible until JavaScript runs** (`login/page.tsx`, `motion.div` starts at opacity 0). With JS off only
   "Back" and the logo show. Render it visible; animate from a visible state or with CSS.
2. **Pricing's heading and plans, and Home's hero subtitle, are also hidden until JS runs.**
3. **The top bar and dock change size on load** and push every admin page down (top ten, item 10).
4. **The celebration card pops in about 4s after load** (shift 0.12) and replays confetti. Reserve its space; mark seen on first play.
5. **Every dock tap stacks four or five animations**: two view-transition crossfades, the page-arrive blur, `wave-in` on every grid
   child (delays up to 540ms, so arrived content stays invisible for up to about 1s), plus shimmer. Keep one transition per tap.
6. **The page arrival drifted from the documented 200ms fade and 6px rise** to 340ms with `filter: blur(6px)` and 10px
   (`globals.css` around line 1607). Blurring the whole page repaints it on every navigation. Restore the documented one.
7. **A preloaded page still flashes its skeleton** for 100 to 390ms. Show the skeleton only after about 150ms without the new page.
8. **Opening a panel takes 170 to 210ms unthrottled, 550 to 1100ms on a slow phone.** Cmd-K spends up to 627ms in its key handler.
   Mount the command menu and inbox ahead of time, hidden.
9. **2 to 3.4s of one solid freeze on a slow phone at load**, mostly the signed-in layout chunk, framer-motion (in 59 files) and the
   glass measuring code; the sidebar's first effect alone is 530ms. Load Atom, the command menu and notifications lazily, and set
   `data-sidebar` with a small script in the head.
10. **An open student tab makes about 640 requests an hour**, about 180 of them full page renders: AutoRefresh every 90s and
    PreloadPages re-fetching 7 or 8 pages every 100s. Preload once and on focus.
11. **The bell polls on its own every 30s** (attendance panel too, so every 15s for the owner), beside the shared status poll.
12. **framer-motion ignores reduced motion** (no `MotionConfig reducedMotion="user"`). The CSS side is fine.
13. **The public Home runs animation loops forever** (about 190 frame callbacks a second from ScrollTrigger and Lenis), and the hero
    video keeps playing off screen.
14. **Layout properties are animated**: the sliding pill moves top, left, width and height with an overshoot; the sidebar collapse
    animates width and padding.
15. **Dock icon animations run 0.8 to 1.3s per tap** (see Conflicts).

---

## 5. Design check

### Things that look broken
- The piano-keys progress at small sizes reads as a barcode: black keys are tiny squares on the top edge and the last keys fade.
  Seen on the Lessons band, Roadmap, Streak, Parent and the Tempo card; at 1280px light the Roadmap keys are grey rectangles.
- In the light theme the sheet under a band has no surface, so "More / Add to calendar" float on white (Lessons, Practice,
  Payment history, Profile, Parent, Streak, admin Overview).
- In the light theme the bottom of the hero turns muddy brown-grey.
- The lesson video's caption is dark grey on black in the light theme.
- The marketing mockup on Home still shows the old orange design, and an iPhone lock screen covers its demo panels.
- On Home at 1280 headings read through the clear nav while scrolling, and the timeline cuts text at the left edge.
- The command menu's search has a square red focus outline in a rounded panel, and the panel is so clear the hero text shows through.

### Inconsistent
- Two search field styles (black outlined vs Apple grey), two field styles on the auth pages ("Back" vs "Back to homepage",
  "Sign in" vs "Log in", a 36px button vs 52px).
- The student sidebar's active item is solid red, the admin's is grey.
- Native `<select>`s and date pickers beside styled fields (Pause my plan, Add person, Scholarships).
- Two empty-state styles; Title Case "Weekly Classes" among sentence-case eyebrows; "1 Month" vs "3 month".
- Piano practice and Leaderboard use a narrower column than the announcement above them.
- Ask AI is missing on the public Pricing header and on /billing/plans and /parent on a phone.
- The Streak tile is a bar beside the Week tile's keys; Streak's "7" is title size, not the `text-figure` counter.
- Far more than three red accents on Home (at least 8 counted).

### Should not exist
- The second "ET" in class rows.
- Roadmap subtitles that repeat the title ("Bati Major / Bati Major"), and "Waiting for teacher" printed on all 7 locked cards.
- The streak shown three or four times on Home.
- The Lessons "Book a class" and "Weekly time" tiles (they repeat the tabs and the Change row).
- Discord "Disconnect" at the top of Lessons.
- "Pause your plan" on a plan that has not started.
- The empty "Receipt:" label, and the Payment history band copying its first row.
- "How it works" cards for signed-in people.
- The "Invite a friend" tile that only opens Settings.
- The Leaderboard badge icon at 0 badges, and the red band for an empty Mail.
- Olivia three times on Parent mode.
- The Thanksgiving notice on Dec 10.
- Confetti after the first time.
- The alerts list as a second, different Needs you; Overview's "to approve" line repeating Needs you right above it.
- The top-bar attendance panel as a third place to mark attendance.
- Three ways to record money and three date tools in the Plan menu.
- The window label on every class row in the admin.
- "Put in the practice" on every Attendance row.
- The security report table leading the owner's System page.
- The "Feedback" pill among plan statuses.
- The "Link your Discord" card in the owner's alerts.
- The Notify switch inside Pause and Set up plan when the page already has one behind them.
- Six zero filters over an empty Scholarships list.
- The client redirect pages for old admin addresses, and PreloadPages re-fetching every 100s.

---

## 6. Conflicts with owner decisions (logged, not undone)

- **Notices cannot be closed (2026-11-29).** A stale one sits above every page (about 110px on a phone). Within the decision:
  give announcements an end date.
- **The pay sheet opens by itself for a first payment (2026-11-28).** It covers the page that explains the hold deadline; the fix
  above moves that to Home instead.
- **The Waterline dock (2026-11-29, exact copy).** Its icon animations run 0.8 to 1.3s; shortening them needs the owner. Matching
  the server-drawn size (loading item 3) does not change the look.
- **Tiles are actions only (2026-11-28).** Home's Leaderboard and Friends tiles break it.
- **White label on red, ET everywhere.** Not conflicts: the places above that break them are bugs.
- **Notify defaults to off.** So Close a day cancels a day's classes silently unless switched; on the student page two Notify
  switches have opposite defaults (payments on, others off).
- **No admin page titles (2026-10-31).** On a phone the only orientation is the section bar.
- **Never a third row of tabs.** Setup > System > Data still stacks section tabs, a pill row and a 4-view select.
- **Six open sections on the person page, no tabs (2026-11-05).** This is why it is 4,350 to 5,498px; not recommended against.
- **The phone dock stays the student dock for the owner**, so the owner has two navigation systems on a phone.
- **Polling budget.** The 30s bell and attendance polls and PreloadPages go beyond "one shared status poll a minute".
- **Elevate's "the room shows through" (2026-12-04) vs Apple Music's "no photo" (same day).** The build follows Apple Music;
  DESIGN.md should say so.

## 7. Not checked
- Pull to refresh (touch drags could not be simulated reliably).
- Sign-up to the end, Atom's real answers, sending email (environment, see top).
- Real people: a short test with 3 to 5 students ("book an extra class this week", "move Monday's class", "pay your first bill")
  would confirm the walkthrough findings.
