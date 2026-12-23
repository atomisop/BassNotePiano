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

The second and third lists (in the session of 2026-12-23) are smaller, screen-level points. Fixed so far in the `frictions` branch:

| # | Friction | Fix |
|---|---|---|
| 57 | A kid's profile Home pitches a class plan | A kid's profile says the parent sets up their classes and opens the roadmap instead. |
| 58 | A kid's profile shows the grown-up welcome tour | Kids' profiles are made with the tour and What's new already seen. |
| 88 | Atom's handoff does not say when a person answers | "usually the same day" before and after the handoff. |
| 94 | Scholarship codes are sent by hand | Making a code tells the student at once (bell and email) with the code and where to enter it. |
| 101 | "That didn't go through. Try again." says nothing more | Everywhere (126 places) it now says to try again in a moment and to message the studio if it keeps happening, which also brings up the app's "ask the studio" button. |
| 110, 112 | Empty Payment history and Mail | Already say what goes there and link onward (handled). |
| 117 | A dead plan link offers no way to reach the studio | An "Email the studio" button on every expired, canceled or unknown link. |
| 192 | The Zelle address can look like a stranger's | The pay sheet says it is Bass Note Piano's own Zelle. |
| 197 | A plan link asks for an account before showing the plan | Before sign-in it shows the plan, the price and the number of classes; names and class times still wait for sign-in. |

Checked and already handled in the app (no change needed):

| # | Friction | Why it is already handled |
|---|---|---|
| 71 | No single "what do I owe and when" view | Billing > Plans leads with the next bill: the amount, the date, and Pay (`MyPlanSummary`); the bill bar shows it on every screen when it is due. |
| 121 | The dock covers forms while the keyboard is open | The dock and floating buttons hide while the phone keyboard is open (`html[data-keyboard="open"] .kb-hide`). |
| 162 | A moved weekly time sends a notice per class | Moving a weekly time sends one notice for the whole move (`changeReservedSlot`). |
| 163 | No "I already paid" on a late bill | The bill's Pay button opens the payment sheet, where "I sent it" is the same step. |
| 165 | Family members sharing one email | Kids no longer need an email at all (add a kid by name, or a plan link). Two grown-ups still need two addresses. |
| 172 | A payment from a joint account in the partner's name | The BNP code in the note, or the exact amount alone, matches it whatever name the bank shows. |
| 180 | Rolling prices and screen readers | The price is in the page once as text for screen readers; the moving digits are hidden from them. |
| 184 | Segmented choices and the keyboard | The shared Tabs control moves with the arrow keys. |
| 189 | The captcha has no audio option | Cloudflare Turnstile is built to need no puzzle and has its own accessibility support. |

Everything else from 51 to 200 is open. The ones worth doing next, in order: 90 and 135 to 141 (fewer taps for the owner's daily jobs), 121 (the dock over forms with the keyboard open), 155 and 162 (one notice for one change, not one per class or person), 165 (family members sharing an email), 180 to 189 (accessibility).
