# Bass Note Piano: everything to fix, one checklist (2026-12-11)

Every problem from `docs/PROBLEMS-2026-12-10.md` (code reviews, tests, the page crawl) and every finding from
`docs/IMPROVEMENTS-2026-12-10.md` (student and teacher walkthroughs, loading and motion, design check), in one list.
Tick a box when it is fixed. Fixed on 2026-12-11 on branch `claude/dreamy-clarke-05qkik` (not merged to `main` yet); items still open say why in italics. Those two files have the details and evidence; IDs match them where an item came from the
problem list.

Where one finding was reported by both reviews it appears once, with both IDs.

**Priority:** 🔴 high (money, access, a dead button, a student or the teacher stuck) · 🟠 medium · ⚪ low.

## Fix first

- [x] 🔴 **B1** Moving a weekly time books extra unpaid classes (5 classes on a 4-class bill, negative balance)
- [x] 🔴 **M1** Undo refund brings a plan back already overdue, then payment-locks the student who paid
- [x] 🔴 **M2** Undo refund gives back credits the refund never took (and they never expire)
- [x] 🔴 **S1** A student can take someone else's Zelle payment by renaming their account
- [x] 🔴 **B2** A parent-controlled child can add a second "parent" they own and escape control
- [x] 🔴 **U1** Lessons: "Book a class" and "Move this week" do nothing when tapped (the tab reads the address only on first load)
- [x] 🔴 **T1** Teacher Reschedule dead-ends (asks for a second credit, shows student wording) with the error hidden under the footer
- [x] 🔴 **T2** Approving a payment takes 10 to 11 seconds, and a credit grant left early never landed
- [x] 🔴 **U4** One tap on "Buy extra · $55" opens a real bill with no confirm and no way to cancel it
- [x] 🔴 **T5** Teacher notes are visible to the student by default
- [x] 🔴 **L1** The privacy page describes a cookie banner that does not exist
- [x] 🔴 **R1 / R2** Background page loading and the 30 second bell poll multiply server cost per open tab

---

## Money and billing

- [x] 🔴 **M1** Undo refund: plan returns overdue, then lapses and locks the payer; seat never re-checked (`payments.ts` `undoRefundZellePayment`)
- [x] 🔴 **M2** Undo refund restores a full cycle of credits regardless of what the refund took (`PaymentQueue.tsx:203` box on by default)
- [x] 🔴 **S1** Name-match settles a payment as checked; students can rename to a real payer's name (`paymentEmail.ts:249`, `updateNameAction`)
- [x] 🔴 **U4** "Buy extra · $55" opens a bill in one tap; add a confirm row and "Cancel this bill" while unpaid
- [x] 🔴 **T2** Approve and Attach-and-approve take 10 to 11 s; send the receipt and email after recording, warn before leaving
- [x] 🟠 **M3** A group payer's bill bar turns red while their combined payment is under review, and shows one share, not the total (`meStatus.ts` `getBillDue`)
- [x] 🟠 **M4** Pause, bill date, cancel and plan fixes on one member break a combined bill under review (`planFixes.ts:47`, `paymentPlans.ts`)
- [x] 🟠 **M5** A $55.00 extra class is approved by amount alone when the bank email arrives first (`settleWithStoredReceipt`, no whole-dollar check)
- [x] 🟠 **U5** A student with credits sees only "Buy extra · $55" with no reason; say that credits cover the weekly class
- [x] 🟠 **T7** Overdue reads as "Next bill Dec 6" in yellow; use "Overdue since Dec 6 · $219.99" in red with Remind and Mark paid
- [x] 🟠 **T15** Plan menu has 13 items: three ways to record money and three date tools; on a phone it runs under the dock
- [x] 🟠 **T18** Find the student for an unmatched bank email needs typing; list students whose price or BNP code matches first
- [x] 🟠 **T19** The support panel shows "Not paid yet" but offers no Mark paid or approve
- [x] 🟠 **U-pay1** Daniel (first payment due): Home says "Choose a class plan"; name the plan, amount, hold deadline, "Pay $219.99"
- [x] 🟠 **U-pay2** Daniel's plan page shows "Pause your plan", "Bill 1 of 1" and "4 classes left" before anything is paid
- [x] ⚪ **M6** First lapse loop catches never-started plans, ignores `payments.firstBillLapseDays`, says "a week overdue"
- [x] ⚪ **M7** Refunding a combined group bill notifies each member (a child gets "Payment refunded"), not the payer
- [x] ⚪ **M8** "Fix" on a combined bill changes only the row revenue ignores (`adminPaymentTools.ts:22-40`)
- [x] ⚪ **M9** Overview trends group revenue by `updatedAt`, so an edit moves a payment to another month (`admin.ts:85-110`)
- [x] ⚪ **M10** Expiring a member bill outside the bundle code leaves the payer's total stale until the next daily run
- [x] ⚪ **T6** Overview "This month -74% vs last month" on Dec 10 compares 10 days with a full month
- [x] ⚪ **T-ov1** "$0 This week / This month" sit over bars that are not zero
- [x] ⚪ **T30** Payments filter has 8 statuses under "To review"; empty state still explains a missing case; Escape does not close reject
- [x] ⚪ **T-plans1** A "Feedback" pill sits among plan statuses
- [x] ⚪ **U39** Payment history shows an empty "Receipt:" label, and a $0 covered bill reads "Paid November 12"
- [x] ⚪ **U29** The Payment history band copies its first row word for word
- [x] ⚪ **U33** Parent's plan tab: "End this plan" before "Change weekly time"; next bill has no amount or payer

## Booking and classes

- [x] 🔴 **B1** `changeReservedSlot` books every new-day date to the end of the paid period without limits; call `bookReservedWindowForPlan`
- [x] 🔴 **B2** A new parent link is allowed while one is accepted (`parentLinks.ts:40, :153`)
- [x] 🔴 **U1** "Book a class" tile and every same-page `?tab=extra` link do nothing (`ClassBookingClient.tsx` reads the tab once)
- [x] 🔴 **U2** "Move this week" (`?tab=extra&move=<id>`) does nothing from Lessons; same fix as U1
- [x] 🔴 **T1** Admin Reschedule: reuse the class's own credit or offer "Add 1 credit and reschedule"; owner wording; error by the button
- [x] 🟠 **B3** Pausing a plan cancels a class starting in 30 minutes, free, past the cutoff
- [x] 🟠 **B4** Moving the weekly time uses a fixed 6 hour cutoff and ignores the owner's cancel and reschedule switches
- [x] 🟠 **B5** Weekly windows can overlap, so two students can book the teacher at 11:00 and 11:30
- [x] 🟠 **B6** Buying and approving an extra class ignore seat rules (`payments.ts:184` lone `findFirst`)
- [x] 🟠 **B7** Confirming a booking request skips the one-a-day and one-a-week rules (`bookingRequests.ts:246`)
- [x] 🟠 **U8** Parent Move sheet: flat list of 40+ times, offers times the rule refuses, error points to a tab the page lacks
- [x] 🟠 **U21** Skipping a class has two safety steps and no final message; end with "Skipped Mon, Dec 14. 1 credit back."
- [x] 🟠 **T9** Marking present moves the row to the bottom 1.5 s later and drops its "First class" flag
- [x] 🟠 **T10** Today, Attendance and the top-bar panel all mark attendance with different words ("Absent" vs "No-show")
- [x] 🟠 **T14** A typed-time booking needs 3 confirmations; make it one button listing the facts
- [x] 🟠 **T16** Pause defaults to tomorrow (1 day) and lists no consequences before "Pause"
- [x] 🟠 **T36** A reservation appears about 10 s after "Reserve" and one never appeared; show the result at once
- [x] 🟠 **T8** "Reserve" means two opposite things (contact hold vs blocking reservation); rename the contact one "Hold a time"
- [x] 🟠 **T29** Cancel dialog says the reason is "shown to the student" while Notify is off; dialog stays open 2.5 s under the Undo toast
- [x] ⚪ **B8** An owner reservation beyond the booking horizon silently drops a subscriber's weekly class
- [x] ⚪ **B9** Class times an hour off between about 2:00 and 7:00 ET on the two clock-change Sundays
- [x] ⚪ **B10** Calendar feed does not escape `;` (`studentCalendar.ts:30`, `"\;"` should be `"\\;"`)
- [x] ⚪ **B11** Admin week strip can repeat or skip a day on the fall-back night (`teachingToday.ts:153`)
- [x] ⚪ **B12** Some subscribers can join ad hoc family classes around the one-a-week rule (`classSchedule.ts:1320`)
- [x] ⚪ **B13** The booking horizon is only enforced on screen; a direct call books about 17 weeks out
- [x] ⚪ **U17** The "Weekly time" tile opens the picker below the fold, half under the dock
- [x] ⚪ **U16** "Your classes 4" lists 3 rows
- [x] ⚪ **U36** The student says "Skip this class", the parent says "Cancel"; use one word and placement
- [x] ⚪ **T-res1** Reserving a whole day off asks "Use it anyway?", which means nothing for a day with no classes
- [x] ⚪ **T11** Attendance rows all say "Put in the practice", even for a student at 0/7 days

## Security

- [x] 🔴 **S1** Zelle payment takeover by rename (see Money)
- [x] 🟠 **S2** A forged From address counts as verified in the studio inbox (`inboundEmail.ts:115-118`); require aligned DKIM or DMARC
- [x] ⚪ **S3** `OWNER_EMAIL` falls back to a hard-coded personal Gmail address (`adminNotifications.ts:11`)  
  _Reversed by the owner on 2026-12-11: the owner named their address, so it is the fallback again._
- [x] 🔴 **T5** Teacher notes default to "Student can see" (`StudentNotesEditor.tsx`, `useState(false)`)

## Student tasks and screens

### Learning
- [x] 🔴 **U7** Home "Go to practice" lands on the Final assessment while the hero says practice is next
- [x] 🟠 **U9** Practice has no place in the phone dock or profile menu; on Practice the dock lights Roadmap
- [x] 🟠 **U10** Home tiles are swapped: "Streak" opens Practice, "Week" opens Streak
- [x] 🟠 **U11** Scale numbers disagree: hero "8", path ring "7", Scale 7 missing, "6 of 14 done" beside scales to 15  
  _Done: the ring and counts agree, and a new migration adds Scale 7 only when it is missing (a Scale 7 deleted on purpose would come back)._
- [x] 🟠 **U28** A completed Scale 1 still has four locked lessons
- [x] 🟠 **U-ply1** Lesson player: "Lesson 1 of 5" vs Outline "1/6"; "0 of 1 done" printed twice
- [x] ⚪ **U27** Previous and Next greyed with no reason; "Mark as complete" allowed on an empty video; video replaced after marking
- [x] ⚪ **U-ply2** "Passed 80/20" should read "Passed, 80%"
- [x] ⚪ **U-ply3** At 1280 the piano runs past its card; at 390 it touches the screen edge
- [x] ⚪ **U-ply4** Video caption is dark grey on black in the light theme; no empty state for a missing file
- [x] ⚪ **U-pr1** Right and Left hand keyboards light no keys; the finger chips are not connected
- [x] ⚪ **U-pr2** Piano practice uses the browser's blue slider and native checkboxes
- [x] ⚪ **U-pr3** Exercise chip row cut mid-word at 390 ("C n") with no fade
- [x] ⚪ **U30** Roadmap "Active 14" counts locked "Waiting for teacher" scales

### Classes screen
- [x] 🟠 **U13 / D2** Class times read "7:00 PM ET ET" in "Your classes"; other places miss "ET" (booking chips, "Free to change until", weekly-time cards, parent page, `/classes` demo, admin notices)
- [x] 🟠 **U14** Window name contradicts the day ("Friday, Dec 11 ... Wednesday evening"), on Lessons, Parent and admin Today
- [x] 🟠 **U12** Credits mean three numbers: top bar 4, "2 classes left", admin "Credits 3" (total, not free; also **T3**)
- [x] ⚪ **U-cl1** "Weekly time" appears twice (tile and Change row); the "Book a class" tile repeats the tab
- [x] ⚪ **U37** Discord "Disconnect" is the first control on Lessons
- [x] ⚪ **U-cl2** Nested pill rows (two tabs, then Book / Upcoming / Past, then Just me / Me and my family)  
  _Third row is now a quiet text switch; the two tab rows stay (different views)._

### Trial and plans
- [x] 🟠 **U6** Grace (trial ended): Home is word for word Daniel's; nothing says the trial ended; scale links silently go to plans
- [x] ⚪ **U-set1** Membership says "Next 28 days start: None" while the plan page says "Sun, Dec 27"

### Settings
- [x] ⚪ **U22** Notification switches give no "Saved"
- [x] ⚪ **U-set2** "Edit name" leaves Settings for /profile; Pause sits under Membership, not Account
- [x] ⚪ **U-set3** Label repeats: "Account" over "Account", "Delete account" over "Delete my account", "About" over "About"

### Friends, mail, leaderboard
- [x] ⚪ **U23** /messages redirects to Home; friends offer only "Nudge"  
  _NOT A BUG: student chat was retired on purpose; leftover mentions removed._
- [x] ⚪ **U24** "Invite a friend · Share your link" opens Settings instead of sharing
- [x] ⚪ **U25** Leaderboard is reachable on a phone only from a Home tile
- [x] ⚪ **U-soc1** Leaderboard shows a badge icon at "0 badges"
- [x] ⚪ **U-soc2** A whole band for "Friend 1"; a red band and "Go home" for an empty Mail

### Atom
- [x] ⚪ **U38** Fallback reply prints "/pricing" and "/terms" as text, has no studio link, does not offer the handoff

### Parent
- [x] ⚪ **U-par1** Olivia shown three times with the same facts; unlinking is a tiny unlabelled icon
- [x] ⚪ **U34** The empty "Olivia's friends" card sits second, above Progress and Classes
- [x] ⚪ **U35** A parent with no plan gets "How it works" cards and Parent mode twice on Home

### Getting around
- [x] 🟠 **U-nav1** Dock lights the wrong tab: Roadmap on /practice and /streak, Settings on /billing, /mail and /parent
- [x] 🟠 **U26** Confetti replays on every Home visit until the card is closed (`CelebrationCard.tsx`)
- [x] 🟠 **U-nav2** The Thanksgiving announcement still shows on Dec 10 on every page; give announcements an end date
- [x] ⚪ **U40** The phone top bar's logo sits inside the red selector, so it reads as a selected tab
- [x] ⚪ **U-nav3** Back links on top-level pages; Back, eyebrow, breadcrumb and title stacked on secondary pages
- [x] ⚪ **U-nav4** Ask AI missing from the bar on /billing/plans and /parent (phone) and on public Pricing  
  _Fixed in the app; the public Pricing header still has no Ask AI._

### New visitors and sign-up
- [x] 🟠 **U20** No captcha site key in production gives "Please complete the human check" with nothing to complete
- [x] ⚪ **U19** Sign-up shows the browser bubble on top of the app's error; "Create account" drops below the fold
- [x] ⚪ **U18** Pricing "Start plan" and nav "Get started" are black text on red (`bg-amber-400 text-black`)
- [x] ⚪ **U42** Pricing never mentions the 3-day free trial
- [x] ⚪ **U43** Pricing carousel opens on card 3 of 3; heading leads with Discord, not the classes
- [ ] ⚪ **U41** Home hero photo shows a drum kit while drums are "coming soon"  
  _LEFT: the hero is the owner's studio flythrough video with drums in its middle; no wide piano, guitar or bass footage exists to swap in._
- [x] ⚪ **U-vis1** Home is 11,163 px tall on a phone; first cold load 4.8 to 5.3 s

## Teacher tasks and screens

- [x] 🟠 **T4** Counts disagree: Needs you 9, alerts 6, attendance badge 8, "2 to mark", "2/3 marked"; overdue 2 vs 1; tasks "all running" vs "not run yet"
- [x] 🟠 **T12** Cmd-K "Add credits" takes 12.4 s; People row opens a side panel in 3.4 s, then a second click  
  _Done: the student page streams its top first; Cmd-K person jobs open in place._
- [x] 🟠 **T13** Add credits does nothing with no reason, silently; amount box cuts its own placeholder
- [x] 🟠 **T17** Unlock and Lock a scale in one tap, no toast, and unlocking skipped the drip rule without a warning
- [x] 🟠 **T28** Alerts is a different list from Needs you, includes a "Link your Discord" promo, misses unmatched emails and overdue bills
- [x] 🟠 **P1 / T39** Old admin addresses throw React #310 and load the app twice (`/admin/today`: 139 requests, 3.2 to 7.5 s); link straight to the new address and use a real 307
- [x] ⚪ **T20** A prospect's email thread links to no People entry and offers student-only replies
- [x] ⚪ **T21** Send sign-up link fails with "Try again later" and no Copy link or Text it
- [x] ⚪ **T22** Sidebar lights "Overview" on contact pages
- [x] ⚪ **T23** Two "Settings" with the same gear (studio and own account)
- [x] ⚪ **T24** Run now is an unlabelled icon beside code names ("payment-plan-installments")
- [x] ⚪ **T25** System leads with the security report table; "System" is both a tab and a pill
- [x] ⚪ **T26** A finished Overview step still shouts ("done" with a red "Open today"; "$0.00 Due in 7 days")
- [x] ⚪ **T27** The week's schedule is folded under "When you have time"
- [x] ⚪ **T31** Message composer picks one person at a time, result row clipped, no "today's class" or "everyone on a plan"
- [x] ⚪ **T32** Phone: pinned bars let text show through; student page index not pinned; tabs cut off Money and Support; floating buttons cover content  
  _Done: the floating buttons are hidden on phones; pinned bars, the index and the tab row were fixed in round one._
- [x] ⚪ **T33** Phone Book a class: "Or any start time" below the fold, under the footer
- [x] ⚪ **T34** People mixes admins and students in no order; an unrelated scale-notify switch sits on top
- [x] ⚪ **T35** Set up plan shows two unlabelled red date chips
- [x] ⚪ **T37** Routine toasts titled "Note" with a lifebuoy icon, covering the breadcrumb
- [x] ⚪ **T38** Insights says "Send the reminder from the Overview" instead of offering the button
- [x] ⚪ **T40** A red progress line stays at the top long after loading  
  _NOT A BUG: it is the documented scroll-position line, not a loader._
- [x] ⚪ **T-pp1** Student page: summary grid repeats the sections; "None" large six times; name on every payment card; 4,350 to 5,498 px long
- [x] ⚪ **T-pp2** Email threads hide behind a 7-option "Show" select
- [x] ⚪ **T-set1** "Save prices" is a quiet grey button though it is the page's one action; "1 Month" vs "3 month"
- [x] ⚪ **T-set2** Scholarships: six "0" filter pills and a search box over "No codes yet"; native date picker
- [x] ⚪ **D3** Admin Today uses old plan names "Monthly", "3-month", "Yearly" (`teachingToday.ts:35`)

## Loading, speed and server cost

- [x] 🔴 **R1** `PreloadPages` renders about 8 pages every 100 s per tab (about 640 requests an hour per student tab); preload once and on focus
- [x] 🔴 **R2** The bell polls its own server action every 30 s; move counts into the shared status
- [x] 🔴 **R3** An announcement emails everyone inside one request and stops partway; a retry duplicates notices
- [x] 🟠 **V1** The sign-in card is invisible until JavaScript runs (`login/page.tsx` starts at opacity 0; LCP 8 s on a slow phone)
- [x] 🟠 **V2** Pricing's heading and plans and Home's hero subtitle are hidden until JavaScript runs
- [x] 🟠 **V3** Top bar and dock change size on load and push admin pages down 50 to 105 px (layout shift 0.10 to 0.18)
- [x] 🟠 **V4** The celebration card pops in about 4 s after load (shift 0.12); reserve its space
- [x] 🟠 **V5** Every dock tap stacks 4 or 5 animations; `wave-in` keeps arrived content invisible for up to about 1 s
- [x] 🟠 **V6** Page arrival drifted to 340 ms with a whole-page blur and 10 px rise; documented is 200 ms, 6 px, no blur (`globals.css` ~1607)
- [x] 🟠 **V7** A preloaded page still flashes its skeleton for 100 to 390 ms
- [x] 🟠 **V8** Opening the command menu, bell or search takes 170 to 210 ms (550 to 1100 ms on a slow phone)
- [x] 🟠 **V9** 2 to 3.4 s single freeze at load on a slow phone (layout chunk, framer-motion in 59 files, glass measuring)  
  _Done: the notifications panel loads only when wanted; glass measuring and the load-time animation were cut in round one._
- [x] 🟠 **R4** Frequent jobs read or write the database even when idle; about 240 empty job rows a day
- [x] 🟠 **R5** Long daily jobs can pass Netlify's 30 s limit and leave no failure record
- [x] 🟠 **R6** Server actions hide unexpected errors ("Something went wrong", nothing reaches GlitchTip)
- [x] 🟠 **R7** `usePoll` keeps polling in hidden tabs (support threads every 2.5 to 3 s)
- [x] 🟠 **R8** One bad plan stops the whole bills job for the day; lapse failures are swallowed
- [x] 🟠 **R9** `AuditLog.targetId` has no index
- [x] 🟠 **R10** `AssistantEscalation.userId` has no index (read on every status poll)
- [x] 🟠 **R11** "Run now" keeps working after the response and can be killed midway, locking the button 10 minutes
- [x] 🟠 **P2** Server and browser disagree on page text (React #418) on Profile, Leaderboard, Lessons, Practice, parent child page, admin Data  
  _Done: the cause was Profile with reduced motion; 0 hydration errors on all pages at 390 and 1280 across time zones, locales, themes and reduced motion._
- [x] ⚪ **R12** Status fetched twice on every page change
- [x] ⚪ **R13** Attendance roster runs one roadmap lookup per student with no limit
- [x] ⚪ **R14** Rate limit, failed login and some setting marker rows are never purged
- [x] ⚪ **R15** Missing small indexes: `ClassBooking.discordChannelId`, `SupportMessage.identifier`, `JobRun.ranAt`
- [x] ⚪ **R16** The owner's attendance panel polls every 30 s even when closed
- [x] ⚪ **V10** framer-motion ignores reduced motion (no `MotionConfig reducedMotion="user"`)  
  _NOT A BUG: providers.tsx already wraps the app in MotionConfig reducedMotion="user"._
- [x] ⚪ **V11** Public Home runs animation loops forever (ScrollTrigger and Lenis) and the hero video plays off screen  
  _Done: no ScrollTrigger, Lenis sleeps when still and is off on touch, the video pauses off screen._
- [x] ⚪ **V12** Layout properties animated (sliding pill top/left/width/height with overshoot; sidebar width and padding)  
  _Done: the sidebar and the pill move by transform, no overshoot._
- [x] ⚪ **V13** Dock icon animations run 0.8 to 1.3 s per tap (owner decision, see Conflicts)  
  _Done: each tap animation is about 0.4 s, same shapes._

## Legal and privacy text

- [x] 🔴 **L1** Privacy page and Atom describe a cookie banner that does not exist; cookie list misses `bnp-scales-view` and the Discord cookie
- [x] 🔴 **L2** Children are told they can end a parent link any time; once accepted they cannot, and they lose more than the text says
- [x] 🔴 **L3** Terms say "Either side can end the link at any time" and never say what a linked child gives up
- [x] 🟠 **L4** Privacy still describes the retired "family bundle"
- [x] 🟠 **L5** Terms say credits cannot be bought and that money spent on credits is non-refundable
- [x] 🟠 **L6** Terms promise an exclusive one-on-one weekly time, untrue once seats are above 1
- [x] 🟠 **L7** "Last updated" dates not changed after real edits
- [x] 🟠 **L8** Turnstile and browser push services not listed; Atom's list leaves out Plivo
- [x] 🟠 **L9** Owner settings written into fixed public text ($55, 6 hour cutoff, 3 day trial, "$45 a class")
- [x] ⚪ **L10** Terms say "no refunds" but the studio can refund; add "the studio may refund at its discretion"
- [x] ⚪ **L11** Site footer has no contact email or business name (`SiteFooter.tsx`)

## Design and copy

### Looks broken
- [x] 🟠 **G1** Piano-keys progress reads as a barcode at small sizes (Lessons band, Roadmap, Streak, Parent, Tempo)
- [x] 🟠 **G2** Light theme: the sheet under a band has no surface, so its buttons float on white
- [x] ⚪ **G3** Light theme: the bottom of the hero turns muddy brown-grey
- [x] ⚪ **G4** Home mockup still shows the old orange design, and a phone lock screen covers its demo panels  
  _Done: all 12 screenshots retaken in the current design, blur placeholders regenerated._
- [x] ⚪ **G5** Home at 1280: headings read through the clear nav; the timeline cuts text at the left edge
- [x] ⚪ **G6** Command menu: square red focus outline in a rounded panel; panel so clear the hero shows through

### Inconsistent
- [x] ⚪ **G7** Two search field styles; auth pages mix field styles, button heights and "Sign in" vs "Log in"
- [x] ⚪ **G8** Student sidebar's active item is red, the admin's is grey
- [x] ⚪ **G9** Native selects and date pickers beside styled fields (Pause, Add person, Scholarships)
- [x] ⚪ **G10** Two empty-state styles; Title Case "Weekly Classes"; "1 Month" vs "3 month"
- [x] ⚪ **G11** Piano practice and Leaderboard use a narrower column than the announcement above
- [x] ⚪ **G12** Streak tile is a bar beside the Week tile's keys; Streak's "7" is not the `text-figure` counter
- [x] ⚪ **G13** At least 8 red accents on Home
- [x] ⚪ **G14** Roadmap titles do not line up when the lock label wraps

### Should not exist
- [x] ⚪ **G15** Roadmap subtitles repeating the title, and "Waiting for teacher" on all 7 locked cards
- [x] ⚪ **G16** The streak shown three or four times on Home
- [x] ⚪ **G17** "How it works" cards for signed-in people
- [x] ⚪ **G18** Overview's "to approve" line repeating Needs you right above it
- [x] ⚪ **G19** The top-bar attendance panel as a third place to mark attendance
- [x] ⚪ **G20** The window label on every admin class row
- [x] ⚪ **G21** The Notify switch inside Pause and Set up plan when the page already has one
- [x] ⚪ **G22** The "Link your Discord" card in the owner's alerts

### Copy and house rules
- [x] 🟠 **D1** "Family plan" still shown in about 15 places (now Group plan)
- [x] 🟠 **D4** PRODUCT.md is out of date (credits never expire, quiz unlocks, curriculum purchase, "2 credits per hour")
- [x] ⚪ **D5** Em dashes in copied third-party files (16)
- [x] ⚪ **D6** `aria-label` on a bare `p` or `span` (3 places)
- [x] ⚪ **D7** Amber used for warnings in 24 places
- [x] ⚪ **D8** Raw colour and size values instead of tokens (`AppSidebar.tsx:283`)
- [x] ⚪ **D9** DESIGN.md contradicts itself (wallpaper, Baloo 2, orange keys, shadows, amber; Elevate vs Apple Music)
- [x] ⚪ **D10** CLAUDE.md names things that no longer exist and says Next.js 14 / React 18 (app runs 15.5 / 19)
- [x] ⚪ **D11** Stale comment in `ScheduleClient.tsx:62-70` about the viewer's clock
- [x] ⚪ **D12** 17 files with no importer (dead code)
- [x] ⚪ **D13** Retired fifth-class wording still in the code

## Accessibility and page structure

- [x] ⚪ **P3** Every signed-in page has two `h1` headings (three on some admin pages)
- [x] ⚪ **P4** 10 to 18 tap targets under 24 px on public pages and Admin > People
- [x] ⚪ **P5** `/stageshow-preview` has no `h1`

## Checks and tooling

- [x] 🟠 **C1** One database test fails: `weeklyTimes.test.ts` "a window moves with everyone on it" (expected Dec 20, got Dec 13)
- [x] ⚪ **C2** `/stageshow-preview` is a public page in production
- [x] ⚪ **C3** `npm audit`: 3 moderate advisories (glob, minimatch, terser)  
  _Done: narrow overrides and updates; `npm audit` reports 0 issues._
- [x] ⚪ **C4** Lint: 13 warnings (`<img>`, 4 hook dependencies)
- [x] ⚪ **C5** Plan the Next.js 16 and Prisma 7 upgrade
- [x] ⚪ **P6** Make sure `ZELLE_HANDLE` is set in Netlify

## Needs the owner's decision (not bugs, logged)

- [x] Notices cannot be closed: add an end date instead?  
  _Done within the decision: announcements have a "Last day to show it" date._
- [x] Pay sheet opens by itself for a first payment and covers the hold deadline  
  _Done: its top line names the plan, the amount and until when the weekly time is held._
- [x] Shorten the Waterline dock icon animations (0.8 to 1.3 s)?  
  _Done: about 0.4 s._
- [x] Home's Leaderboard and Friends tiles break "tiles are actions only"  
  _Done: they are rows under "Studio" now, not tiles._
- [x] Notify defaults to off, so Close a day cancels a day's classes silently unless switched  
  _Done: Close a day, Cancel all and Move everyone default on._
- [x] No admin page titles: on a phone only the section bar says where you are  
  _Done: the phone line names section and page ("Classes · Schedule")._
- [x] Setup > System > Data is a third row of navigation in practice  
  _Done: its views are pills in System's own row; two rows of navigation._
- [x] The person page is 4,350 to 5,498 px by design (six open sections)  
  _Done: on a phone only the first two sections start open, and each choice is remembered._
- [x] The owner has two navigation systems on a phone (student dock and admin bar)  
  _Done: on an admin page the phone dock is the six admin sections._
- [x] Lenis smooth scrolling on public pages: keep it?  
  _Kept on computers, off on touch screens, and it sleeps when the page is still._

## Not checked yet

- [x] Pull to refresh  
  _Done: checked in the browser; the spinner shows and the data reloads._
- [ ] Sign-up to the end, Atom's real answers, sending email (need keys)  
  _PARTLY: sign-up to onboarding works in the browser with the captcha faked (Cloudflare is blocked here). Atom and real email need live keys._
- [ ] A short test with 3 to 5 real students

## Before this goes live

- [x] Set `OWNER_EMAIL` in Netlify (the hard-coded fallback is gone; without it every owner-only tool stays closed)  
  _Done another way (2026-12-11, the owner): the owner's address is the fallback again; the setting still wins when set._
- [ ] Set `ZELLE_HANDLE` and the Turnstile keys in Netlify (production now says loudly when they are missing)
- [ ] Give the live Thanksgiving announcement an end date, or turn it off
- [ ] Check Admin > Roadmaps has Scale 7
- [ ] Click through on a phone and a computer once the deploy preview is up (most screen fixes were checked by tests, not in a browser)
