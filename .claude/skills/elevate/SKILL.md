---
name: elevate
description: Elevate a screen, an area or the whole Bass Note Piano app with the seven-pass design method (declutter, group, primary button win, frosted glass, order of work, labelled navigation, command palette), run in order, rendered and checked after every pass. Use when asked to "elevate", "use the elevate skill" or "make it premium the elevate way".
---

# Elevate

A design method in seven passes, taken from a reel the owner shared on 2026-12-04 (a dashboard improved in seven short prompts). The
rule the owner set: **no pass is skipped**. A pass that changes nothing on a screen still gets a ledger line saying why.

## How a pass runs (every pass, every screen)

1. **Look**: render the screen (`scripts/stage/shots.mjs`, 390 and 1280, admin also 768; dark `ink` and light `paper`).
2. **Ask the pass's one question** (below), and only that question.
3. **Change only what that pass covers.** Prefer a shared component or token over a one-screen fix.
4. **Look again**: screenshot after, `scripts/stage/axe.mjs` (WCAG 2.2 AA), and a line in `docs/UI-AUDIT-LEDGER.md`:
   `pass | screen | what changed, or "nothing: <reason>"`.

Run the passes in this order, each over the whole scope before the next starts. Cleaning comes before regrouping, regrouping before polish.

Scope for "the whole app": every real page (`find src/app -name page.tsx`, the redirect-only ones excluded), the shell (sidebar, top bar,
dock, notices), and the overlays (dialogs, menus, inbox, slide-overs, Atom, toasts).

## The seven passes

1. **Declutter.** Question: what here is decoration, not information? Remove glows, coloured shadows, gradients that carry no meaning,
   double borders, badges and icons that repeat what the text says.
2. **Group by relationship.** Question: do things that belong together sit together, and is there one focal point? Merge related facts
   into one card or section; split unrelated ones.
3. **The main button is a win.** Question: does the screen's one primary button say what the person gains? On hover (pointer devices)
   its label changes to the gain and its icon plays a short looping animation (`HoverWin`). Phones get the press animation only.
   Reduced motion: no animation. Money is always the exact figure. The accessible name stays the plain action.
4. **Frosted glass with the background showing through.** Question: does the surface let the room behind it show, softly? The app sits
   on a soft, pre-blurred wallpaper (`.app-wallpaper`) and content panels are translucent over it; floating pieces stay liquid glass
   (`Glass`, `GlassBacking`). Never blur behind each card: the wallpaper is blurred once, so phones stay smooth.
5. **Order of operations.** Question: in what order does the person do the jobs on this screen? Number the sections in that order and
   fold the ones used rarely into accordions (`StepSection`).
6. **Navigation: groups, labels, icons.** Question: is every menu grouped, every group labelled, every item given an icon? Sidebars,
   profile menu, Settings menu, admin phone menu, dock.
7. **Search into the command palette.** Question: is there a large search that is really general search? Make it the small
   "Search Ctrl K" trigger that opens the command menu with the page's quick actions. A field that filters the list under it stays.

## House rules that still win

`CLAUDE.md` and `DESIGN.md` decisions (palette, type, ET times, one orange, no em dashes, nine admin pages, money and access rules) win
over any pass. A conflict is written in the ledger, not forced.
