# Invisible work detector: how household tasks are labelled

The detector sorts one household task, written in plain language, into one of five kinds of work.
`work.csv` is the training data, `work_eval.csv` is a separate test set the model never trains on.
Please follow these rules when adding rows, so the labels stay consistent.

| Label | What it is | Typical words | Examples |
|---|---|---|---|
| `physical` | **Doing** the task with your hands or body: cleaning, cooking, driving, caring, fixing, carrying, shopping in person, packing | cook, clean, wash, drive, feed, fix, take out, pick up | *Cook dinner*, *Drive the kids to school*, *Pack for the trip* |
| `planning` | **Deciding in advance** what, when or how: menus, budgets, trips, choices, research, lists | plan, decide, choose, research, compare, figure out, work out | *Plan the weekly meals*, *Research summer camps*, *Write the shopping list* |
| `remembering` | **Keeping things in mind and keeping track**: dates, deadlines, renewals, supplies running low, checking that things got done, reminding others | remember, don't forget, keep track, remind, notice, make sure, check that | *Remember the dentist on Friday*, *Notice when we're out of milk* |
| `organizing` | **Arranging and admin**: booking, scheduling with services, ordering, forms, paperwork, bills, sign-ups, hiring | book, schedule, order, arrange (with a service), fill in, sign up, pay, renew, register | *Book the dentist*, *Fill in the school forms*, *Pay the rent* |
| `coordinating` | **Working it out with other people**: who does what, carpools, family meetings, agreeing rules, messaging teachers, relatives and other parents | coordinate, agree, ask (someone to), talk to, check in, divide, split, together | *Coordinate the carpool*, *Ask Ivan to take out the trash* |

Hard cases:
- **Doing vs. thinking about it:** *Cook dinner* is `physical`, *Plan dinner* is `planning`. *Water the plants* is `physical`, *Remember to water the plants* is `remembering`.
- **Tidying a space is physical:** *Organize the garage* or *Sort the pantry* is hands-on work, so it is `physical`. *Organize the paperwork* is `organizing`.
- **"Arrange" depends on who it's with:** *Arrange a plumber* (a service) is `organizing`. *Arrange who picks up the kids* (family or friends) is `coordinating`.
- **Reminding others is remembering:** *Remind the kids to brush their teeth* is `remembering`. *Ask the kids to clean their room* (handing over the task) is `coordinating`.
- **Checking that something got done is remembering** (keeping track): *Check the kids did their homework*.

The four kinds of mental load (planning, remembering, organizing, coordinating) are the same as the
categories of a HomeSync responsibility.
