# Friction list (2026-12-23)

Fifty places where a student, a parent or the owner does extra work, waits, or has to work something out alone. Each one is marked:

- **Fixed:** changed in the `frictions` branch (with plan links #472 and account switching #473 under it).
- **Handled:** the app already deals with it; the note says how.
- **Owner's call:** a business rule. The code is not changed without the owner deciding, and the note gives the small change that would do it.

## Signing up and the first visit

| # | Friction | Status |
|---|---|---|
| 1 | Popups pile up on a first visit (tour, What's new, Add to Home, banners) | **Fixed.** Finishing the first tour also marks What's new read, so a new account gets one popup, not two in a row. Banners already wait for both. |
| 2 | The setup wizard comes after paying | **Fixed** for plan links: accepting sets the account up (with a free username), so the app opens straight away. |
| 3 | Everyone must invent a username | **Fixed.** The wizard fills in the first free name made from theirs; they can change it. |
| 4 | Confirm password blocks pasting and password managers | **Fixed.** Both password boxes take paste and autofill (`new-password`). |
| 5 | The 6-digit code can land in spam | **Fixed.** The confirm screen says to look in Spam or Promotions; Resend and the studio email were already there. |
| 6 | The captcha can fail to load | **Handled.** It says so in plain words with "try again" and switches the button off (TurnstileWidget). |
| 7 | "Name as on your bank" worries people whose parent pays | **Fixed.** The wizard now says the payment code links any payer's payment to them. |
| 8 | The trial is only 3 lessons | **Owner's call.** `TRIAL_LESSON_COUNT` and the `trial.days` setting. |
| 9 | The phone number is asked for in several places | **Fixed** in part: banners now show once a day (see #41). The sign-up form never asks for it. |

## Choosing a plan

| # | Friction | Status |
|---|---|---|
| 10 | "3 Months" is really 3 bills of 28 days | **Fixed.** Plan cards lead with the classes: "12 weekly classes · 3 payments, 84 days". |
| 11 | Group, Parent mode and Family sound alike | **Fixed.** The plan form has three choices, Just me, Me and others, and My kids, with one line saying who each is for. |
| 12 | A group needs every member's account and their yes within 7 days | **Handled.** Plan links send the invitations and the payer's link starts the plan once they say yes. The yes stays (consent). |
| 13 | Parent mode needs each kid's own email | **Fixed.** Add a kid by name in Parent mode (no email), or the owner's plan link does it. |
| 14 | The scholarship link only shows on 6 Months | **Fixed.** On the other lengths a link says it is for the 6 Month plan and switches to it. |
| 15 | A time can be gone by the time the person pays | **Handled.** The waitlist and "Tell me when it opens"; plan links check again when accepted. |
| 16 | "Price changed, start again" | **Handled.** It only happens when the owner changes a price mid-checkout; the screen reloads the new price. |
| 17 | No self-serve "continue" when a plan finishes | **Fixed.** Billing > Plans opens with the finished plan's length and weekly time chosen; the new plan keeps that time and starts where the paid days end. |
| 18 | Three unpaid starts a week is the limit | **Owner's call.** An abuse guard (`MAX_UNPAID_STARTS_PER_WEEK`). |

## Paying

| # | Friction | Status |
|---|---|---|
| 19 | Zelle only, by hand | **Owner's call.** A card processor is a business and fees decision. |
| 20 | The BNP code must be in the note | **Handled.** Without it the exact amount alone still matches (`payments.matchByAmount`), and a typo of the code is matched too. |
| 21 | No instant confirmation | **Handled** as far as Zelle allows: bank emails clear payments automatically within minutes when forwarding works. |
| 22 | The exact amount (.99) must be sent | **Handled.** The sheet says "Send exactly this amount" with a Copy button. |
| 23 | Only the payer can pay a group bill | **Handled.** Members are told "nothing for you to pay"; the payer gets the button. |
| 24 | Late payment locks the account | **Owner's call.** `payments.lapseAfterDays`; the locked page opens a chat with the studio. |
| 25 | No reminder before the trial ends | **Handled.** Trial-ending notices (trialNotices.ts). |

## Classes and credits

| # | Friction | Status |
|---|---|---|
| 26 | Credits from canceled classes expire with the cycle | **Fixed** for every class the studio cancels (one class, all upcoming, a closed day): its credit moves to one that never expires. A class the student skips keeps the usual rule (owner's call). |
| 27 | Nothing books the makeup | **Fixed.** The cancellation notice says the credit does not expire and has a "Book a makeup" button; a kept credit may book a class beyond the weekly one. |
| 28 | Times are Eastern only | **Fixed.** Eastern stays the official time; the weekly time picker adds "That is Saturday 7:00 PM your time" for anyone in another zone. |
| 29 | One extra credit class a week for subscribers | **Fixed** for makeups (kept credits). Otherwise the owner's rule. |
| 30 | The 24-hour cancel cutoff | **Owner's call.** `cancel.cutoffHours`. |
| 31 | Kids cannot change their own schedule | **Handled** by design; the parent can switch into the kid's profile or use Parent mode. |
| 32 | The waitlist offers one person at a time, 24 hours apart | **Owner's call** (fairness). |

## Live classes (Discord)

| # | Friction | Status |
|---|---|---|
| 33 | Every student needs Discord | **Owner's call.** Classes run on Discord. Join links and "Send Discord steps" already help. |
| 34 | Kids with no email and Discord | **Handled** by kid profiles: the parent opens the kid's profile and connects Discord there. One Discord account links to one app account, so the kid needs a Discord account of their own (not the parent's, if the parent already linked theirs). |
| 35 | Leaving the app for Discord | **Owner's call**, same as #33. |

## Learning and practice

| # | Friction | Status |
|---|---|---|
| 36 | Each scale waits for the teacher and 7 days | **Owner's call.** The teacher can release a scale early (Release anyway). |
| 37 | Daily practice and streak pressure | **Owner's call.** Reminders can be turned off per person in Settings. |
| 38 | Trial students see locked lessons | **Owner's call**, tied to #8. |

## Notices

| # | Friction | Status |
|---|---|---|
| 39 | Notices are split across bell, Mail, email, push, banners | **Handled.** The bell shows Mail rows too; kids' class notices now also reach their parent. |
| 40 | Push on iPhone needs Add to Home Screen | **Handled** (Apple's rule); Settings shows the steps. |
| 41 | Banners up to four times a day | **Fixed.** Once a day, from 8am on the viewer's clock. |

## Accounts

| # | Friction | Status |
|---|---|---|
| 42 | Child accounts cannot change email or password | **Handled** by design (parent control). The parent can now give a no-email kid their own login. |
| 43 | Kids' friendships wait for the parent | **Handled** by design (safety). |
| 44 | Leaving a kid's profile needs the parent's password or code | **Handled** by design (safety, security review). |

## The owner's side

| # | Friction | Status |
|---|---|---|
| 45 | Approving payments and matching bank emails by hand | **Handled** mostly: forwarded bank emails approve on their own; only the unclear ones wait. |
| 46 | Making up studio cancellations takes three steps per student | **Fixed** (#26, #27): the credit stays and the student books the makeup themselves. |
| 47 | Money tools are spread across many pages | **Handled** in part: plan links put a whole new plan on one screen. A wider admin regroup is its own job. |
| 48 | The Gmail forwarding script is pasted by hand | **Owner's call** (Google Apps Script lives outside the app); the watchdog emails when it goes quiet. |
| 49 | Notify student defaults to off | **Owner's call** (decided 2026-10-31; `useNotifyStudent`). |
| 50 | Every merge goes live and costs Netlify credits | **Owner's call:** set Netlify's Production branch to `release` (docs/RELEASES.md). |

## Items 51 to 200 (the second and third lists)

Every item has a row. 60 fixed in the `frictions` branch, 50 already handled in the app (where is named), 40 the owner's call (an earlier decision, a policy or a structure the owner set, left as it is), 0 still open.

| # | Friction | Status | Notes |
|---|---|---|---|
| 51 | Two navigation systems on phones | Owner's call | The dock and profile menu split is an owner decision (CLAUDE.md "Top bar by screen size", "Back buttons and the dock"). |
| 52 | Practice and Leaderboard have no dock tab | Owner's call | Same decision. Leaderboard is one row from Friends. |
| 53 | Parent mode not in the dock | Owner's call | CLAUDE.md: Parent mode is in the sidebar and profile menu, "never the dock". |
| 54 | Shortcuts only in a hidden sheet | Already handled | The command menu (Cmd-K, and the phone search icon) lists "Keyboard shortcuts" (`CommandMenu.tsx`). |
| 55 | Back goes to wherever you were | Owner's call | `BackLink` uses the real previous page on purpose (CLAUDE.md "Back buttons"). |
| 56 | Design changed many times | Owner's call | Not a code fix: a design pass across older screens is a design decision for the owner. |
| 57 | Kid profile Home pitches a plan | Fixed | `gettingStartedStep` `managedBy`: "Your classes are on the way". |
| 58 | Kid profile shows the adult tour | Fixed | Kid profiles are made with the tour and What's new seen (`kidLogin.ts`, `planOffers.ts`). |
| 59 | Locked scales show no when or why | Already handled | `lockedScale.ts` says the rule, what is left and the earliest date. |
| 60 | No offline lesson download | Owner's call | Lesson files are served by the app, watermarked and never cached on purpose (CLAUDE.md "Lesson files"). |
| 61 | Checklist rule not spelled out | Already handled | Same locked page: "still has lessons, practice or the quiz to finish". |
| 62 | No quiz practice mode | Fixed | "Practice round (not recorded)" next to Start the assessment: graded by the server, nothing saved. |
| 63 | Metronome only inside the scale page | Fixed | Practice links to the metronome on its own page (`/practice/metronome`). |
| 64 | Extra class and weekly time are separate flows | Owner's call | The Lessons screen's split (weekly class vs extra sessions) follows the plan rules (one class a week, extras booked one at a time, Terms); merging them is a product decision. |
| 65 | Extra sessions a separate tab | Owner's call | Same: extra classes are booked and paid one at a time by the Terms; credits already pay for them when there are some. |
| 66 | Calendar shows weeks, not my next classes | Already handled | Lessons has a "Your classes" list (`ScheduleClient.tsx`, `LessonsHub.tsx`). |
| 67 | Move one class vs move the weekly time look alike | Fixed | The weekly time button reads "Change every week", one class reads "Move this week". |
| 68 | No "I'll be late" button | Fixed | "I'm running late" on the next class (2 hours before to 30 minutes in) alerts the studio, 3 a day (tested). |
| 69 | Calendar alert fixed at 15 minutes | Fixed | Settings > calendar link: choose no alert, 5, 15, 30 or 60 minutes (tested). |
| 70 | Reminders do not say Discord or in person | Already handled | `class-reminders.ts` says which, with a Join on Discord button. |
| 71 | No single "what do I owe" view | Already handled | Billing > Plans leads with the next bill (`MyPlanSummary`); the bill bar shows it everywhere when due. The plan summary now also lists later bill dates (#193). |
| 72 | No receipt for a sent payment | Owner's call | Receipts exist only for verified payments on purpose (CLAUDE.md "Payment receipts"). |
| 73 | Group payer cannot see each share | Already handled | The plan form shows each person's share when they differ (`NewPlanForm` `sharesCents`). |
| 74 | Pause refusal reason only after trying | Fixed | The pause card shows the server's own refusal (`pauseBlockedReason`) instead of the controls, before anyone tries. |
| 75 | Plan length change refusal not shown ahead | Already handled | The switch preview already says when you have paid as many bills as the new length asks for; an open bill is still only said on trying. |
| 76 | No referral progress | Fixed | The invite card says how many friends still need to start a 3 or 6 Month plan and pay. |
| 77 | Friend search needs the exact username | Owner's call | Searching by name would list strangers' accounts; a privacy decision. |
| 78 | "Ask to book together" promises a booking | Fixed | Renamed "Add as a friend to book together"; sent state reads "Friend request sent". |
| 79 | Leaderboard leaves kids out silently | Already handled | The leaderboard says linked accounts are never shown. |
| 80 | Friends practicing but no way to talk | Owner's call | Student messages were removed by the owner. |
| 81 | Settings is one long page | Owner's call | Settings as one Account choice with groups was the owner's layout (CLAUDE.md, 2026-11-10). |
| 82 | Email change needs a password a Google account lacks | Fixed | Its own message: add a password with Forgot password first, and why. |
| 83 | Google users not told they have no password | Already handled | Settings and the password change say so (`NO_PASSWORD_MESSAGE`). |
| 84 | Cannot sign out just one device | Already handled | `signOutDeviceAction` signs out one device from the list. |
| 85 | Data download is all-or-nothing | Owner's call | A product choice; the export is complete on purpose. |
| 86 | Deletion blockers shown only at the end | Already handled | `accountDeletionBlocker` runs at the first step, before any code is sent. |
| 87 | Atom knows nothing about the account | Owner's call | What Atom may read is a privacy decision (`PrivacyContent.tsx`). |
| 88 | Handoff does not say when a person answers | Owner's call | A reply time is the studio's promise to make. The first round's "usually the same day" was removed. |
| 89 | No search in Atom history | Fixed | A search box over the saved Atom conversations in Settings. |
| 90 | Phone admin is many taps deep | Owner's call | Six sections and nine pages is the owner's admin structure (CLAUDE.md "Repo shape", "never add a tenth page"). |
| 91 | No single today screen for money and classes | Owner's call | Same structure; the Overview already opens with Needs you, today's classes and money. |
| 92 | Approve, book, message in three places | Already handled | The student page does all three (`?do=` links, CLAUDE.md "Student page does everything"). |
| 93 | Unmatched emails need Find the student by hand | Already handled | The list suggests the likely sender by code and amount before any typing (`UnmatchedEmailList`). |
| 94 | Scholarship codes sent by hand | Fixed | Making a code can send it to the student ("Send the code to the student" switch, off by default). |
| 95 | No reminder to follow up class form entries | Fixed | Needs you lists class form entries from the last 2 weeks with no account yet. |
| 96 | No bulk actions on People | Fixed | People > Select > "Give a makeup class" (owner only, audited, with its own Notify switch). |
| 97 | Activity log shows codes for unlabelled actions | Fixed | Every audited action now has a label (checked by script; the two kid profile actions added). |
| 98 | Similar-named switches with little explanation | Fixed | Each admin setting shows its first help sentence under its name. |
| 99 | Credit fixes need a developer | Already handled | Add credits on the student page takes a reason and never expires (`creditAdjustments.ts`); Credit expiry edits expiry. |
| 100 | No staging site running | Owner's call | Needs a Netlify site and `SMOKE_BASE_URL`; not a code change. |
| 101 | "That didn't go through" says nothing more | Fixed | Student screens say to try again in a moment and to message the studio; admin screens keep "Try again in a moment." |
| 102 | "Something changed at the same moment" | Fixed | Says what clashed and that a retry uses the latest. |
| 103 | "Refresh and try again" | Fixed | Through `knownOrReported` the screen is refreshed for them and the message says so. |
| 104 | Expired sign-up code not resent | Fixed | The verify screen sends a new code by itself. |
| 105 | "Too many tries" without a time | Fixed | Every rate limit says how long to wait (`withWait`, tested). |
| 106 | No account: no invite to sign up | Already handled | `AccountCheckLine` offers `InviteToRegisterButton`. |
| 107 | Rejected payment: what next | Already handled | The notice gives the reason and a Resubmit button. |
| 108 | Chat does not know which booking | Fixed | The support case from a refused skip names the class. |
| 109 | Empty Lessons page has no time picker | Fixed | The weekly time row's button goes to choosing a plan when there is none (it opened an empty picker before). |
| 110 | Empty Payment history | Already handled | Says what appears there and links to plans. |
| 111 | Empty Friends page | Fixed | Says what friends are for. |
| 112 | Empty Mail looks broken | Already handled | Says what lands there. |
| 113 | Kid profile empty screens say pay | Fixed | Home is fixed (#57); Lessons already shows "controlled by your parent". |
| 114 | Forms typed offline are lost | Fixed | The offline pill says what was typed stays on the page, so don't reload (reloading offline is what lost it). |
| 115 | 500 page has no way back | Fixed | Error screens offer Go back. |
| 116 | Dead email link says not found | Fixed | Not-found offers Go back and says where receipts and notices live. |
| 117 | Expired plan link: no button | Fixed | "Email the studio" on every dead plan link. |
| 118 | Wrong-account means sign out | Fixed | Accounts remembered on the device switch in one tap there. |
| 119 | Atom unavailable: no reply time | Owner's call | Same as #88. |
| 120 | Failed avatar upload: no reason | Fixed | Names an unreadable format or an expired link; size and type were already said. |
| 121 | Dock covers forms with the keyboard open | Already handled | `.kb-hide` while the keyboard is open. |
| 122 | Native date pickers differ by phone | Owner's call | Native pickers are chosen for phones on purpose. |
| 123 | Long names cut off | Fixed | Names wrap to two lines in the main admin lists (People, contacts, Today, attendance, staff, the side summary). |
| 124 | Rolling prices jumpy on slow phones | Owner's call | The rolling digits are an owner design decision (CLAUDE.md "Rolling numbers"); they run on the compositor. |
| 125 | Pull to refresh fires by accident | Fixed | A firmer pull (72px), and only from a page already resting at the top. |
| 126 | Swipe back conflicts with sideways rows | Fixed | Swipe back ignores touches that start on a sideways-scrolling row. |
| 127 | Admin cards: key figure not first | Already handled | Cards put the value first and the label under it (`Fact`, DESIGN.md "Hierarchy"); values now wrap instead of being cut. |
| 128 | Profile menu long on phones | Owner's call | The phone-only items live in the profile menu by the owner's top bar decision (CLAUDE.md "Top bar by screen size"). |
| 129 | "i" hints hard to tap | Owner's call | Only Atom's privacy notice is left, a legal disclosure (CLAUDE.md). |
| 130 | Small Remove links | Fixed | The extra-class basket's Remove is a real touch target; the plan form's remove buttons were already 44px. |
| 131 | Two columns squeezed at 768px | Fixed | Checked at 768px: pages are one column; the cut "Last active" value now wraps (Fact values wrap). |
| 132 | Landscape phones short | Fixed | Short landscape phones get an icons-only, lower dock (checked at 667x375); at 844x390 the computer layout already applies. |
| 133 | Atom button over content | Fixed | Where the pill floats (pages with no top bar), the page gets room under its last line (checked in the browser). |
| 134 | Scroll line looks like loading | Owner's call | A design decision (CLAUDE.md "Scrolling"). |
| 135 | People list mixes kinds | Owner's call | People as one list with pills was the owner's merge (CLAUDE.md, 2026-11-10). |
| 136 | Person sections collapsed on phone | Already handled | Each section remembers its open state on the device; links open what they need (`personSections.ts`). |
| 137 | Advanced items beside everyday ones | Already handled | Rare owner tools sit under "Advanced" in the Plan menu (CLAUDE.md "Admin navigation pattern"). |
| 138 | Refund does not say which classes | Fixed | "Also cancel" lists the dates. |
| 139 | Money check has no fix all | Owner's call | One by one on purpose: each fix re-checks the money first. |
| 140 | Schedule has five views | Owner's call | Schedule's views are the owner's admin structure (CLAUDE.md "Repo shape"). |
| 141 | Attendance separate from Today | Already handled | Today has a "Still to mark" group marked in place. |
| 142 | Close a day asks for a reason every time | Fixed | Remembers the last reason on the device. |
| 143 | Windows edited as one block | Owner's call | Weekly windows with seats per window is the scheduling model (CLAUDE.md "Seats per slot"); one-off hours exist for single times. |
| 144 | Seats per window, not per hour | Owner's call | A data model decision (CLAUDE.md "Seats per slot"). |
| 145 | Lesson reordering not obvious | Already handled | Lessons drag to reorder ("Drag to reorder"). |
| 146 | Announcements cannot be scheduled | Fixed | "Send on" schedules an announcement for 8am ET on a later day (migration, watchdog job, tested). |
| 147 | Sent page lacks texts and pushes | Already handled | Pushes are copies of bell notices, which the Sent page lists; the app sends no texts except sign-in codes. |
| 148 | Email and chat threads look alike | Fixed | Every support inbox row says Chat or Email. |
| 149 | Staff has no roles | Owner's call | A permissions design for the owner. |
| 150 | Insights need 3 people | Owner's call | `MIN_SAMPLE` is deliberate, so a check never speaks about one person. |
| 151 | Job names look like code | Fixed | Every job has a plain name (the two missing ones added). |
| 152 | No list of who is on the old price | Fixed | Admin > Pricing lists running solo plans whose price differs from today's for their length. |
| 153 | Claimed scholarship cannot be edited | Owner's call | Deliberate: editing never touches a running plan (CLAUDE.md "Scholarships"). |
| 154 | Alerts button and bell both count | Fixed | The studio alerts panel says it holds jobs for the studio, and that notices to you are in the bell. |
| 155 | Several notices for one change | Fixed | A kid's copy is not sent back to the parent who made the change (tested); a group refund already sends the payer one notice. |
| 156 | Receipt and approved notice look like duplicates | Already handled | Approval sends the receipt instead of the plain email (CLAUDE.md "Payment receipts"). |
| 157 | Generic email subjects | Fixed | Notice email subjects end with the day sent ("Your class is tomorrow · Dec 23"). |
| 158 | Reminders lack the Discord link | Already handled | Join on Discord button on every online reminder. |
| 159 | Unsubscribe category names unknown | Already handled | The link carries its category and the page names it in plain words; nothing to choose. |
| 160 | Welcome email before the trial | Already handled | The welcome email is sent at email confirmation, the same moment the trial starts. |
| 161 | Mail vs bell has no visible rule | Fixed | The bell says under its tabs what goes in Notifications and what goes in Mail. |
| 162 | A weekly time move sends a notice per class | Already handled | One notice for the whole move. |
| 163 | No "I already paid" | Already handled | Pay opens the sheet where "I sent it" is the step. |
| 164 | Notices never say who | Owner's call | "The studio" is the owner's voice. |
| 165 | Family members sharing one email | Already handled | Kids need no email at all now; two grown-ups still need two. |
| 166 | A kid turning 18 | Already handled | The parent gives the kid their own sign-in (`KidLoginCard`). |
| 167 | Email change loses invites | Fixed | Open plan links follow the new email. Parent and friend asks to a new address are claimed on confirmation already. |
| 168 | Reminders in the wrong local time | Owner's call | Class times are ET everywhere (owner decision). |
| 169 | Daylight saving shifts for students abroad | Owner's call | Same. |
| 170 | Kids on different plan lengths | Owner's call | A group has one term; a billing design question. |
| 171 | Siblings with the same first name | Already handled | Payment names are matched against the payer, not the kids. |
| 172 | Joint account in a partner's name | Already handled | The BNP code or the exact amount matches it. |
| 173 | Two bills paid at once | Owner's call | Matching one payment to two bills is a money-matching rule; Mark paid on each bill covers it today. |
| 174 | Cancel and restart hits the hoarding limit | Already handled | The limit is 3 unpaid starts in 7 days; one restart does not reach it. |
| 175 | Two admins approving at once | Fixed | The second approval succeeds instead of erroring. |
| 176 | Admin-deleted kid leaves a stale bill | Already handled | Admins cannot delete accounts; a person cannot delete theirs while a plan runs. |
| 177 | Google account then email sign-up | Fixed | Says to log in with password, a code or Google, with a Log in link. |
| 178 | A banned parent's kids | Owner's call | What happens to the kids' plans and profiles is the owner's call. |
| 179 | Plan link after an email change | Fixed | Open links move to the new email. |
| 180 | Rolling numbers and screen readers | Already handled | The price is text once for screen readers; the digits are hidden from them. |
| 181 | Admin dots with no text | Already handled | Waiting dots carry labels ("3 waiting"). |
| 182 | Kid profile line not a landmark | Fixed | A labelled region. |
| 183 | Focus after the payment sheet | Already handled | `useDialogFocus` returns focus to the opener. |
| 184 | Segmented controls and arrow keys | Already handled | The shared Tabs control moves with the arrow keys. |
| 185 | Icon buttons rely on title | Already handled | A script found none left in the admin. |
| 186 | Reduced motion | Already handled | The dock and page motion stop under reduced motion (globals.css, the navbar). |
| 187 | Grey hint contrast | Already handled | Measured in the app: grey hint text is 6.4:1 to 8.4:1 on page and panel in both themes (minimum 4.5:1). |
| 188 | Errors below the button | Fixed | Sign-up shows each problem under its field and moves focus there; other forms keep the message at the submit row with role=alert. |
| 189 | Captcha has no audio option | Already handled | Turnstile needs no puzzle and has its own accessibility support. |
| 190 | Terms with no short summary | Fixed | Three rules above the agree box, from the Terms. |
| 191 | No refund policy before paying | Fixed | Same summary: payments are not refunded, a class canceled in time gives its credit back. |
| 192 | Zelle address looks like a stranger's | Fixed | The pay sheet says it is the studio's own Zelle. |
| 193 | No calendar of bill dates | Fixed | The plan summary lists the bills still to come. |
| 194 | "Covered by your scholarship" until when | Already handled | A claimed scholarship has no end date, so there is none to show. |
| 195 | Which teacher | Owner's call | Not a code change while there is one teacher. |
| 196 | No visible studio contact | Already handled | The public footer shows the studio email. |
| 197 | Plan link asks for an account first | Fixed | The plan, price and classes show before sign-in. |
| 198 | Kids' data rules not rereadable | Already handled | The Terms have a Parent mode section. |
| 199 | Privacy page long | Owner's call | Legal text; the owner's. |
| 200 | No "what's new for me" | Already handled | The bell's Notifications tab is the personal list of changes to the student's own plan and classes. |

Found while checking in the browser and fixed: the student welcome tour opened over admin pages for a new admin; the People list and
Sent page showed a kid profile's placeholder address; Send reset code would have emailed a kid profile's address that goes nowhere.

**Decided 2026-12-23 (the owner):** the 40 items marked "Owner's call" stay as they are. Each follows an earlier decision recorded in
CLAUDE.md or DESIGN.md; change one only if the owner asks.
