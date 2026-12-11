# Prompts for a full UI revamp, skill by skill

Paste these into Claude Code one at a time, in order. Each prompt names the
skills to LOAD with the Skill tool, because a session told only to "follow"
a skill tends to skim it. Each one ends with a stop point, so you see
results before the next step starts.

Every prompt assumes the same base rules. Prompt 0 sets them once. Paste it
again at the start of any new session.

---

## Prompt 0: the base rules (paste first, every session)

```
We are revamping Bass Note Piano's UI. Before anything else, read CLAUDE.md,
PRODUCT.md, DESIGN.md and docs/UI-AUDIT-RULE.md. They are law.

Rules for every step that follows:
- Load every skill I name with the Skill tool, one by one. Reading a skill's
  name and guessing is not running it. Log each skill in
  docs/UI-AUDIT-LEDGER.md as "run" or "N/A: <reason>".
- Judge screens RENDERED (Playwright, seeded local database), never from
  code alone: 390px and 1280px, admin also 768px, spot checks at 320px, both
  themes (ink dark, paper light), and loading, empty, filled, long and error
  states.
- The owner's dated decisions win over any skill: the Apple Music look
  (system font, #000 / #1C1C1E dark, white / #F2F2F7 light, red accent
  #DE1F38), the liquid glass dock and top bar, Eastern times labelled ET,
  nine admin pages, no new "i" hints. If a skill disagrees, log "conflicts
  with owner decision, not changed".
- Look and behaviour of the interface only. Never change payment, sign-in,
  booking or access logic. Tokens from DESIGN.md only, icons only from
  appIcons, no em dashes.
- Before and after screenshots for every fix, saved under docs/revamp/shots/.
- Gates before any commit: tsc --noEmit, next lint, npm test, npm run build,
  axe-core on changed screens.
- Commit per area on the assigned branch. Do not merge.

Reply "ready" with the list of skills you can see in this session, and mark
any skill from docs/UI-AUDIT-RULE.md that is not installed.
```

---

## Prompt 1: ground rules and the design language

```
Load these skills with the Skill tool, in this order:
uxkin:no-ui-slop, ui-ux-behaves:ui-ux, design-skills:design-systems,
design:design-system, intuitive-software-design:product-mental-model,
website-design:web-design-system, vectorlab-ux-skills:typography,
vectorlab-ux-skills:spacing, vectorlab-ux-skills:colour-palette.

Then audit DESIGN.md and globals.css against what they teach: the type
scale, spacing steps, corners, colour roles in both themes, surfaces,
buttons and icon sizes. List drift (hard-coded px or colours, tokens that
say one thing and look another, old palette left over).

Write docs/revamp/LANGUAGE.md: the design language on one page, plus the
changes you propose to the tokens, each with the skill that asked for it.
Show me screenshots of a sample card, button set and form in both themes.
Stop and wait for my "go".
```

---

## Prompt 2: review every screen (no fixing yet)

```
Load these skills with the Skill tool:
ui-design-review:ui-review, ui-ux-behaves:review, design:design-critique,
design-skills:design-critique, intuitive-software-design:intuitive-software-design,
vectorlab-ux-skills:ux-audit, ux-ui-audit:ux-ui-audit,
audit-suite:make-interfaces-feel-better, audit-suite:web-design-guidelines.

Build the coverage list from docs/UI-AUDIT-RULE.md (every public page,
every signed-in page, every admin page, every overlay: dock, top bar,
sidebar, menus, dialogs, sheets, toasts, Atom, banners). Review each screen
rendered with every skill above. Write the findings into
docs/UI-AUDIT-LEDGER.md: screen, width, skill, finding, Must / Should /
Nice, and the fix you propose. Most important first.

Do not fix anything yet. When the ledger is written, give me the top 15
findings across the app and stop.
```

---

## Prompt 3: the student area

```
Load these skills with the Skill tool:
dashboard-design:dashboard-review, intuitive-software-design:user-task-walkthrough,
intuitive-software-design:decision-support-design, ui-ux-behaves:walkthrough,
ui-ux-behaves:ui-ux-active, ui-ux-behaves:ui-ux-form, ui-ux-behaves:ui-ux-date,
vectorlab-ux-skills:page-patterns, vectorlab-ux-skills:empty-states,
vectorlab-ux-skills:loaders, design-skills:design-elevation.

Walk these tasks as a new student, step by step: sign up, finish onboarding,
open the first lesson, book a class, start a plan and pay, check practice.
Then revamp Home, Roadmap, the lesson player, Lessons, Practice, Billing and
Settings, one screen at a time, fixing the ledger rows for each screen in
order. Before and after shots for every screen. Commit per screen. Stop
after every 3 screens and show me the shots.
```

---

## Prompt 4: the admin console

```
Load these skills with the Skill tool:
dashboard-design:dashboard-layout, dashboard-design:dashboard-review,
dashboard-design:data-display, dashboard-design:chart, dataviz,
intuitive-software-design:multi-role-workflow, ui-ux-behaves:ui-ux-table,
ui-ux-behaves:ui-ux-tabs, ui-ux-behaves:ui-ux-chart,
vectorlab-ux-skills:surfaces, vectorlab-ux-skills:icon-buttons.

Revamp the nine admin pages section by section (Overview, Billing, People,
Classes, Inbox, Setup), at 390px, 768px and 1280px. Every number, table and
chart gets the right form for its question. One primary button per card,
the rest in a More menu. Keep the six-section menu and nine pages. Fix the
ledger rows for each page in order. Before and after shots. Commit per
section and stop after each section.
```

---

## Prompt 5: forms, dialogs, errors and words

```
Load these skills with the Skill tool:
ui-ux-behaves:ui-ux-dialog, ui-ux-behaves:ui-ux-passive,
vectorlab-ux-skills:forms, vectorlab-ux-skills:labels,
vectorlab-ux-skills:defaults, vectorlab-ux-skills:verbs,
vectorlab-ux-skills:errors, vectorlab-ux-skills:keyboard,
design:ux-copy, design-skills:ux-writing, ui-ux-behaves:copy-check,
copywriting-kit:copy-diagnose, copywriting-kit:copy-edit.

Go through every form, dialog, sheet, toast, error and empty state in the
app. Visible labels on every field, verb-first buttons (no OK, Submit or
Proceed), errors that never blame and always offer a way out, focus trapped
in dialogs and returned on close, sensible defaults. Change words only where
the meaning stays the same. Log each fix in the ledger. Show me a before and
after table of every changed sentence and stop.
```

---

## Prompt 6: motion and feel

```
Load these skills with the Skill tool:
audit-suite:web-animation-design, audit-suite:emil-design-engineering,
design-skills:interaction-design, vectorlab-ux-skills:motion,
vectorlab-ux-skills:transitions, vectorlab-ux-skills:reduced-motion.

Also read docs/ANIMATION-PROMPT.md.

Review every motion in the app: page arrival, dock, sheets, menus, toasts,
pull to refresh, the piano key progress, rolling numbers, button presses
and hovers. Only transform and opacity move, durations come from tokens,
reduced motion is honoured, keyboard actions never animate. Fix what is off
and record a short screen recording or frame strip for each changed motion.
Stop and show me.
```

---

## Prompt 7: the public pages

```
Load these skills with the Skill tool:
website-design:web-review, website-design:landing-page,
copywriting-kit:landing-page-copy, copywriting-kit:brand-voice,
copywriting-kit:copy-proof-check, frontend-design:frontend-design,
seo-aeo-geo-ultimate:seo-page, seo-aeo-geo-ultimate:seo-technical,
seo-aeo-geo-ultimate:seo-schema.

Revamp Home, Classes, Pricing, Shop, Terms and Privacy. Keep PRODUCT.md's
voice and every price exactly as the app computes it. Check every claim on
the page against the code (copy-proof-check). Fix the titles, descriptions,
headings and structured data the SEO skills flag. Before and after shots at
390px and 1280px. Stop and show me.
```

---

## Prompt 8: screen sizes, accessibility and speed

```
Load these skills with the Skill tool:
responsive-check:responsive-check, vectorlab-ux-skills:viewports,
design:accessibility-review, design-skills:accessibility-audit,
audit-suite:audit-as-a11y-eng, audit-suite:audit-as-perf-eng,
audit-suite:vercel-react-best-practices, cloudflare:web-perf.

Screenshot every screen at 320, 390, 768, 1024 and 1280px and list layout
problems (overflow, clipped text, controls under the dock or notch). Run
axe-core (WCAG 2.2 AA) on every screen in both themes. Measure load and
interaction speed on Home, Roadmap, the lesson player and the admin
Overview. Fix in order of harm and log each fix in the ledger. Stop and
show me the before and after numbers.
```

---

## Prompt 9: the final premium pass

```
Load these skills with the Skill tool:
elevate (the project's own skill in .claude/skills/elevate),
ui-design-review:ui-compare, ui-design-review:ui-polish,
vectorlab-ux-skills:anti-slop, intuitive-software-design:purpose-first-redesign,
audit-suite:full-audit.

Run elevate's seven passes over the whole app again. Compare Home, Lessons,
Billing and the admin Overview with how the best real products solve the
same thing (ui-compare). Name the weakest thing left on each screen and fix
it (ui-polish). Then run audit-suite:full-audit on the whole revamp and
write its report to docs/revamp/FINAL-AUDIT.md. Give me a summary: what
changed, screens before and after, ledger rows still open, and anything
that needs my decision.
```

---

## Tips

- One prompt per session works best. Paste Prompt 0 first each time.
- If a session says it "applied" a skill without loading it, reply:
  "Load it with the Skill tool and redo that step."
- Skills installed only on your own computer do not reach cloud sessions.
  To use them in the cloud, commit them into `.claude/skills/` first.
