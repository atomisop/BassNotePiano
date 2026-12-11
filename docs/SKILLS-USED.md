# Skills used to build Bass Note Piano

Bass Note Piano is a Next.js 14 web app for live piano, guitar and bass
classes. It has a course player, class booking, billing, an AI assistant
and an admin console. Claude Code built it over many sessions. This list
comes from the project's own records: the UI audit ledger, the audit rule,
the design system file, the redesign plans and the engineering notes.

Most of the app (payments, booking, sign-in, the AI assistant, the admin
tools) was ordinary coding with no skill attached. The skills below were
used mainly for design, UI and UX audits, and reviews.

"N/A" means a skill was considered for an audit and skipped on purpose,
with a reason written down.

## Design and UI/UX skills (used in the UI audits)

The project's rule is that every UI audit runs all of these over the whole
app, rendered in a browser at phone and computer widths, in both themes.

- **ui-design-review**: `ui-review` / `review`, `compare`, `polish`
- **ui-ux-behaves**: `review`, `audit`, `walkthrough`, `copy-check`,
  `ui-ux`, `ui-ux-table`, `ui-ux-dialog`, `ui-ux-chart`
- **dashboard-design**: `dashboard-review` / `review`, `build`, `chart`,
  `data-display`
- **intuitive-software-design**: the main skill, `decision-support-design`,
  `user-task-walkthrough`, `purpose-first-redesign`,
  `product-mental-model`, `multi-role-workflow`,
  `connected-experience-design` (`behavioral-evaluation` N/A)
- **design-skills**: `accessibility-audit`, `design-critique`,
  `interaction-design`, `design-systems`, `design-elevation`, `ux-writing`
  (`ux-research`, `journey-mapping`, `ux-strategy`, `design-ops` N/A)
- **design**: `accessibility-review`, `design-critique`, `design-system`,
  `ux-copy` (`design-handoff`, `user-research`, `research-synthesis` N/A)
- **vectorlab-ux-skills**: `ux-audit`, `anti-slop`, `colour-palette`,
  `surfaces`, `reduced-motion`
- **ux-ui-audit**: `ux-ui-audit`
- **uxkin**: `no-ui-slop`
- **website-design**: `web-review` / `review-page`, `landing-page`,
  `design-system`
- **copywriting-kit**: `copy-diagnose`, `copy-edit`, `brand-voice`
- **frontend-design**

## charles-skills (https://github.com/LemonFace0309/charles-skills)

A public, third-party collection. It was read from a clone, not installed.

- `charles-color-analysis` (used to check the colour palette and contrast)
- `charles-design-laws`
- `charles-unslop`
- `charles-polish`
- `charles-ux-animation`
- `charles-unreasonable-craft`
- `charles-app-audit`
- `charles-design-tips`

## The project's own skill

- **elevate**: a seven-pass design method written for this app
  (declutter, group, make the main button a win, let the room show
  through, order of work, labelled navigation, search in the command
  menu). It was run over the whole app.

## Component sources and design tools

- **21st.dev**: the most used source for components. Examples are the
  password strength bar, the credit badge button, the liquid glass login
  card and the spinner idea for pull to refresh.
- **superdesign**: used during the redesign.

## Engineering and process skills

- **superpowers**: `executing-plans`, `subagent-driven-development`
- **security-review**: run before every push that touched sign-in, money
  or user data
- **simplify**
- **Trail of Bits skills**: `insecure-defaults`, `differential-review`,
  `sharp-edges` (for the security audits)
- **webapp-testing**

## Installed but never used

Many more skills were installed and never used. Two reasons:

1. Skills installed only on the owner's own computer (in
   `~/.claude/skills`) do not reach Claude Code's cloud sessions, where
   this app was built. That includes most of the addyosmani, vercel-labs,
   mattpocock and Trail of Bits collections.
2. Some audits loaded a few skills and only "applied the rest as
   criteria" instead of running each one.

Skills that were available in the cloud sessions and never recorded as
used:

- **audit-suite**: `full-audit`, the ten `audit-as-*` lenses,
  `make-interfaces-feel-better`, `emil-design-engineering`,
  `web-animation-design`, `web-design-guidelines`,
  `vercel-react-best-practices`
- **vectorlab-ux-skills**: `spacing`, `typography`, `viewports`,
  `page-patterns`, `forms`, `keyboard`, `icon-buttons`, `defaults`,
  `verbs`, `errors`, `labels`, `loaders`, `empty-states`, `motion`,
  `transitions`
- **ui-ux-behaves**: `ui-ux-form`, `ui-ux-active`, `ui-ux-passive`,
  `ui-ux-date`, `ui-ux-tabs`
- **dashboard-design**: `dashboard-layout`
- **copywriting-kit**: `landing-page-copy`, `copy-proof-check`
- **responsive-check**
- **seo-aeo-geo-ultimate** (all of it)
- **cloudflare**: `turnstile-spin`, `web-perf`
- **code-review**, **dataviz**, **image-generation**

**Tip:** to make a cloud session use a skill, commit it into the repo's
`.claude/skills/` folder (or install it with the environment's setup
script), and tell the session to load each skill with the Skill tool. A
session told only to "follow" a skill tends to skim it.
