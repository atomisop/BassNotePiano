# Bass Note Piano and the schools students compare it with

Field notes, 17 December 2026. I looked at the public sites, actual lesson pages, player demonstrations and help articles. I did not test paid memberships. The Bass Note observations below describe the app before this round of work, including features a visitor would miss.

## What I would build first

**Give a new student a musical result in the first minute.** Let them hear a short phrase, find the notes, play it back and hear the same idea in another key. Use the school’s own sound and method. Then show where the lessons go and how to meet the teacher.

**Connect the week.** A teacher should be able to pick a precise exercise and leave a short instruction. The student should be able to open it from Home, work at a comfortable tempo, and return with a result the teacher can use.

**Make the teacher visible.** Show a real performance, a genuine teaching example and eventually a student’s approved before-and-after performance. Give the teacher control of the material and its rights. Avoid invented reviews, completion figures, or staff profiles.

## Changes in the local build

| Task | What students and teachers can now do | How to check |
| --- | --- | --- |
| Try a lesson | Hear and play an original Tizita phrase on three instruments, change key and open a course outline | [Try the opening](http://localhost:3000/#try-it) |
| Play by ear | Listen to three notes and reply on the instrument. Try up to five notes at a time. Request a hint when stuck | Choose **Play by ear** in the [free lesson](http://localhost:3000/#try-it) or in an unlocked scale |
| Learn a passage | Choose from ten scored piano studies in twelve keys. Hear the notes at different speeds and try from memory | [Piano practice](http://localhost:3000/practice/piano) |
| Play with accompaniment | Hear an original six-bar duet. Play the melody while a second synthesized instrument keeps time | [Play the free duet](http://localhost:3000/?lesson=duet#try-it) |
| Rehearse away from a screen or without Wi-Fi | Print a transposed score with tabs, export a track at the chosen tempo or keep one duet in this browser | In the [student player](http://localhost:3000/practice?duet=PIANO), open **Sheet music and audio** |
| Return to a lesson | Resume a video or worksheet, use named chapters and open the next unplayed key for each instrument from Home | [Roadmap](http://localhost:3000/roadmap) |
| Work between calls | Assign a specific exercise, accept a written check-in or opted-in score and send feedback | [Teacher guide](TEACHING.md) |
| Compare prices | Change group size and see each share, combined payment and total term cost before choosing | [Weekly lessons](http://localhost:3000/pricing) |
| Introduce the teacher | Preview a real name, short introduction and optional performance link privately before public display | [Teacher profile](http://localhost:3000/admin/settings?area=teacher) |

The comparisons below record the original gaps. The changes above describe local software. Student outcomes and live service behavior still need separate evaluation.

## What still depends on the school

A visitor can try a short study and change the key of a synthesized duet. The next step is to record the teacher introducing the first phrase, correcting one common mistake and playing the phrase with a real accompaniment. A beginner should be able to see the hand and hear the result. Use a piece the school owns or has permission to teach and distribute. Add chapter names in the lesson library.

There is no catalog of licensed songs to rival the established apps. A small collection chosen by the teacher for Ethiopian repertoire could do more for this school than a large catalog of unrelated titles. A first set could pair a slow play-through, a hands-only view and an accompaniment for each instrument. Use performances and testimonials only with permission.

## Student experience

| School | What I could see | Gap or opportunity at Bass Note |
| --- | --- | --- |
| [Pianote on Musora](https://www.musora.com/piano) | I opened the first path. One image and a short outcome expand into 31 lesson titles, down to which hand comes first. Instructors also appear on their own course trailers. | Visitors could see the instruments and the plan, but had little sense of the order of study. Preview the actual curriculum. Keep the paid files private. |
| [Piano With Jonny](https://pianowithjonny.com/beginner-learning-tracks/) | Beginner level, a breadcrumb and separate foundations, styles and skills tabs establish where the player is. | Make the current scale and its place within a stage visible. Label what the student can do next when a scale is locked. |
| [PianoGroove](https://www.pianogroove.com/jazz-piano-lessons/12-major-scales/) | I followed the scale lesson from the overhead keyboard to six named chapters, practice tips and the worksheet area. | Bass Note has video and PDF support, private notes and a checklist. Keep the current lesson, exercise and resources together. Add real chapter markers only when the teacher has timed them. |
| [flowkey](https://www.flowkey.com/en) | The practice demonstration puts the hands, keyboard, score, play and hand controls together. Players can isolate a hand or replay a passage. | Keep the note or fingering visible while the learner adjusts speed. Make it easy to replay a small phrase. |
| [Simply Piano](https://piano-help.hellosimply.com/en/articles/16945914-simply-piano-song-library-menu-navigation) | Pause reveals restart, resume and speed adjustments. Some controls vary by device. | Give a wrong note a useful next step. Restarting the phrase should be separate from continuing it. |
| [Yousician piano](https://support.yousician.com/hc/en-us/articles/204796991-Practice-and-Play-modes-in-piano) and [guitar](https://support.yousician.com/hc/en-us/articles/201558362-Practice-and-Play-modes-in-guitar) | Practice allows repeated passages and tempo adjustments. A performance has a separate purpose. | Bass Note already scores a five-note warm-up with MIDI and virtual keys. Extend the choice of exercises. Keep hearing a demonstration separate from submitting a result. |
| [Hoffman Academy](https://www.hoffmanacademy.com/) | Guided practice gives learners steps to follow in between lessons. | The ten-minute habit and the teacher’s notes are valuable. Students need a direct connection from the teacher’s request to the notes they should play. |
| [BassBuzz](https://www.bassbuzz.com/) | A named instructor, a first bass lesson and an instrument buying guide are easy to find from the public site. | Guitar and bass learners deserve a clear first exercise specific to their instruments. Show the correct string count, fret and hand positions. |
| [HaddinQo Academy](https://haddinqo.com/haddinqo-academy) | The MasinQo course is presented alongside the artist’s own recordings. | Hearing a musical example from this school explains the tradition better than a list of feature names. |

## Running a teaching studio

[My Music Staff](https://support.mymusicstaff.com/en/articles/1227) distinguishes open group slots from private availability. [Opus1](https://kb.opus1.io/how-do-i-choose-a-regular-or-late-cancellation) lets staff see and handle cancellation exceptions. At Bass Note, a single teacher handles the calendar, Discord, Zelle and progress. Keep the next class and anything awaiting a decision visible first. Show students only choices the studio allows. Separate bookings from teaching hours when counting shared classes.

## How to tell whether the changes help

- Ask a new visitor to play a phrase and describe what happens at their first live class. Observe where they hesitate.
- Ask a returning student to resume yesterday’s work and find the next teacher meeting. Count wrong turns.
- Have a teacher assign a short exercise after class and review the student’s latest attempt next week. Compare the time with their current workflow.
- Measure the share of first lessons that lead to a second practice session within seven days. Keep private notes, children's identities and MIDI sequences out of analytics.

## Where the larger schools still have an advantage

Extensive recorded libraries, licensed songs and backing tracks, large teaching teams, verified performances and broad real-instrument recognition require content, consent and real-world testing. A local product change cannot supply those. The strongest differentiator here is a live teacher helping a student use Ethiopian scales in a different key with another musician.
