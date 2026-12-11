# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Students learning Ethiopian piano, guitar, and bass, ranging from complete
beginners (no prior music theory) to people who already play by rote but
want to actually understand the scales. One sole teacher and admin runs the
whole operation solo.

## Product Purpose

Teaches the six kiñit (Ethiopian pentatonic-family) scale groups, plus a
foundational stage (diatonic/chromatic scales, the seven modes) before any
kiñit-specific material, as one connected system rather than a library of
song-specific tabs. Success is a student who can play a kiñit scale and its
native chords correctly in any of the twelve keys, not just reproduce one
memorized piece.

## Positioning

"A spelling engine, not a song library." Most Ethiopian music resources hand
a transcription of one specific piece; learning it only lets you play that
one song, in that one key. This teaches the underlying scale grammar, so a
student can play anything in the tradition, in any key, transpose for a
singer, or jam, rather than being stuck re-learning shapes song by song.
Backed by a real published method book (Ethiopian Scales, Rhythm & Chords)
and weekly live classes with an actual teacher over Discord, not a
pre-recorded course.

## Operating Context

Live weekly classes are the product. A student signs up for a plan, keeps
one weekly time, and meets the teacher over Discord voice/video; the
curriculum comes with the plan and is not sold on its own. Plans are billed
every 28 days, and each bill pays for exactly 4 classes. Payments are made by
Zelle (not a card processor) and settled from the bank's own email or by the
admin. Every new account gets a short free trial (length set by the owner)
that opens the first lessons of Scale 1.

## Capabilities and Constraints

- Six kiñit scale groups plus a Foundation stage. Scale 1 opens with a plan;
  each next scale opens when the teacher approves it (teacher-approved drip:
  the previous scale's checklist is done and at least 7 days have passed,
  the teacher can release early). Quizzes are practice, not the gate.
- Piano, guitar, and bass all use the same curriculum, correctly voiced per
  instrument. Drums and voice are "coming soon" only.
- Plans: 1 Month (no commitment), 3 Months and 6 Months (discounted), each
  billed every 28 days. A Group plan puts 2 to 8 accounts on one bill at a
  group rate; Parent mode lets a parent manage and pay for a child's own
  account. There is no fifth class offer any more.
- One credit is one 45 minute class. A plan's credits are granted with each
  bill and expire with that bill's 28 days; extra classes can be bought.
  A class is charged when attendance is marked (present or no-show), and a
  class left unmarked is charged automatically some hours after it.
- A weekly time may be shared with other students when the teacher gives a
  class more than one seat.
- Scholarships take a percent off the 6 Month plan; a full scholarship is
  never shown a bill.
- Gamification: streaks, daily practice, a leaderboard, and a roadmap
  tracking exactly where a student left off.
- No card payments anywhere in the product; Zelle only.

## Brand Commitments

Name: Bass Note Piano. No em dashes in any copy or comments written for this
project (explicit, standing user preference). Never fabricate testimonials,
reviews, star ratings, or usage numbers under any framing ("we do not lie",
explicit, hard constraint, not a style preference).

## Evidence on Hand

- Real in-app screenshots live in `public/screenshots/*.webp` (roadmap,
  lesson, classes, profile, settings and others). They were captured before
  the Apple Music colours (2026-12-04) and still show the older orange look;
  a fresh capture is real product work, never something to fabricate.
- No real testimonials, reviews, star ratings, or student/member counts
  exist anywhere in this app's data. Do not invent any for marketing copy.
- Prices and policies are the owner's settings (Admin > Pricing and
  Settings), read with `getPricingConfig()` / `getPublicPolicy()`; the math
  lives in `src/lib/classCreditPricing.ts`. Pull numbers from these, never
  hardcode a price or credit rule that could drift from the real one.

## Product Principles

1. Teach the underlying system, never just surface-level tabs or shapes.
2. Every claim on the page must be independently verifiable or openly
   sourced from real product mechanics; no invented social proof, ever.
3. Real, live access to an actual teacher is a core differentiator, not
   just self-serve content.
4. Numbers shown anywhere (price, credits, thresholds) come from the same
   constants the app itself runs on, not restated by hand.
