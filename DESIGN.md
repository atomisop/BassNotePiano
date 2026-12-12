# Design system, Bass Note Piano

The rules every screen follows. Tokens live in `src/app/globals.css` (the `@theme` block and the
"Design system" section) and `src/app/themes.css` (the per-theme ramps). Components read tokens,
never a raw hex, px size or font name.

```text
Feeling:  Apple Music (2026-12-04, the owner: "redesign the whole color of the app to apple music colors. UI too"): black or white,
          flat charcoal / soft grey panels, one Apple Music red, bold system type. Content flat, chrome floating glass.
Type:     Apple's system face everywhere (SF Pro Text and Display on Apple devices, the platform's system sans elsewhere; nothing is
          downloaded, `.type-system` in globals.css). Page titles bold with tight tracking (-0.024em), like the Music app's large titles.
          Six steps: caption 12 · small 13 · body 16 · title 20 · headline 24 · hero 28 to 44 (fluid), plus one big figure for counters.
          Weights: 400 text, 500 labels, 600 buttons, 700 titles. Tabular numbers everywhere in the app.
Colour:   Dark (default): page #000000, content #1C1C1E, menus and nested rows #2C2C2E, white text, grey labels #A1A1A8 / #98989F.
          Light: page #FFFFFF, content #F2F2F7, nested rows white, black text, grey labels #545458 / #636366.
          One accent, Apple Music red: fill #DE1F38 with a white label (4.8:1), red text #FF7A8A on dark and #C4102C on light (signal).
          It means "your next step" or "tap this": at most 3 per screen. Secondary buttons are Apple's grey fill (rgb 118 118 128 at
          16% dark, 12% light), never an outline. States: success (green), warning (yellow), danger (red, always with a word).
Shape:    soft. 8 small controls and chips · 12 buttons' boxes, fields and rows · 16 cards · 24 sheets.
          Buttons and filter chips are full pills. No other radius.
Depth:    "Stage" with Apple Music surfaces (2026-12-04). Two layers, never mixed.
          CONTENT (cards, rows, fields, tables) is flat: a filled panel with no edge and no shadow; a card inside a card is the
          next fill up, as in Apple's grouped lists. No photo behind the signed-in app. FLOATING (dock, top bar, sheets, menus, toasts, Atom, the
          one main button over art) is liquid glass through `Glass` (src/components/ui/Glass.tsx), at most 16 pieces live;
          `.stage-float` is its solid stand-in. Glass never goes on a card, a row or a table.
Progress: the piano keys (`KeysProgress`). An octave of white keys, one per step (a day, a lesson, a part of a scale), lit in the accent red
          when done (white on a coloured band). Black keys sit between them and never carry meaning. Prefer the keys to a bar or a
          ring for anything counted in steps; keep a bar for a continuous amount (minutes, a percentage).
```

## Type

| Token | Size | Use |
|---|---|---|
| `text-caption` | 12 / 1.35 | eyebrows (uppercase, `tracking-caps`), meta, counts, keycaps |
| `text-small` | 13 / 1.4 | labels, buttons, list rows, most UI text |
| `text-body` | 16 / 1.6 | reading text: lesson instructions, chat, descriptions |
| `text-title` | 20 / 1.3 | a card's or section's own heading |
| `text-headline` | 24 / 1.2 | the one big line on a feature card (Home's next step) |
| `text-hero` | 28 to 44 / 1.02 | the page title (Space Grotesk, bold, uppercase, tight), one per page |
| `text-figure` | 52 to 64 / 1 | a counter that is the point of the screen (the streak) |

Tiny count badges (the 9+ on the bell) keep 10px; nothing else sits off the scale.

Marketing pages may use larger display sizes for their hero only.

## Colour roles

Apple Music colours (2026-12-04, the owner; replaces the black / Mellow White / Burnt Orange palette of 2026-11-30). Values are the tokens
in `src/app/globals.css` and `src/app/themes.css`; those files win if this table drifts. The dark theme (id `ink`) is the default; the
light theme is id `paper` (labels "Dark" and "Light"). There is ONE accent, Apple Music red, and it means "the next thing to do": the
primary button, the current tab, progress the person is making. It is never a count.

| Role | Class | Light (`paper`) | Dark (`ink`) |
|---|---|---|---|
| Page | `bg-ground`, `bg-slate-950` | `#FFFFFF` | `#000000` |
| Surface (content) | `bg-neu-base` (flat, no edge) | `#F2F2F7` | `#1C1C1E` |
| Surface inside a surface, menus | `bg-neu-lift` | `#FFFFFF` | `#2C2C2E` |
| Grey fill (secondary buttons, wells) | `--card-shade` | rgb 118 118 128 / 12% | rgb 118 118 128 / 16% |
| Floating (glass) | `Glass`, or `.stage-float` | frosted glass | frosted glass |
| Text | `text-slate-50` | `#000000` | `#FFFFFF` |
| Secondary text | `text-slate-300` / `text-slate-400` | `#3A3A3C` / `#48484A` | `#D1D1D6` / `#AEAEB2` |
| Labels and meta | `text-slate-500` (never below `slate-600` for text) | `#545458` | `#A1A1A8` |
| Accent fill | `bg-signal` + `text-signal-ink` | `#DE1F38` + white | the same |
| Accent text | `text-signal-fg` | `#C4102C` | `#FF7A8A` |
| Warning ("check this") | `text-yellow-300` | `#854D0E` | `#FDE047` |
| Danger (late, failed) | `text-red-400`, `bg-red-500` + white | `#B32318`, `#C2321F` | `#F87171`, `#DC2626` |
| Success | `text-emerald-400` | `#1F7A45` | `#4ADE80` |

`amber-*` is the accent's own ramp, so it reads as red: do not use it for warnings in new code; use `yellow-*`.

Rules that follow from the red:

- **The label on a red fill is white** (`text-signal-ink`, 4.8:1). The fill is #DE1F38, a breath deeper than Apple's #FA2D48, which
  carries a white label at only 3.8:1.
- **Red text is `text-signal-fg`**, never the fill itself.
- **Danger is also a red**, so a danger state always carries a word ("Late", "Failed") and never appears as a lone red mark.
- The roadmap artwork gradients (`ROADMAP_ARTWORKS`, the "album art" of the app), the drawn piano keys and fretboard, photos and logo files
  keep their own colours.

Checked with axe-core (WCAG 2.2 AA) on 17 screens, both themes, 390px and 1280px: 0 findings (2026-12-04).

## Times

Every class time a person reads is the studio's Eastern time with the zone written ("Sat, Nov 28, 4:00 PM ET"), on every screen, for
students, parents and the studio alike (the owner, 2026-11-28; one class once read as three different times). Use `formatDateTime` /
`formatEtShort` / `formatEtDateTime` (`src/lib/classScheduleLabels.ts`); never format a class time with the browser's own zone.

## Shape

| Token | Value | Classes that land on it |
|---|---|---|
| small | 8px | `rounded`, `rounded-sm`, `rounded-md` |
| control | 12px | `rounded-lg`, `rounded-xl`, `rounded-control` |
| card | 16px | `rounded-2xl`, `rounded-card` |
| sheet | 24px | `rounded-3xl`, `rounded-sheet` |
| pill | full | `rounded-full`: buttons, chips, avatars, the dock |

## Hierarchy (2026-11-10, owner: whole app; replaces "Quiet cards")

The owner's complaint: "everything looks similar and I can't focus on anything." Every screen now passes the squint test: blur your eyes and one
thing per card, and one thing per screen, still stands out. The rules come from Nielsen Norman Group (visual hierarchy, cards), Refactoring UI
("Hierarchy is everything", "labels are a last resort") and the Laws of UX (Von Restorff, Hick, proximity, common region).

1. **One focal point per card.** Exactly one element is loud: the name, or the one figure that matters (money, a date, a count). It is `text-title`
   (or `text-headline` for a figure that is the point) in `text-slate-50`, semibold. A distinct item only stands out when nothing else does.
2. **Three sizes, three tones.** Inside a card: title 20, body 16, small 13 (caption 12 for labels). Tones: `slate-50` for what you read,
   `slate-400` for supporting text, `slate-500` for labels and meta. Never more.
3. **Emphasize by de-emphasizing.** Quiet the neighbours instead of making the important thing louder. Labels are a last resort: a date, an amount,
   an email speaks for itself. When a label is needed it sits UNDER its value, `text-caption text-slate-500`, and the value is `text-body
   font-medium text-slate-100` (`Fact`), one step below the card's title so it never competes with it. Never a label above a value at the
   same size.
4. **Group by proximity and common region.** Related facts sit together (`Facts`), a hairline separates the parts of a card (head, facts, actions),
   and the space between groups is bigger than the space inside one.
5. **Status: one, top right, and only when it is news.** `StatusDot` with a word. Healthy states (Active, Paid) get no badge on a list already
   filtered to them. Problems carry colour AND a word: red for late or failed, yellow for "check this". A problem the owner must act on is a
   `Callout` strip, at most one per card.
6. **Actions: one primary, a few quiet, the rest in More.** At most one filled accent (red) button per card (the thing to do next). One or two quiet
   (`secondary`) buttons beside it. Everything else, and anything destructive (Ban, Cancel plan, Delete), goes in the card's **More** menu
   (`ActionMenu`), destructive last and in red, always behind a confirm. A card with only one destructive action may show it as quiet red text
   at the far left of the foot, away from the everyday buttons. Fewer choices, faster decisions (Hick). Actions sit in the card's foot
   (`CardFoot`), under a hairline, right-aligned.
7. **Links look like links only inside sentences.** A name that opens a page is a row with a chevron, or the whole card is the link. No underlined
   lists of names.
8. **Similar things are rows, not boxes.** People, payments, plans in a long list read faster as rows (name left, the one figure or status right,
   one meta line) than as a pile of equal cards. Boxes are for things that differ.
9. **Show a few, fold the rest.** Three to five items, then "Show N more". Rare details go behind a disclosure.
10. **One hero per screen.** The page's main thing is top left and biggest; everything else is visibly smaller. No ALL CAPS chips for plain facts
    (a role is a word in the meta line, not a shouting badge).

Shared pieces (`src/components/ui/CardKit.tsx`): `CardHead` (eyebrow, title, subtitle, status), `Facts` + `Fact` (value over label), `Meta`
(one quiet line joined with " · "), `Callout` (the one problem), `CardFoot` (the actions). Use them; do not rebuild them per screen.

## Band, sheet and tiles (2026-11-11, owner: whole app)

The look every main screen shares, learned from a super-app redesign the owner liked: less on the screen, the main thing first, the rest
one tap away.

1. **One band per screen** (`HeroBand`, `src/components/ui/HeroBand.tsx`): the clean highlight card (see "Clean") carrying the screen's ONE fact
   (the next class, the amount due, the streak, the count waiting). A figure is `text-hero`; its label is the small line over it. Never
   two bands on a screen, and never a band on a form, a dialog or a detail page that is mostly a list of settings.
2. **A sheet over the band's edge** holds that fact's controls: one primary button, one or two quiet ones, the rest in More.
3. **Tiles for what people do next** (`ActionTiles`): two to four soft cards with a cream icon, a bold name and one quiet line, and only
   for ACTIONS on that page (Book a class, Weekly time, Invite a friend). A tile that only links to another page the sidebar or dock
   already reaches (Leaderboard, Streak, Friends, Settings, Payment history) is not a tile (the owner, 2026-11-28). More than four choices
   is a list, not tiles.

4. **Do it again**: where a person repeats something (book the same time, pay the same bill, message the same person), offer the repeat
   as one tap near the top, built from what they last did.
5. **Filter inside the search**: a list with categories gets one search field with a scope chip or icon pills, not a second row of tabs.
6. **Quiet cards under it**: `rounded-card bg-neu-base`, flat (no edge, no shadow, see Depth); rows with hairlines for lists (`Hierarchy` 8).
7. Both themes, 390px and 320px wide, nothing under the dock (`pb-32`), menus never clipped by a rounded parent.

## Higgsfield (2026-12-12, owner: "Full app UI language = higgsfield ... Do it with my red black and white and gray")

The whole signed-in app speaks higgsfield.ai's interface language, measured from their own CSS, in the studio's own colours (red,
black, white and grey; no lime). Where an older section here disagrees (Apple Music type and surfaces, iOS controls), this one wins.
The rules live in the last block of `globals.css` ("Higgsfield") and in the `[data-surface="app"]` token blocks.

1. **Surfaces.** Dark: a cool near-black page `#131416`, panels `#1C1E21`, nested and floating panels `#23262A`, each with a thin
   white edge at 8%. Light: a `#F4F4F5` page with white panels and a thin black edge at 8%. No shade under content.
2. **Accent.** The studio red only: `#DE1F38` fill with a white label, `--signal-fg` for red text. The one highlight card is a soft
   red tint with a faint red edge (`.clean-highlight`).
3. **Buttons.** 12px rounded rectangles, not pills. The main button carries a darker red lip along its foot (`hf-primary`) and sinks
   onto it while held, as Higgsfield's Generate button does; secondary buttons are a faint fill with the thin edge (`hf-secondary`).
   Circles (avatars, round icon buttons) stay circles.
4. **Corners.** 12px for buttons, chips, fields, rows and nav items; 16px for cards; 20px for sheets.
5. **Type.** Inter for all text; Space Grotesk, bold, uppercase and tight (-0.035em), for page titles (`h1`) and hero figures
   (`.font-hero`). Both are self-hosted through `@fontsource-variable`, so nothing comes from a font service.
6. **Controls.** Tab rows and segmented controls are a faint track with the chosen chip one surface up and a thin edge.

## Clean (2026-12-11, owner: "study the See it work section ... implement that cleanliness all over my app")

The home page's "See it work" demos (`src/components/marketing/SeeItWork.tsx`, the Stageshow scenes) are the reference for every screen.
Where an older line here disagrees (a band's "colored sky over piano keys", "rows with hairlines"), this wins.

1. **The highlight is a tint, not a picture.** The one big thing on a screen (Home's hero, every `HeroBand`, the current scale card) is a
   flat soft red card (`.clean-highlight`: 20% red over the content fill in the dark theme, 9% over white in the light theme), text in
   the theme's own colours, the small label above the title in red. No gradient, no veil, no decorative keyboard, no glass button on it:
   its button is the ordinary solid main button.
2. **Rows are separate.** A list of a few rows (`HomeRows`, `ActionTiles`) is separate rounded rows (12px) with an 8px gap, each 56px
   tall: a 36px rounded-square icon (8px corners), the name bold, one quiet line. Not one card with hairlines, not tall tiles.
3. **No outlines for state.** A current or chosen item is the tint, not a coloured ring; a notice (the bill reminder) is a tint with no
   border.
4. **Status is a small pill** (`Badge`): a short word, quiet grey for ordinary, green for done, red for what needs you.
5. Progress keys (`KeysProgress`) stay: they carry meaning. Pictures that are content (scale artwork) stay.
6. **iOS controls (2026-12-11, owner: "clean like iOS apps").** A row of tabs or a pill switch is an iOS segmented control (`TAB_TRACK`
   and `tabItem` in `tabStyles.ts`, classes `.seg-track` / `.seg-on`): a grey track, the chosen segment on a lighter capsule (white in the
   light theme), its text in the text colour, never red. A section's tab row (`AdminSectionTabs`) underlines the chosen tab in the text
   colour; the sidebar marks the current page with a grey fill. Red is for the one main action and for what needs you.
7. **Selection is a fill.** A chosen chip, time, answer or card is `bg-signal/16` (or `.clean-highlight` for a card), never a ring or a
   border; only keyboard focus draws a ring.
8. **Empty states have no box** (`EmptyState`, `AdminEmptyState`): a grey icon in a soft circle, a bold line and one quiet sentence on
   the page itself, like iOS's "content unavailable" view. Boxes for a confirmation, warning or error are a tint (red, yellow or grey at
   about 10%), with no border.
9. **Practice is red.** A practiced day (`StreakDots`, the Streak heatmap) is a solid red dot or square and a day not practiced a plain
   grey one, as in the streak demo (this replaces the 2026-11-28 "practiced is the text colour" rule).
10. Secondary buttons are the grey fill (`variant: "secondary"`), never an outlined ghost button. Fields keep their edge (3:1 contrast).
11. **Every list is separate rows.** A list written as one card split by hairlines (`divide-y` on a `rounded-card` or `glass-surface`) is
    drawn by one rule at the end of globals.css as separate 12px rows with an 8px gap; a new list can use the same classes and gets it.
12. **Large titles are iOS size**: `text-hero` tops out at 34px (iOS's large title). A status is a small grey pill (`StatusDot`, `Badge`).
    Row icons are a grey square (`HomeRow`, `ActionTiles`); red is kept for the screen's one highlight and its one main button.
13. **One row of tabs per screen.** A second choice (where from, status) is a small "Show" menu beside it (`AdminFilterTabs`
    `desktop="compact"`, `prefix`), never a second segmented row or a line of extra links. A segmented row never wraps and never holds
    icons only.
14. A highlight band (`HeroBand`) is one tint card: its buttons sit inside the tint, not on a grey sheet under it.

## Buttons (2026-12-11, owner: "one UI design language ... buttons the way they are meant to be based on laws and rules")

One flat iOS set, all in `buttonVariants` (`src/components/ui/button.tsx`). Never hand-build a pill button; pass a `className` for size or width only, never for colour.

| Variant | Role | Look |
| --- | --- | --- |
| `primary` (`default`) | The one main action of a screen or sheet | Solid red, white label |
| `secondary` (`paper`, `outline`, `glass`) | Every other action | Grey fill, theme text |
| `ghost` | Quiet actions in rows and toolbars | No fill until hover |
| `destructive` | Delete, remove, cancel something real | Red tint, red text |
| `danger` | The final step of a confirmed destructive action | Solid red |
| `link` | An action inside text | Red text, underline on hover |

The rules, and the law behind each:
1. **One primary per screen or sheet** (Von Restorff, Hick): the eye lands on one thing; everything else is secondary or ghost. The one standing exception is the bill notice's Pay button (the owner's decision of 2026-12-11): it is a notice about money owed, not the page's own action, so a screen with a bill notice may show it beside the page's primary. A card inside a settings list does not get its own primary: its action is secondary.
2. **Labels start with a verb and say the result** ("Add credits", "Record payment", "Remove access"), never "OK", "Confirm" or "Submit". "Save", "Done" and "Next" stay, as the platform's own words (Jakob).
3. **Every target is at least 44px on touch** (Fitts): every button carries `tap`; heights are 36, 40 or 48px.
4. **Press answers at once** (Doherty): 70% opacity while held, 150ms; an action that waits shows its own pending label and is disabled until it ends.
5. **Destructive is quiet and guarded**: a red tint, never the primary, and always a confirm step or an undo.
6. **Icon-only buttons have a name**: `aria-label` (and a title on a computer).
7. **Disabled is 40% opacity** and takes no taps.

## Spacing

4-point grid. Inside a card 16 (phone) / 20 (computer); between cards 12 / 16; between page sections 32 / 48.

## Motion

150 to 200 ms for hover and press, 240 ms for things entering, the iOS curve (`ease-ios`). Reduced motion gets none.
Revamp tokens (globals.css): `--ease-move` ease-in-out for things already on screen, `--dur-menu` 180 ms (exit 80%), `--stagger` 30 ms,
`--press-scale` 0.97, `--pop-scale` 0.95, `--knob-stretch` 1.12. No bounce on everyday UI; springs only for the dock and drag release.
Shared pieces: `pop` (popovers, menus, tooltips), `stagger-item` / `StaggerList`, `knob-stretch` (Switch), `IconSwap`, `SuccessPulse`,
`MaskReveal`, `SharedLayout` (layoutId), `useRubberBand`, `useArc`. Screens reuse these; they are not rebuilt by hand.

## Elevate (2026-12-04, owner: whole app, `.claude/skills/elevate/SKILL.md`)

1. **The main button is a win.** A screen's one primary button carries `HoverWin` (and the class `win-host`): on hover the label becomes
   what the person gains and the icon loops once more. The plain action stays the accessible name; money is the exact figure.
2. **The room shows through** (retired 2026-12-04). The studio photo wallpaper was removed with the Apple Music look: the signed-in
   app sits on the plain page colour and content panels are flat fills (see Depth). Never add a blur behind a single card.
3. **Order of work.** A screen with several jobs numbers them in the order they are done (`StepSection`); rare ones start folded. Its
   heading holds text only, never a link or button.
4. **Search is the command menu.** A general search is the small trigger that opens it, with the page's quick actions first. A field that
   filters the list under it stays a field.
