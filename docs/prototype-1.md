# Prototype 1: forward, card, reminder

A clickable, responsive web app (laptop and phone) that proves one loop. It exists to put in front of 5 class reps and a sponsor teacher, not to ship.

Read DESIGN.md (when it exists) and the design references before writing any UI.

## In scope

1. **Forward box.** Paste text, drop a screenshot, or upload a file. Android gets a share target; iOS gets a paste fallback.
2. **AI draft card.** One LLM call returns type (announcement, assignment, deadline, exam, file), title, date, subject, source. It never invents a date: a missing date shows "no date found" and stays editable.
3. **Rep approval.** A batch review screen, laptop first: approve, edit or discard many drafts at once.
4. **Class stream.** Cards by date, grouped this week and later, readable by every member after a simple sign-in.
5. **Reminders.** A browser notification before a deadline. Android and desktop work directly; iOS only after add-to-home-screen, and the UI says so.
6. **Source tier.** A card shows its source only when one was added; otherwise it reads as unconfirmed.
7. **Report and block.** A visible report control on every card.

## Out of scope

Coach, voice rooms, global layer, teacher mirror, clarify route, campus pack, any etlab or portal import, attendance or eligibility logic, accounts beyond magic link or Google sign-in, payments.

## Suggested stack (unconfirmed)

One responsive PWA in Solid, a small server function for the LLM call, a hosted database with per-class row-level access. Start with a demo mode: a seeded class and fake members so a rep can try it in a minute.

## Must pass before anyone sees it

- 30 real KTU notices (text, screenshots, one photographed timetable) parsed, 27 of 30 correct, measured and logged.
- Looked at on a 390 px phone and a 1440 px laptop in screenshots.
- Forward to card in under 15 seconds from a cold start.

## Order of work

1. Pick a design direction and write DESIGN.md.
2. Static clickable shell with seeded cards, laptop and phone.
3. Wire the LLM draft and run the 30-notice test.
4. Batch approval, then reminders.
5. Show it to the 5 reps.

## Before real users

Sponsor teacher and HoD consent, 18+ only, terms and a grievance contact. Proposed stop condition, not yet committed: the sponsor teacher has posted through the app by the end of week 1, or the pilot stops.
