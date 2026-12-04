# Full app redesign: the plan

Written 2026-11-30 against `main` at 094d292. Nothing in the app has changed yet except one new file,
`src/components/ui/apple-tahoe-liquid-glass-button.tsx` (the owner's liquid glass component, copied as published; no screen uses it).
This is a plan for the owner to approve. Building starts only after the open decisions at the end are answered.

## 1. The honest starting point

- **The app went neumorphic this morning** (CLAUDE.md, "Neumorphism", 2026-11-30): every glass layer and blur was removed and
  `CLAUDE.md` says not to bring glass back unless the owner asks. Bringing in a liquid glass component is that ask, so this plan
  treats it as a new direction, not a mistake. It still reverses a decision made today, so it is decision 1 below.
- **Glass on a black page refracts nothing.** Liquid glass bends whatever is painted behind it. On a flat `#000000` card there is
  nothing to bend, so the component falls back to a faint rim and reads as a dark grey pill. Glass only looks like glass when content
  (photos, scale art, the piano, a scrolling list) passes under it. That decides where it can go.
- **The component is heavy per instance.** Each glass element paints its displacement map pixel by pixel on the main thread
  (cached by size, capsules are sliced so pills are cheap). Ten or twenty on a screen is fine; every button in a 500 row admin table is
  not. Safari and Firefox get a frosted blur instead of refraction.
- **Most of the look is central.** `Card`, `CardKit`, `HeroBand`, `buttonVariants`, `input`, `Tabs`, `SlidingPill`, `Dialog` and the
  "Neumorphism" block at the end of `globals.css` carry nearly every surface, so a new material is a few files plus cleanup, not 47
  rewrites. 47 real screens exist (62 `page.tsx`, 15 only redirect).

## 2. The direction I recommend: "Stage"

Think of a concert stage: a dark room, the music is what is lit, and the only glass is the conductor's stand in front of it.

1. **Two layers, never mixed.** The CONTENT layer (cards, lists, forms, the piano, charts) is solid: the page colour one step lifted,
   a hairline edge, a soft shadow only to separate. The FLOATING layer (dock, top bar, sheets, menus, toasts, the one main action
   over art) is liquid glass. This is how Apple uses it: glass is for controls that float over content, never for the content.
   It also keeps the component's cost to a handful per screen.
2. **Neumorphic shadows go.** On pure black the top-left highlight is invisible and the shade has nowhere to fall, so cards read as
   flat blobs; in the light theme they read soft and dated. Replace with lifted surfaces and hairlines (one token change per theme).
3. **Give glass something to bend.** Each main screen gets one piece of real art under its floating layer: the scale's artwork on the
   scale page and Roadmap, the piano keys on Practice, the hero art on Home, the marketing photos. Glass stays off plain lists.
4. **Palette unchanged**: Space Black, Mellow White, Burnt Orange, 65 / 25 / 10. Glass gets `appearance` from the theme and a burnt
   orange `tint` only on the single main action. Orange stays the only accent and never a state.
5. **One signature moment only this product has**: the piano keyboard as the progress language. A scale unlocking lights its keys,
   a practice streak fills keys across the week, a class countdown runs down a short octave. Built once (`RoadmapKeys` already exists)
   and reused, not decoration on every card.
6. **Motion**: the component's press, squish and glow springs on the floating controls only; content stays still. Keyboard actions never
   animate (existing rule), reduced motion respected.

### What becomes glass, exactly

| Glass (floating layer) | Solid (content layer) |
|---|---|
| Phone dock and computer top bar (replace the neumorphic selector in `liquid-glass-navbar.tsx` with this component's material) | Every card, row, list, table, form field |
| Bottom sheets and dialogs (`Dialog`, `SlideOverPanel`, `PlanBillSheet`) | Admin tables and figures |
| Menus, `ActionMenu`, command menu, toasts | Settings groups |
| The one main button over art (Home hero, scale page, marketing hero, sign-in card button) | All other buttons (solid orange primary, quiet secondary) |
| Atom's launcher and window frame | Atom's messages |
| Sign-in and sign-up card, over a real photo again (decision 3) | Legal pages |

## 3. Page by page

Format: what the page is for, then what changes. "Shell" items come for free once phase 1 lands.

### Shell (every signed-in screen)
- **Dock / top bar**: glass pill with the component's material and press physics; current item a tinted glass capsule. Content scrolls
  visibly under it (the reason glass works here).
- **Sidebar (md and up)**: solid, quieter, no raised island; the current item a hairline pill.
- **Notices / BillBar**: solid cards, unchanged rules (cannot be closed, red bill).
- **Dialogs and sheets**: glass frame, solid inner content for readability.
- **Atom**: glass launcher and frame.

### Public
- **Home `/`**: the best place for glass. Full-bleed photo hero with a glass nav and a glass "Start" button; screenshot tabs inside a glass
  device frame; the rest solid. Keep every claim and price as written.
- **Pricing**: solid plan cards (keep `COLORED_TERMS`, rolling numbers), glass Just me / Group switch floating over them.
- **Classes**: solid form; PianoCat result stays.
- **Shop**: photo grid; glass category chips pinned over it as you scroll.
- **Terms / Privacy**: solid reading column, no photo backdrop.

### Auth and onboarding
- **Log in / Create account**: one real photo behind (decision 3), glass card, solid fields, one tinted glass button.
- **Forgot, reset, verify, locked, wrong account, unsubscribe**: same card on the plain page, no photo.
- **Onboarding**: full-screen steps, large solid option cards, glass Continue bar pinned at the bottom.

### Student
- **Home**: hero art (today's step on the roadmap keys) with the glass main action; rows stay solid hairline rows. Signature keys show
  the week's practice.
- **Lessons**: calendar and agenda solid; the picked time opens a glass sheet to confirm. Next class card shows the countdown octave.
- **Practice / Practice piano**: the keyboard is the hero, edge to edge; glass transport bar (play, tempo, metronome) floats over it.
- **Roadmap**: scale art cards solid and clear; glass filter / picker pill over the scroll.
- **Scale workspace**: the stage of the app. Instrument (piano or fretboard) large; outline in a solid side panel; a glass tool rail
  (key, chart, chords, quiz) floating over the instrument; quiz in a glass sheet; unlock lights the keys.
- **Streak, Leaderboard, Profile**: solid; the streak becomes a row of keys per week; podium stays.
- **Friends, Mail**: solid two-pane on computers, list then detail on phones.
- **Settings**: solid grouped list, the Membership plan cards as on Pricing.
- **About**: solid.

### Parent and billing
- **Parent / child view**: solid; child switcher a glass segmented control.
- **Plans (new plan form)**: solid steps; the price and Review live in a glass checkout bar pinned at the bottom (phones) or side (computers).
- **Payment history**: solid rows. **Receipt**: plain printable, no glass (it prints).

### Admin (all 9 pages and 3 detail pages)
- Content solid and dense; glass only on the phone section menu, sheets and menus. No glass in tables, ever (cost and legibility).
- Overview, Payments, Plans, People (+ person, + contact), Schedule, Lessons, Inbox (+ thread), Settings, System: follow
  `DESIGN.md` hierarchy and `docs/ADMIN-PATTERN.md` as they are; the visual change is the new solid surface and hairlines.

### Preview pages
- `/motion-preview`, `/stageshow-preview`: updated to the new material so they stay a true reference; not linked anywhere.

## 4. Order of work (small PRs, each rendered and checked per `docs/UI-AUDIT-RULE.md`)

| Phase | What | Why first |
|---|---|---|
| 0 | Tokens: solid lifted surfaces and hairlines replace `--neu-*`; a `Glass` wrapper around the new component that reads the theme, honours reduced motion and caps instances; remove the dead `GlassLens` / `LoginGlass` / `solidSurfaces` paths | Every later screen depends on it |
| 1 | Shell: dock, top bar, sidebar, Dialog, sheets, menus, toasts, Atom frame | Touches every page at once |
| 2 | Student core: Home, Scale workspace, Practice, Lessons, Roadmap, plus the signature keys | Where students spend their time |
| 3 | Money and family: Plans, history, receipt, Parent | Must stay exact; done carefully |
| 4 | Rest of student: Streak, Leaderboard, Profile, Friends, Mail, Settings, About | Mostly free after 0 and 1 |
| 5 | Auth and onboarding | First impression |
| 6 | Public site | Glass shines most here |
| 7 | Admin pass (density, hairlines, phone menu) | Least visual change, most screens |

Each phase: review rendered at 390 and 1280 (admin also 768), both themes, before touching it; fix; screenshots before and after;
`tsc`, lint, tests, build, axe; ledger rows in `docs/UI-AUDIT-LEDGER.md`; `CLAUDE.md` and `DESIGN.md` updated with the new rule in the
same PR. Merging to `main` puts it live (Netlify Production branch is still `main`), so each PR waits for the owner.

## 5. What I will not change on my own

Prices, plan names, billing words ("every 28 days"), money, sign-in, access and data rules, the owner's own marketing claims, ET times,
the nine admin pages, the one remaining "i" hint, Nunito and Baloo 2. A design reason to change any of these comes to the owner as a question.

## 6. Decisions (the owner, 2026-11-30)

1. **Direction: Stage.** Glass for the floating layer only, solid content, neumorphism retired.
2. **Themes: both together.** Every phase ships working in dark and light.
3. **Sign-in photo: yes.** A real photo behind Log in and Create account again, the glass card over it.
4. **Piano keys: yes.** The keyboard becomes the progress language (scale unlock, streak, class countdown).

Building starts with phase 0.

## 7. Progress

| Phase | State |
|---|---|
| 0, shared surfaces and the glass dock | Live 2026-11-30 ([#446](https://github.com/atomisop/BassNotePiano/pull/446)); see-through dialogs fixed in [#447](https://github.com/atomisop/BassNotePiano/pull/447). |
| 1, the floating layer | Dialog, command menu, action menus, profile menu, inbox and slide-over on glass. Toasts and Atom stay solid: toasts are drawn by a library, and Atom's animated border covers its whole window. |
| 2 to 7, in one PR | Piano keys as progress (Home week, Streak, every next class band, Roadmap steps, lesson complete, metronome beat); Home's hero button is glass on the art; the sign-in photo and glass card are back (always dark); the public nav is frosted glass on scroll; admin checked at 390, 768 and 1280. Left for later: a floating glass transport bar on Practice and a glass tool rail on the scale page (both need the screen restructured). |
| Elevate, the seven passes (2026-12-04) | Declutter, group, hover wins on the main buttons, the blurred studio wallpaper behind translucent panels, the admin Overview in numbered steps, labelled profile menu, phone search and quick actions in the command menu. Ledger: `docs/UI-AUDIT-LEDGER.md` "Elevate". |
