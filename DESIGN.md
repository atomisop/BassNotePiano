# Bass Note Piano design guide

The owner chose black with Claude orange for this edition, 17 December 2026. Use these decisions for new work. Older design experiments in the archive and dated paragraphs in the engineering notes are historical.

## Start at the piano

A student should be able to look away at a real instrument, look back, and find the next note. A teacher should be able to open a lesson between calls and immediately see the next student or decision. Judge a screen by how quickly each can get back to the instrument.

- On the public site, let the original film show the room and let a visitor play something. Keep a visible pause control. Serve a still for reduced motion or data saving. Keep the familiar login form and its return destination.
- Inside the school, preserve the current section, the name of the task and a way back. Student navigation starts with Home, Roadmap, Practice and Lessons. Secondary pages live under More on small screens. The studio has its own navigation.
- Show the next action first. The student at home can return to the current scale, active assignment or scheduled class. The teacher needs the agenda and decisions waiting for review.
- Keep the current key, instrument and exercise in sight during practice. Let a student hear an example without recording a score. If a note is wrong, explain which one to try. The student chooses whether to share an attempt.
- Preserve progress through resizing, opening a worksheet, switching tabs, returning from an assignment and reconnecting. Show an empty state only after a successful load with no results.

## Identity

Use the variables in [themes.css](src/app/themes.css), [identity.css](src/app/identity.css) and [globals.css](src/app/globals.css). Brand colors are shown here for reference. In components, read the variables so both modes keep their contrast.

| Role | Ink | Paper | Token |
| --- | --- | --- | --- |
| Page | #0A0A0A | #F7F6F3 | `--ground` |
| Content | #181817 | #FFFFFF | `--neu-base` |
| Primary text | #FAF9F6 | #1A1715 | `--c-s-50` |
| Secondary text | #B3B0AB | #524D48 | `--c-s-400` |
| Primary action | #D97757 | #D97757 | `--signal` |
| Label on orange | #1A0E0A | #1A0E0A | `--signal-ink` |
| Text accent | #F29776 | #993B1C | `--signal-fg` |
| Focus | #EF9B7B | #A13E20 | `--focus-color` |

Keep orange for the action, the active note, a completed practice day or the current destination. Use green for success, yellow for a warning and red for a failed or destructive action. Back up color with a word, mark or icon. Read instrument diagrams in both themes.

Use locally served Inter Variable, a single sentence-case page title and tabular figures for money, time and scores. Use the shared type scale. Titles have tighter spacing and heavier weight. Body copy uses natural line breaks. Give Ethiopian terms and accidentals room.

The studio film, the BNP mark, the instrument stills, notation and real keyboard or fretboard are the visual vocabulary. A musical diagram must be playable. Use real interval data for a scale. Never imply that an illustration depicts a real instructor, a school facility or a student.

## Structure and controls

1. Name the page and keep its most important result or action close. At phone width a visible title in the bar can carry the page name with an accessible heading in the main content.
2. Group similar work into a list. Give the row a clear name and a short status. Move detailed controls into a disclosure, editor or separate step. Use one level of tabs. Put secondary filters beside the list they affect.
3. Reserve a highlighted band for a single fact such as the next lesson or amount due. In forms and settings the fields come first. Leave space between tasks. Avoid cards inside cards.
4. Reuse `PageLayouts`, `CardKit`, `Tabs`, `ActionMenu`, `BackLink` and `buttonVariants`. Use primary for the main action, secondary or ghost for quieter choices, destructive for removal and danger for a final destructive confirmation. The bill notice can have its own Pay action.
5. Use a 4 px spacing scale. Allow about 16 px inside phone panels and 20 px on desktop, with 32 to 48 px between major sections. Use shared control, card and sheet radii. Reserve full rounding for avatars, small statuses and public calls to action.
6. Keep routine actions near the thumb on mobile. Aim for 44 px touch targets. Preserve space for the bottom navigation and safe areas. Check sticky controls with the last field in focus.
7. Give form fields visible labels. Preserve edits on recoverable errors. Show what is saving and prevent double submission. Restore focus and the scroll position after closing an editor. Explain disabled actions where the user can fix the cause.
8. Group Studio settings by Classes, Students and Studio. Search all labels and descriptions. A direct switch is appropriate for a reversible preference. Payments, messages, access and public visibility require deliberate review. Keep the server check at the mutation.
9. Use motion to acknowledge an action, usually 150 to 200 ms. Honor reduced motion, preserve keyboard focus, label icon buttons and allow all interactions without hover. Never hide the name of a control behind a tooltip.

## Voice and facts

- Name the thing the student will do. Use “Play the phrase”, “Repeat this part” or “Send to teacher”. After a missed note, name the expected pitch. For an empty class list, say whether times are full or failed to load.
- Respect the owner's preference for no em dashes in project copy or comments. Avoid promotional filler, fake results, invented quotes, invented people and unsupported promises.
- Write every class time in the studio’s Eastern time with the zone, for students, parents and staff. Reuse `formatDateTime`, `formatEtShort` and `formatEtDateTime` from [classScheduleLabels](src/lib/classScheduleLabels.ts).
- Read the actual price, group size, credits, cancellation window and trial policy from the same configuration the server uses. Show the payment period, amount due and total cost. A class with multiple seats may be shared.
- Keep instructor details private until the owner publishes them. Keep private lesson files, contact information and student performance out of public screenshots and examples.

## Review a change

Walk through an actual task at 320, 390, tablet and desktop widths. Repeat in Paper and Ink, with the keyboard and with reduced motion. Check the signed-out visitor, student and owner paths where relevant. Include the empty, busy, error and saved states. Confirm the back action, browser reload and direct entry from a saved link. Test the software with a real instrument and student before making claims about learning outcomes.

The [school comparison](docs/MUSIC-SCHOOLS.md) records the source research. On this PC the Golden skill has nine reference studies, twenty review checks and a browser layout probe. Keep source references separate from original Bass Note artwork and copy.
