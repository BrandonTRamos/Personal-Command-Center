# Changelog

What changed in Command Center, newest first, one section per deploy day. Written for the person using the app, in plain language. Every push to `main` (a deploy) adds its changes here in the same push.

Sections: **Added** (new features), **Changed** (existing things working differently), **Fixed** (bugs), **Behind the scenes** (no visible change: performance, costs, setup).

## 2026-12-31

### Changed
- On desktop, Tasks is now one table with a line per task. Due dates, repeats, categories and who added each task line up in columns, so more tasks fit on screen. Checkboxes are round, and red when a task is late.
- On desktop, click anywhere along a task's line to open it.

### Fixed
- On desktop Today, the N shortcut now looks like a key beside “Add task” instead of part of the button label.

## 2026-12-27

### Fixed
- On iPhone, the day controls and tasks below Your brief stay visible when they scroll behind the tab bar.

## 2026-12-26

### Behind the scenes
- Pull requests now test missed updates, interrupted saves, phone and desktop controls, and iPhone release checks. They also catch skipped tests, missing assertions and type errors in new scripts.
- Coding agents can look up a feature's main files, related code and tests. The project checks for missing files in the architecture map.
- Shorter guides let agents read just the relevant instructions. Routine searches skip changelogs, plans and diagram data.
- Command skips TestFlight uploads when a change leaves the iPhone app unchanged. Manual builds and twice-monthly renewals still run.

## 2026-12-25

### Fixed
- Command now waits for Apple to confirm a newer build is available to internal testers before showing Open TestFlight. Updating the website alone no longer triggers the banner.
- The thin magenta lines that turned with the radar on the iPhone launch screen should be gone.

### Behind the scenes
- Check the web files inside Apple’s iPhone archive and wait for pilot builds to reach internal testers. Keep local Xcode Cloud enrollment details out of Git.
- Prepared Command to use Apple’s Macs for iPhone checks and TestFlight builds. GitHub still handles them until setup is complete.

## 2026-12-24

### Changed
- The phone tab bar now matches Wellbeing. Larger icons replace the visible labels, a green highlight slides between them, and the page bends around the glass edges as you scroll.

### Fixed
- The glass effect now follows the edges of the phone tab bar as you scroll and when the bottom spacing changes.

### Behind the scenes
- Each update should reach the app about a minute sooner, because a deploy no longer installs the same building blocks twice.
- The checks agents run on your computer now skip the backend build and type checks when nothing those read has changed since they last passed. GitHub still runs everything.
- Each agent's copy of the project now shares its installed packages with the others: ready in seconds instead of over a minute, with 1.5 GB less disk used by each.
- Agents now take turns for heavy checks on your computer, two at a time across every copy of the project. Before, as many as 12 ran together and slowed each other until tests failed.
- The tests run in about half the time, and those that failed for no reason on a busy computer or after a notes-only merge no longer do. GitHub checks each change faster too: it keeps the installed packages, and runs the browser checks beside the others.
- Removed the tests that could not fail or repeated another one, and the checks for things House, Net worth and Tasks no longer have.
- A change waits for one of GitHub's few iPhone build machines only when it changes the iPhone app's own files. Merges to `main` still build the whole app.
- The code index agents search is now refreshed once for each change instead of at every step of it.
- Checking the code's formatting a second time now takes about 4 seconds of computer time instead of 60, and checking the backend's types again takes about half.
- The app's own tests now use at most 5 cores on your computer instead of 21, so several agents can test at once without failing each other's timing tests.

## 2026-12-23

### Changed
- The phone tab bar is now clear glass. Tap a tab or slide the selector and lift your finger to open a page.

## 2026-12-22

### Changed
- Whatever you've chosen now turns dark: the view, period, filter or day you're on. The open page and the open item get a soft grey. Green is left for things you can press and things that are new.
- Red in lists and counts now means only late or failed. New research on More is green, and an Out of date Account on Net worth is amber. Things that are simply fine, such as a running server or a finished sync, are grey with their words.
- Every page and sheet now uses the same seven text sizes and three weights, and nothing is smaller than 12px. The names in the tab bar are a little larger.
- Small text is no longer squeezed, so words don't run together, and labels that were in capitals now read as normal words.
- The Net worth total is larger, and page titles are the same size on every page.
- Every switch between views, periods or options now looks the same, on every page, in sheets and in Settings. Filter chips share one look too.
- The second line of a task is now plain words on one line, in the same order on Today and Tasks: High, category, repeat, reminder, note, agent. How late it is stands at the right in red words, with no pill. Tags on House jobs and the status of an order lost their pills too.
- Today on the phone now shows a task's repeat and reminder in words, its agent and the agent's short note. A small mark shows that a task has notes, and tapping the task opens them; the separate notes button is gone there.
- Tasks on the computer now shows repeats and reminders in the list.
- On Tasks, each group's name and count now stand above its card, on the phone and the computer, so more tasks fit on the phone's screen. Late's name is red and keeps Move to today.
- On the phone's Tasks, a due time such as "6 PM" is now at the right of its row, also when an agent left a note. Under Today and Tomorrow the date is left out, since the heading says it. Rows are a little shorter, and on Today their dividers reach the edges of the card.
- On the phone, every page title now starts at the same height, so nothing jumps as you move between pages. Back is an arrow beside the title instead of a row of its own, and the header buttons sit on the title's row with + last. House gains a line under its title saying what it holds, like the other pages.
- Your brief is now a deep green panel in Light and Dark, and its heading says how many things need you. The radar is larger and sits in the corner, clear of the words. All clear is a smaller panel with a check.
- The most useful button on a brief item is now filled: the agent's own link when it has one, otherwise Make task. Buttons are larger, and on the computer checking an item off is a Done button. A question's answers all look the same, with its links, Snooze and Dismiss as quieter words below.
- Up next is now one line in place of a card: the event, how long is left, and what follows. Join stays beside it. When nothing is left today, it names tomorrow's first event.
- On the phone, at least your first two tasks are in view when Today opens, even with three things that need you.
- Today on the computer has two equal columns. The Tasks and Schedule headings sit outside their cards, all-day events are named beside Schedule, and the event that's on now is tinted and says when it ends.
- Net worth now opens with the total, its change and the chart straight on the page, with no card around them. The cents are smaller and quieter, and the chart is taller, so the shape of the year is easier to see.
- Hide amounts on Net worth moved from the header to beside the total.
- On Net worth, Assets and Debts are now one bar over their two figures, so you can see the balance between them.
- On Net worth, "History starts" is now a calendar button beside 3M, 1Y and All.
- Net worth accounts now have a card for each kind, with its name and subtotal above it. The small icons and arrows on the rows are gone; tapping a row still opens the account.
- More on the phone is now one list, always in the same order, in place of the tiles. Each row says what's waiting in words, such as "1 answer", "1 late" or "1 failed", instead of colored dots, and Notes, Orders and AWS match the counts on the computer.

### Fixed
- With larger text, the bottoms of letters are no longer cut off in task details, Up next and note titles.
- The House page no longer slides a hair sideways on the phone.
- On a narrower desktop window, the logo sits centred above Search in the rail instead of overlapping it.
- Hints inside empty fields are now dark enough to read easily.

### Behind the scenes
- A change is now refused when it adds a text size or weight of its own. A new browser check looks at every page, in Light and Dark, for text sizes, contrast, the color of what's chosen, matching switches and chips, plain row details and anything sliding sideways.
- The check of the look every page shares now runs before any change can ship, and also catches letters that are cut off. Three older checks of House, Orders and rarely seen states had stopped partway; they run to the end again.
- Every change now opens Today and Tasks in a real browser, at phone and desktop sizes with made-up data, and tries to break out of the briefing reader. If a screen breaks or a briefing isn't contained, the change can't ship, and a picture of the problem is kept for three days.
- The radar on Today and the logo on the desktop rail look and move the same, but Safari no longer redraws them from scratch many times a second. The app does much less work while Today is just sitting open.
- The app no longer keeps a second copy of your lists in memory after the live ones load.
- Briefing previews and late-task checks are worked out faster, with the same results.
- The code checks now catch common mistakes that stop a control working by keyboard or with a screen reader. Screens look the same. On the AWS page, a screen reader now announces each day in the cost chart as a button you can press.
- One command now runs every check a change must pass, several at a time, and shows only what failed. Pull requests run the same command, so a pass on the computer means a pass there too.
- On trial: when a command prints more than 12,000 characters, Claude's coding sessions on this app now see a short preview and where to find the rest. The limit was 30,000. It stays only if a measurement after a week shows that sessions read less.
- A change is now refused when files import each other in a circle, or when shared rules or the code on AWS reach into the app's screens. The message says how to fix it.
- The checks before a change ships now catch more slips: code that forgets to give back a result in some cases, and unused leftovers in the backend.
- A change is now refused when it uses a fixed color instead of one of the app's named colors, so Light and Dark stay right. Existing fixed colors now have names; every color looks the same as before.
- Coding agents' searches and code map now skip old specs, mockups and the package lockfile, so they read less to find the code. Those files can still be searched on request.
- A change to the app can no longer ship without a line in this changelog, and the coding agents' guides can no longer point to a file that is gone. The message says how to fix it.
- The checks before a change ships make fewer mistakes: they catch fixed colors and missing files they used to overlook, and no longer refuse correct ones. A damaged install now says how to repair it.
- This list now keeps the current month and the one before. October moved, word for word, to its own page, linked at the bottom. The architecture diagram looks and works the same, but its content sits in two files of its own. Coding agents read less to update either one.

## 2026-12-21

### Added
- Agents can now mark a brief item as an update that needs nothing from you. Updates fold into one row at the bottom of Your brief, and the heading says how many items need you, such as “3 need you · 2 updates”. Tap Show to read them, check them off, snooze them or make one a task.
- The AWS page now opens with anything broken in one card at the top: a failed deploy or an unhealthy instance, when it happened, and buttons to see the details or open the app. If a new deploy is already under way, it says so. When all is well, there's no card.
- On desktop, add a task by typing one line, such as “Book dentist tomorrow at 3pm #Health”. Dates, times and categories light up as you type, and you see what will be saved before you add it. Press Backspace right after a highlighted part, or click it, to keep it as plain words.
- On desktop, press N to start a new task from any page.
- On desktop Tasks, select a task to read and edit it beside the list. It stays open after you save or mark it done, so you can undo a slip there, and if a save fails your edits stay in it. In a narrower window it opens over the page, as before.
- Move to today, with Undo, is now on desktop Tasks too.
- The Calendar week on a computer now shows how many tasks are due each day, with today's late ones in red. Click a day's tasks to open Today on that day.

### Changed
- On a wide desktop window, the side rail now names each page and shows what's waiting there: late tasks, unread briefings, notes with new research or answers, late orders ("1 late") and AWS problems ("1 failed"). Late and failed are red. In a narrower window it stays a slim strip of icons, with dots for the counts.
- Orders and AWS counts in the rail come from the last time you opened those pages on that device, and never show money.
- The rail now says when your calendars last synced. The Light / Dark / System choice is in Settings only.
- Late now means the same thing everywhere. A task is late when its day has passed, or when it's due today and its time has passed. Today and Tasks show the same late count.
- All late tasks sit in one Late group, and each says how late it is, such as "2 days late" or "since 8 AM". Search finds them by "late" or "overdue".
- Move to today only moves tasks from earlier days, and hides when there are none.
- High priority is now an amber "High" label instead of a red one with a red bar, so red only means late or failed. Rows no longer say "Normal".
- Apps, EC2 and Costs on the AWS page start open, with Apps first. On the phone, Costs is one row with the month so far; tap it for the rest.
- The AWS tile on More uses the same list of problems as the AWS page, so the two always agree. A failed deploy stays flagged until one succeeds.
- On the phone, Your brief now keeps one item open and shows the rest as single rows, with a question's deadline or the number of links. Finish the open one and the next opens, or tap any row to open it. Desktop still shows every item in full.
- Today on a computer now shows your whole day at once. In a wide window, Up next and Your brief are on the left, and Tasks and Schedule are on the right. In a narrower window the same cards stack in one column.
- On a computer, Tasks and Schedule are both always visible, and the arrows on the Tasks card change the day for both. Click the day's name to return to today.
- Schedule on a computer is now a short list with all-day events on top and the free time between events. Click an event to see its details. The full timeline is still in Calendar, which opens on the week of the day you were looking at.
- The line under the greeting on a computer now gives the date, events, tasks due and how many are late. Click the late count to open Tasks.
- Task rows on Today on a computer are shorter, so more fit on the screen. Use a row's notes button to read its notes.
- On the phone, Today now fits your day on one screen, with your first task in view. One line under the title gives the date, tasks due and how many are late; tap the late count to open Tasks. The greeting, the three buttons under it and the gear are gone. Settings is in More and Search.
- Up next on the phone is a shorter card that names what comes after, such as “Then Architecture review, 3 PM”. The strip of hours is gone on the phone and desktop.
- On the phone, the day switch now sits beside Tasks and Schedule. Use the arrows or swipe to change the day, and tap the day's name to return to today. To add a task for the day you're looking at, use + at the top.
- Your brief says All clear once nothing needs you, even if some updates are left to read. Anything an agent doesn't mark as an update still counts as needing you, and so does every question.
- Orders on the way are now grouped by when they arrive: Late, Today, then Coming up. Each order is one short row with its status in words and its arrival on the right, so more fit on the screen. The four status tiles are gone.
- Track (or View order) and Mark arrived show under orders that are late or arriving today. For any other order, tap it and they're at the top of its sheet.
- Orders marked Delayed now count as late in the Orders heading and on the More page, even if their new date is still ahead.
- The one-line add replaces the Quick add form on desktop Tasks. More options opens the full form with what you typed filled in.
- Desktop task rows are quieter: the title, priority, category, one line of notes and when it's due, plus the agent's name if one added it. The buttons to move, wait on or delete a task show when you point at a row or reach it with the keyboard, and always on a touch screen. Repeats, reminders and when a task was added are in its details, which now also say who added it.
- On desktop Tasks, the list now uses the full width. Search, Added by and the Upcoming, Waiting and Completed tabs sit at the top, and Added by shows when it’s hiding tasks. If it hides everything in a tab, the list says so.
- On a computer, the Calendar week now opens around the current time, or near the first event in other weeks, instead of in the middle of the night. It shows 7 AM to 7 PM and adds hours only for events that start earlier or end later. The hours scroll inside the week while the days stay in view.
- Trips and overnight events in the week are now single bars across the top, with their start and end times.
- The Calendar week on a computer now uses the full width of the page. The calendar switches are at the top, and clicking an event opens its details in a window instead of a side panel.
- For a trip or other event over several days, "Same as…" in the Calendar week on a computer now offers events from any of its days, not just one.

### Fixed
- Search now comes before + on Notes, as it does on the other phone screens.
- On desktop, each note card is only as tall as its own text. Short notes no longer stretch to match the card beside them, and the next note moves up to fill the space.

### Behind the scenes

- Agents that send a brief item with an empty kind now get a clear error instead of having it guessed at.
- Coding assistants can now keep a separate map of the code for each working copy.

## 2026-12-20

### Fixed
- Dragging a task down into the last position on Today or the Tasks tab now swaps reliably instead of snapping back, including across rows of different heights. Rows now shift as soon as the dragged task passes the middle of a neighbor in either direction.

### Behind the scenes
- Updated error messages to keep private web addresses and personal data out of them (#130).
- Pull requests can’t merge if the startup instructions exceed 12 KB or a line in the reference notes exceeds 1,000 characters.
- Kept phone search ready to open the keyboard with one tap, even as the rest of the screen updates.
- Reviewed when screens refresh and preserved how you drag tasks after a long press and where keyboard focus goes after you cancel or confirm a briefing deletion.
- Local checks and pull requests now catch more likely mistakes and performance problems. A single warning stops the change from merging.
- The code now follows one layout, checked automatically on every proposed change so edits are easier to review.
- Every proposed change is now checked automatically before it can be merged: code style, the full test suite, type checks for the app and the backend, and the backend functions' Node.js version. A change that fails any of them can't be merged, so a broken change no longer reaches the main branch and stops a deploy.
- The notes agents read at the start of every session shrank from about 213 KB to about 10 KB. The detail for each part of the app moved into its own file, which an agent reads only when working on that part, so sessions start faster and cost less.

## 2026-12-16

### Fixed
- New briefings now show up within a minute of being published, even when the app's live connection dropped in the meantime. The app also checks for new ones every time you come back to it, however briefly you were away.
- A failed load no longer leaves Briefings empty or stuck until you leave and reopen the app. It keeps what it had and tries again by itself.

## 2026-12-15

### Added
- Agents can now add, change or clear tags on House jobs. Past visits keep their original tags.
- Add, reuse or remove tags in a maintenance job’s settings. Tags carry over when the job repeats, and past work keeps its original tags.

### Changed
- House now labels Description, Tags, DIY/Pro and Due date in each maintenance group. On phones and smaller tablets, tags and DIY/Pro sit below the title to keep job names readable.
- Removed the seasonal upkeep counter and its schedule coverage fallback from House. Job dates and service history stay the same.
- House now shows overdue jobs, today’s jobs and the next 14 days up front. Expand Later to see future work by month. The Schedule shortcut is gone. Open a job to set its date.
- House now opens to one Maintenance tab on phone and desktop. See urgent jobs first, expand Needs dates for unscheduled work, or filter the list to find undated or archived jobs.

## 2026-12-14

### Changed
- House now shows one agenda on desktop and phone. Overdue and due-today jobs come first, job details open on demand, and service history is grouped by month.
- Desktop Today now stacks Up next, your brief and the day planner in one centered column. Switch between Tasks and Schedule beside the date.
- Desktop Today now shows your brief at the top left with the same radar, Make task and Snooze controls as on iPhone. Task progress stays in the task queue.

## 2026-12-13

### Changed
- Desktop Today puts progress, day controls and Up next together above tasks, Schedule and your brief. On narrower screens, Schedule sits below tasks.
- Desktop Briefings now lists headlines by day on the left and opens the article on the right. Filter all editions by category without losing your place.
- Switching tabs now slides the new page into view as the highlight moves. Today, Tasks, House and Orders use a shorter slide between sections. Reduce Motion keeps both changes instant.

### Behind the scenes
- Outlook calendar expansion, global search, briefing previews, task grouping and Net worth history run significantly faster without changing how any screen looks or works.
- Settings, event details, task details, the briefing reader and lazy screen stylesheets now load only when opened, trimming startup styles and script work.
- Shared data client, list-hook, component and stylesheet helpers reduced maintained app code by over 30% with no UI or behavioral changes.

## 2026-12-12

### Added
- Snooze a question in Your brief for an hour, until 6 PM or until 8 AM tomorrow. You’ll only see times that leave room to answer before the deadline.
- Dismiss a question in Your brief without choosing an answer. The agent can tell you dismissed it, even when “Skip” was one of the choices.
- Answer an agent’s question in Your brief with one tap. See the saved choice immediately. Only the agent that asked can retrieve it, for seven days. Choosing a time leaves the booking for later.
- Questions stay in Your brief overnight and disappear at their deadline. Agents can retry a post without duplicating it and check the outcome for seven days.
- Agents can post questions in Your brief. See who asked, compare the options, open reference links and check the deadline in your local time.

### Changed
- Your brief keeps questions in sync across devices. If a connection drops while saving, the app checks the result before offering another try. Offline, you can still read saved questions.

### Fixed
- Keep answering other questions while Today checks an uncertain save. If your device can’t store the recovery details, Today tells you before sending anything.
- See the saved choice or error even after scrolling down Your brief. Short reference links are easier to tap.
- Agents can recover a question’s ID just after expiry, and choices that look identical apart from spacing or capitalization are rejected.

### Behind the scenes
- Search reuses its work as you type. Desktop Quick add leaves the task list alone while you enter a new task.
- Calendar, House, Notes and Net worth do less work as your lists and history grow.
- The Web and iPhone apps leave demo data out of live builds and load fewer styles when signing in.
- Phone and desktop now share more of the code for navigation, forms, sheets, timers and saved copies.
- Daily summaries, notifications, cleanup and the AWS dashboard read less data or make fewer requests.

## 2026-12-11

### Changed
- On the phone, Today shows only the Tasks or Schedule card you select. Switching cards keeps you in place, and changing days keeps your selection.
- Net worth puts the period switch below the chart and groups Accounts in one card. Asset mix shows each share and subtotal, with amounts hidden when you choose Hide amounts.
- The AWS dashboard groups instance and deployment status in expandable cards. The cost chart and service breakdown use Radar colours in both appearances.
- Calendar highlights the selected day in the phone week strip and shows the current time beside the timeline. On desktop, the week controls sit inside the grid card alongside the event details panel.
- Tasks groups work into cards with counts. Desktop rows show priority, source and date added under the title. The completed total appears once the full history is available.
- Today puts your next meeting and agent updates first on the phone. On desktop, see your task progress and queue beside meetings and updates. The radar stays still with Reduce Motion.
- Briefings now has illustrated covers and compact rows. On desktop the article opens on the left, with all earlier editions together on the right.
- Notes now shows research status on each card, with filters below quick capture and two columns on desktop.
- More has larger icons and room for full status lines. Settings groups controls into cards, and forms and confirmations share the same rounded design on phone and desktop. Refresh and Open TestFlight are easier to tap.
- House shows Seasonal rhythm in every view, or Schedule coverage when there are no active Jobs for the season. On desktop, Home facts and Vendors sit beside the Job list.
- Orders has illustrated delivery cards and colour-coded status filters. On desktop, delivery details stay beside the list while you browse.
- Radar brings new Light and Dark colours, a floating phone tab bar with a green selected tab, and a narrow desktop rail. Hover over an icon or move to it with the keyboard to see its name.
- Search opens in a bottom sheet on the phone and a centred window on desktop. The highlighted result stays in view as you move with the arrow keys.

### Fixed
- Long lists of all-day events scroll above the phone Calendar timeline so you can still tap meetings.
- Overlapping events in the desktop week get wider tap areas and stay side by side.
- Returning to the newest desktop briefing with the keyboard moves focus to the article heading.
- The desktop All tab shows when older briefings are unread and announces how many.
- Move to Today works even when you tap near its bottom edge above the first overdue task.
- Briefings keeps the category strip inside the phone screen and gives every category a larger tap area.
- Back to More stays below the phone’s top cutout in Notes, House, Orders and Net worth.
- On the AWS cost chart, tap a date below narrow bars to see that day’s cost. The full chart stays in view.
- When the browser blocks saved preferences, the first screen now follows the device’s appearance.

### Behind the scenes
- Added checks for task progress and delivery stages, and made both Briefings layouts count editions the same way.
- Calendar and Briefings checks cover crowded days and keyboard reading. The update checks now use the same isolated sample files as the other comparisons.
- Added checks for tap areas, larger text, radar pulses and reopening a briefing after it fails to load.
- Added repeatable checks that compare navigation and Search on the same sample day before and after the redesign.

## 2026-12-08

### Behind the scenes
- Removed nine automated checks that repeated, tool by tool, the one rule that an agent key can only use the tools it was given. That rule is still checked once for every tool, and the checks that the Net worth permissions stay off unless named are kept; nothing changes for agents or in the app.
- Removed three scripts that are no longer needed: the one that walked through making the code public (a one-time job, finished on December 5), and two old browser checks for Orders and adding a task that nothing used.
- Removed 11 automated checks that repeated another check or only restated a fixed value (the page size, the tab names, the short account-type names), and trimmed the Apple push sender's first check to what only it does. Every rule is still checked once; nothing in the app changes.
- Removed design leftovers the app doesn't use: the app icon candidates that weren't chosen, the mockup and concept pictures of redesigns that are now built, and two finished implementation plans. About 4 MB less in the project; nothing in the app changes.
- House's scheduling rules (postponing, booking and Service details) are each tested once, where the rule lives, instead of again in the agent tool and server tests. Fewer tests, nothing checked less; nothing in the app changes.
- Removed Briefings' "Other" tab, which only ever appeared for a briefing without a category. Agents have to pick a category when they publish, and a check of your briefings found none without one, so the tab could no longer show. Nothing you see changes.
- The tests now share one in-memory stand-in for House's saved jobs and compare against the one list of default agent key permissions, instead of keeping their own copies. Same tests, same checks; nothing in the app changes.
- Three groups of near-identical tests (the label on events merged across calendars, how an iPhone build finds the last deployed commit, and which saved data is wiped at sign-out) are now each written as one short table. Every case is kept; nothing in the app changes.
- The iPhone app no longer checks for the way its earliest test builds remembered where to send your notifications. Every phone switched to the newer way the last time the app was opened. If one somehow hadn't, the app would simply set notifications up again by itself the next time it opens, without asking you. Nothing you see changes.
- Removed a few small pieces of code and styling that nothing used any more (unused helpers, a leftover cost function, and style rules for screens that have since been redesigned), corrected two code comments that wrongly called live code outdated, and fixed the test-notification script's instructions, which pointed to a Settings row that no longer exists. Nothing you see changes.
- Removed the special handling for agent keys made before keys had permissions and an expiry date: the 30-day grace period they got on first use and the "Rotation needed" mark in Settings. Every key you have already carries its permissions and expiry, so nothing changes for them; a key without those would now simply be refused.
- Tidied how a task's notes are saved. Tasks once had two notes boxes; the app has shown just one for a while and quietly merged the old box's text in when you saved. No task still has text there, so that merging step is gone. House jobs keep their instructions and notes as before.
- House no longer checks for spring and fall jobs missing their usual date each time it opens and every night. That one-time catch-up for older jobs is finished: every seasonal job already has its date, and new ones get it when they're made or saved.

## 2026-12-06

### Changed
- House is easier to read on every view. Job, history, home fact and vendor rows have larger titles and details, matching Tasks and Briefings, and the Home / Upcoming / Checklist / History switch is a little bigger. Section headings are in small capitals with their count beside them, and Overdue's is red. Checklist's filters are now pills that say how many jobs each holds ("All active 27", "Needs dates 4", and Archived once something is archived). In History, each entry has its check in a small green circle and who did it (and what it cost) in a tag.
- House's job rows are easier to scan. Each shows coloured tags for what matters: red Overdue, green Booked with the appointment, purple when an agent is booking it, amber To book or Waiting on someone (with its follow-up day), grey for the due date or "Needs date", and DIY or Pro. Under the title, the line names the booked or usual vendor, or, when there's none, a home fact the job depends on (like "Filter 16×25×1" on the air filter job). A job with a vendor you can call has a round green Call button right on the row, so you don't have to open it first; while an agent is arranging the booking, there's no Call button.
- House's header now says how your jobs stand ("27 active jobs · 4 need dates", or what's overdue, or "All scheduled") instead of a fixed tagline, and its + button is filled so it stands out: on Home it adds a home fact, elsewhere it takes you to the jobs that still need a date. Upcoming's dark card now shows how far along this season's Spring or Fall jobs are ("Fall rhythm · 3 of 5 done", with a progress bar), says in a few words what needs you or when the next job is, and holds the "jobs need a first date" button that used to sit at the bottom of the list.
- On the phone, Briefings now has a row of pills under the top card: All, News, Film, Social and Personal. All shows every other briefing by day, and a category shows every briefing in it, including the one on the top card, so a category is never empty while it has something. A small dot marks a pill with briefings you haven't read. Each briefing in the list (on a computer too) now shows its first couple of lines and about how long it takes to read, the unread dot lines up with the title, and briefings you've read have a softer title so the unread ones stand out.
- On the phone, Briefings now opens with a dark card for the briefing to read first: the newest one you haven't read (or the newest, once you've read them all). It says whether it's unread and its category, about how many minutes it takes to read, and its first couple of lines, so you know what it covers before you tap. Tap it to read. The preview comes from the copy already saved on your phone, so it costs nothing extra and works offline.
- Notes now has a row of one-tap filters under the quick-capture box: All, Ready (research is back), Pending (research asked for) and Scratch (plain notes), each with how many notes it holds. Ready is highlighted with a dot while there's research you haven't opened. Tap a filter again, or All, to see everything; a filter you're on stays even once its last note is gone, with a Show all button. The row hides when all your notes are the same kind, and a note you add (jotted in the box or written with +) that the current filter would hide switches back to All so you see it.
- Notes are easier to scan. Notes with research findings (and long notes) get a full-width card: a "New findings" or "New answer" tag until you open it, the findings with who posted them and how many follow-ups there are, your latest follow-up, a slim "Ask … a follow-up" box and, under a thin divider, a Make task button. A long note without research reads in full-strength text. Short notes sit two to a row on the phone as small cards tagged "Researching", with the agent that added them (a long name is shortened with "…"), or with the day, so long research no longer pushes quick notes out of sight. Tap a small card to open, edit, make it a task or delete it. On a computer each research card gets its own full-width row and small cards fill as many columns as fit, with no empty gaps.
- Notes has a quick-capture box right under its title: type a one-line note or question and press Enter or Add, no sheet needed. Tap the Research pill first to have an agent research it. The + button still opens the full note for a title or longer text. The line under the title now also says when research is ready ("5 notes · 1 research ready") or still being worked on ("5 notes · 2 researching").
- On the phone, More is now a dashboard of live tiles instead of a plain list: Notes, House, Orders and Net worth in a 2×2 grid, then a wide AWS dashboard card. Each says what needs you at a glance: new research on Notes, overdue or booked jobs on House, coloured dots for orders on the way, how many Net worth accounts are out of date (never any amounts), and EC2, deploys and the month's AWS cost with a coloured dot. Orders, Net worth and AWS show what was last loaded on the phone, so More never makes a paid AWS cost request.
- On the phone, the tab bar now has five tabs instead of seven: Today, Calendar, Tasks, Briefings and More, so each one is wider and its label a little larger. Notes and House moved into More, with a "< More" button at the top to go back. While a note has new research or an answer you haven't opened, the dot now shows on More. The desktop sidebar is unchanged.
- On the phone, Today now has a day bar above its cards: Today, Tomorrow and arrows to step through days, in step with swiping sideways, and a "+ Add task" button that adds a task due on the day shown. The day's tasks now come first, with the schedule right below them, so today's tasks show without scrolling as far.
- On the phone, Today's top is tighter: the date and greeting share one small line ("SAT, DEC 5 · GOOD MORNING"), and only the Settings and Search buttons sit beside it. The Light / Dark / System choice moved to a new Appearance switch at the top of Settings.
- Today's Up next card now has its calendar's colour down its left edge, names the calendar beside the time and place, and marks the current time in the accent colour.
- On the phone, each brief item now has Make task and Snooze buttons right under it instead of the "⋯" menu. Make task turns it into a task due today in one tap, and Snooze shows its choices (1h, 6 PM, Tomorrow 8 AM) in place; both can be undone for 8 seconds. Items are split by thin lines, the check-off circle sits on the right, and the numbers are gone.
- The brief's header shows how many items you've cleared today ("1 done ✓") as soon as you clear one, not only once everything is clear.
- On the phone's Tasks screen, the Upcoming and Waiting tabs now show how many tasks are in each ("Upcoming 9", "Waiting 2"), and Completed is now called Done so all three fit on a small phone.
- On the phone's Tasks screen, the search box is gone (the round search button at the top already finds tasks). In its place, a row of one-tap filters: All, High (when you have High-priority tasks) and each of your categories. Tap one to see only those tasks, tap it again or All to see everything; the filter you picked stays highlighted even when nothing is left under it, so you can always see it and clear it. Dragging tasks into a new order works when All is selected.
- On the phone's Tasks screen, each group's heading now says how many tasks are in it ("OVERDUE · 1", "TODAY · 3"), and Overdue has a "Move to Today" button that moves all the overdue tasks you can see to today in one tap, with Undo for 8 seconds (Undo leaves alone any task you've since finished, moved, set to waiting or booked). House jobs with a booked appointment stay where they are, so their booking is never cleared by accident.
- On the phone's Tasks screen, open High-priority tasks have a thin red bar down their left edge, so they stand out as you scroll. The High tag is still there, and rows still complete with a swipe (no checkboxes).
- The Net worth page is more compact, so on the phone your first group of accounts shows without scrolling. Import from Fidelity is now a round upload button in the header, beside Hide amounts and +; on the phone, Back to More and Search moved to a slim row above the title so "Net worth" never wraps. The top card now holds everything at a glance: the figure with a small 3M / 1Y / All switch beside it, a one-line change ("▲ $12,400 (+2.5%) · since Dec 1", green up, red down), a slightly shorter chart with a soft shading under the line, Assets and Debts (Debts now shows its share of Assets, like "Debts · 37% ratio"), the bar of how your assets split, and History starts. Reading a point on the chart now shows it in place of the change line. With Hide amounts on, the change line turns grey and the debt ratio and percentages stay.
- On the Net worth page, each account now shows how much it changed over the last month under its balance ("+$2,180 (1M)"). It's green when the change is good news (an asset going up, or a debt being paid down) and red when it isn't. Accounts with no new balance in the last month, like one that's out of date, and closed accounts show nothing. With Hide amounts on, it shows only dots ("•••• (1M)").
- On Net worth, the "needs updating" notice is now a red banner you can tap. It names the account and how long it's been ("Student loan out of date (2 mo)"), or says how many need updating when there are several, and tapping it opens that account straight away so you can enter a new balance without scrolling down to it. With several, it opens the one to do first (a new account with no balance, then the one updated longest ago); once you save a balance it moves on to the next, and it disappears when everything is up to date.

### Fixed
- House's job rows and Upcoming card read more accurately. A home fact with a comma in a number ("2,400 square feet") is no longer cut short, and a job now finds its fact even when the wording differs slightly (the air filter job finds "Filters"). The season's progress no longer counts last season's job finished late as done for this season. Upcoming's card only turns green once nothing is overdue, due today or waiting for a first date. Checklist's list of undated jobs is now headed "Needs dates", like its filter. On very narrow phones, job rows use the same slimmer padding as other rows.
- On the phone's More screen, the AWS dashboard card now shows what the AWS page just loaded when you come back from it, instead of what it said before you opened it.
- On the phone's More screen, Notifications & Settings now keeps up with Settings: checking again after "Unable to verify", or finding notifications were blocked, updates it straight away, and a slow check when More opens can no longer undo turning notifications on or off.
- On the phone's More screen, the small orange and green status pills (like "1 researching") are darker in Light mode so they're easier to read.
- On the phone's More screen, the House tile moves on to the new day at midnight, and Net worth no longer calls every account stale when the phone has saved your accounts but not yet their balances.
- A note that was still loading when you left Notes no longer pops open the next time you go back to Notes.
- In demo mode, Undo after snoozing a brief item now brings it back.
- On Net worth, the 3M / 1Y / All switch is easier to tap (each choice answers to a full fingertip-sized area), the chart's bottom amount no longer runs into the "Today" date under it, and the "needs updating" banner shows a long account name in full on two lines instead of cutting off how long it's been. The banner also dims when you press it.
- On Net worth, VoiceOver now reads the change line as words ("Up $12,400 (2.5%) since Dec 1", or "Up, amount hidden" with Hide amounts on) instead of reading out arrows and dots, and the Hide amounts button no longer says "pressed" alongside "Show amounts".
- On the phone's Today screen, the day bar's arrows and the × that closes the snooze choices are easier to tap: each now answers to a full fingertip-sized area around it.

### Added
- Briefings has a Mark all read button beside Search (and at the top of the Briefings page on a computer) whenever something is unread. One tap marks them all read: the dots, the "2 unread" line and the dot on the Briefings tab go, and the button hides itself. It works offline too; the app tells the server once you're back online.
- On the phone, More now ends with a small settings card: Notifications & Settings says whether notifications are on for this phone ("Push on" / "Push off") and opens Settings; Appearance switches between Auto, Light and Dark in one tap; and Calendar sync shows when the calendars last synced ("Synced 2m ago") and syncs them again when tapped.
- When the event on Up next has a call link, a `Join Meet ↗` / `Join Zoom ↗` / `Join Teams ↗` button sits right on the card, so you can join in one tap; tapping anywhere else on the card still opens the event's details.

## 2026-12-05

### Changed
- On the phone Calendar screen, removed the duplicate sync status and Sync now button from the bottom now that the sync pill is in the header.
- On the phone, Notes and House are now tabs in the bottom bar (Notes gets a dot when research or an answer is waiting), and More keeps Orders, Net worth and the AWS dashboard. Search moved from beside the tab bar to the top right of every screen (on Today, next to Settings and the theme picker). Calendar shows a short month name for another year ("Sep 2027") so its buttons fit.

### Added
- On the phone Calendar timeline, meetings with a call link now show a direct `Join ↗` button right on the event block so you can jump into Meet, Zoom, or Teams in one tap without opening the event details, and events merged across multiple calendars show a compact calendar badge (like `Work + Family`) beside the title; both automatically hide on short or side-by-side overlapping blocks so titles stay readable.
- On the phone Calendar screen, a compact sync pill now sits right next to the day's title so you can see sync status at a glance and tap to refresh without scrolling to midnight, and a scrollable calendar filter bar (`All`, `Work`, `Family`, `Personal`, `Birthdays`, `Holidays`) lets you isolate one calendar across the week strip, all-day row, and timeline.
- On the phone Calendar timeline, open focus stretches of an hour or more between meetings are now labelled quietly ("Free · 1h 55m") and update when you filter calendars, and scrolling away from the current time on Today brings up a floating "Back to now" pill above the tab bar to jump right back.
- The iPhone app now keeps its notification registration right automatically and cleans up completely on sign-out: if the server drops the phone it re-registers without prompting, if Apple changes the phone's push address it updates the single existing record in place, if you turn notifications off in iOS Settings or go offline the switch reflects it honestly ("Notifications blocked" or "Unable to verify"), and signing out (or losing your session) unregisters the phone with Apple, clears the badge, and removes delivered notifications from the lock screen and Notification Centre without waiting on a slow connection. Signing back in leaves notifications off until you turn them on again.
- Tapping a notification in the iPhone app now opens the screen it is about — a briefing, a note, Orders, a House job or the AWS page — both on a cold launch (once, so reopening later doesn't repeat it) and while the app is already open without reloading. Opening or returning to the iPhone app also clears the icon badge and records the visit so the next badge count starts fresh. The Web app is unchanged.
- Notifications now reach the iPhone app (Command): turn the existing Notifications switch on in Settings, and every notification Command Center sends (morning brief, event and task reminders, waiting follow-ups, new briefings, order updates, House bookings, research and answers, failed builds) arrives through Apple's push service, even with the phone locked and the app closed. Desktop browser notifications carry on untouched, and the temporary iPhone diagnostics section in Settings is gone.
- The iPhone app now tells you when a newer version has been deployed ("A newer version is ready · Open TestFlight"), checked when you open it, when you return to it, and every 30 minutes while it's open. Tapping it opens TestFlight so updating is two taps. Hand-built test branches and offline checks show nothing, and the web app is unchanged.

### Behind the scenes
- The iPhone app now keeps your sign-in in the iPhone's keychain instead of web storage, so you stay signed in across restarts, updates and long breaks for the full 30 days even if iOS clears web storage. Updating from an earlier build moves your existing sign-in automatically once, an unreadable keychain opens the app on your saved copies without clearing them, and signing out removes the keychain item first and stays signed in with an error if that can't be confirmed. The Web app is completely unchanged.
- Behind the scenes, the notification list now distinguishes browser devices from the iPhone app so browsers keep receiving notifications unchanged (even on older versions of the web app), and the notification sender now reads Apple's push credentials from Amplify Secrets to talk directly to Apple's push service. No new AWS table, function or service, and no added cost (Apple charges nothing for push).
- Merging a notes-only change no longer cancels an iPhone build still running from an earlier merge.
- The iPhone setup script and the go-public script now show each step's instructions first, then open its web page only when you press Enter, and no longer freeze after opening a page on Linux.
- A first piece of the iPhone app's own notification code: it can ask to notify, get the phone's address for Apple's push service, notice which notification opened the app, and set the number on its icon. A temporary section in the iPhone app's Settings shows these, and a script on the computer sends one test notification straight to Apple, so Apple's notifications can be tried on the phone before the app sends them for real. The web app is exactly as it was. Costs nothing: Apple charges nothing for push, and nothing changes in AWS.
- The groundwork for an iPhone app, Command: the same app, wrapped in a native shell, built and signed by GitHub in the cloud and delivered through TestFlight. It turns on once you've run the setup script for the Apple side (see the README's "iPhone app"). Notifications don't work in it yet. The web app is exactly as it was. Costs nothing: GitHub's build machines are free for a public repo, TestFlight is free, and nothing changes in AWS.
- Each deploy now publishes a small file naming the version it deployed, so iPhone builds can wait until the live site matches the code they're built from.
- The repo now refuses to track key files, signing files, settings files with secrets and Fidelity downloads by accident.
- Example amounts and calendar titles used in tests, the demo and the notes are now made up, ahead of the code being made public. Nothing in the app looks or works differently.
- The part of notifications that does the sending is now its own piece with tests, ready for the iPhone app to be added as a second way of delivering them. The same notifications still go to the same devices at the same times, with two small differences: a phone or browser whose notification address is gone is skipped for the rest of that run instead of being tried again for each notification, and a failure while forgetting such a device is noted in the log instead of stopping the rest of the run.

## 2026-12-02

### Changed
- Once today's brief is all clear, the brief card now collapses into a slimmer single-row green-edged bar ("Your brief · all clear") showing how many brief items you've cleared today (like "✓ 3 done") on both your phone and computer.

## 2026-12-01

### Behind the scenes
- The app's behind-the-scenes functions (notifications, calendar sync, repeating tasks, the AWS page, agent keys, the agents' connection and the nightly cleanup, plus one of Amplify's own) move from Node.js 22 to Node.js 24 at the next deploy, ahead of AWS retiring Node.js 22. Nothing else about them changes, nothing in the app looks or works differently, and the bill should stay the same. Any function added later starts on Node.js 24 by itself.
- A new check, run before merging, builds the backend on the computer without deploying it and lists every function with its Node.js version, which confirmed that this change moves only those functions' Node.js version and nothing else.

## 2026-11-29

### Added
- Set a Net worth history start date from the Net worth page ("History starts" at the bottom of the top card). It defaults to Friday, Nov 27, 2026 (when all accounts were entered), so the chart, the "Up/Down … since …" change line and agent Net worth history skip earlier partial-entry days while still carrying forward balances recorded before then. Tap it anytime to pick another day or clear it back to your first balance; the choice syncs across your devices and agents.

### Changed
- The Home tab is now first on the House page on your phone and computer.

### Behind the scenes
- One small new database table (`NetWorthSettings`, a single row) stores the Net worth history start date so the app and MCP agents share it. It costs well under a cent a month.

## 2026-11-26

### Added
- An agent that can read your Net worth can now also ask for what your accounts hold: for each open account, its holdings from the newest Fidelity file (name, symbol, shares, price, value and what you paid), largest first, with the day they're from. They're as of that day, not live prices, and holdings whose balance you've since changed are left out. It uses the same permission, now labelled "Read net worth figures and holdings", so existing keys work as they are. No Fidelity account number is ever given to an agent.
- You can undo a Fidelity choice. An account's sheet shows the Fidelity account it's linked to ("Fidelity ••0401" with Fidelity's name) and a Remove link button; after asking first, it removes only the link (the account and its balances stay), and the next file asks where that Fidelity account goes. In the review, each ignored Fidelity account has "Stop ignoring", which puts it back among the accounts to place, right there in the review.
- Import from Fidelity can now set up your accounts for you. A Fidelity account that doesn't match one of yours starts on "New account", filled in with Fidelity's name, "Fidelity" as where it's held and a kind guessed from the name (Retirement for a 401k, 403b, IRA, Roth or HSA, Cash for a cash account, otherwise Investments); change the name or kind on the row before saving. A name you already use is refused on that row until you change it or untick it. "Ignore" leaves a Fidelity account out of this and every later upload; ignored accounts are listed at the bottom of the review.
- Import from Fidelity on the Net worth page. Download the positions file from Fidelity's Positions page, pick it, and the app reads it on your device (it's never uploaded or kept) and shows a review first: each Fidelity account with its new balance, the change, what it holds, and a checkbox. Save records one balance per checked account for the day the file was downloaded, labelled "Fidelity file". The first time, you say which of your accounts each Fidelity account goes to (an account with the same name is picked for you), and the app remembers it by account number. A balance that replaces one already recorded that day, or that changes by more than 25% and $1,000, is marked so you can check it. An account Fidelity's file can't add up, or one you've closed, is skipped with the reason, and a file that isn't Fidelity's saves nothing.
- Each Fidelity upload now also keeps what your accounts held that day. An account's sheet lists its holdings, largest first, with each one's value, share of the account, number of shares and total gain or loss (when Fidelity knows what you paid), headed with the day they're from, and says when you've updated the balance since. Tap a "Fidelity file" balance in the history to see that day's holdings. A day's holdings always add up to that day's balance, so changing, typing over or deleting that balance (or an agent recording over it) removes them, and the app tells you first. Hide amounts covers them too.
- An agent can now read your Net worth, with its own key permission, "Read net worth figures": what you're worth today, what you own and owe, the total for each kind of account, each open account's balance (when it was recorded, by whom, and whether it's out of date), your closed accounts, and your Net worth at the end of each month for up to 10 years (2 by default). It can't change anything. It's separate from the recording permission and off unless you tick it when making a key, so you choose which agents may see the figures.
- Net worth accounts can be closed, reopened or deleted. Close one that has ended (a paid-off loan, a 401k rolled into an IRA) on the day it ended: it stops counting from then, its earlier balances stay in your history and chart, and it moves to a Closed list at the bottom of the page. A closed account can be reopened, and its name can be used again for a new account. Delete removes an account added by mistake, after saying how many balances go with it.
- An agent can now record a Net worth balance for you, with a new key permission, "Record net worth balances". It's off unless you tick it when making a key (keys made before today can't use it). The agent can see your open accounts' names and when each was last updated, but never any dollar amount, and it can't add, rename, close or delete an account. Its balance shows "by" the agent on the account's row and in its history. A figure more than 25% and more than $1,000 away from the account's earlier balance is refused as a likely typo until the agent confirms it, and the refusal never says what the earlier balance was.
- Hide amounts on the Net worth page. The eye button beside + swaps every dollar figure for dots (the total, the change, what you own and owe, each account, the chart's scale and the figure you touch on it, and an account's past balances), so you can open the page with someone looking. The chart's line, the percentages, names, dates and Out of date marks stay. Tap it again to show them. Your phone and computer each remember the choice, and the page opens showing amounts unless you last hid them.
- Net worth over time. The Net worth page now has a chart of your Net worth over the last 3 months, year (the default) or all time, with how much it went up or down ("Up $12,400 (1.5%) since Oct 26"). Touch or hover the chart to read the date and figure at any point. A balance can now be dated any earlier day as well as today, so you can fill in history from old statements, and each account's sheet lists its past balances, newest first, to correct or delete.
- A Net worth page (More > Net worth on your phone, Net worth in the sidebar on your computer). Add each account once (your 401k, brokerage, cash, the house, the mortgage and any loans), type its balance, and see what you're worth today: the total, what you own and what you owe, a bar showing how your money splits across Retirement, Investments, Cash and Property, and every account grouped with a subtotal. Debts are typed as the amount you owe, never as a negative number. Typing a balance again on the same day replaces the first one, even from another device. Amounts show only on this page, never on Today, in search or in a notification.
- Net worth now tells you which figures are stale. Each account has an update rhythm (every month by default, every 6 months for the house; change it in the account's sheet), and once its last balance is older than that, its row says "Out of date" with the date of that balance, and the page says how many accounts need updating. An out-of-date account still counts at its last balance.
- Net worth can remind you: "Remind me monthly" adds an ordinary "Update net worth" task due on the 1st of every month, which you can move, edit or delete in Tasks like any other. "Not now" hides the offer on that device.
- A notification when an Amplify build fails: "Build failed: Command Center" with the branch, the pull request and the build number. Tapping it opens the AWS page. It covers every app and branch; a failure that a later successful deploy has already fixed isn't sent. A newer failure on the same app and branch replaces the earlier notification. It's on by default; turn it off under Settings > Notifications > Failed builds.

### Changed
- On your phone, New task opens on the due date so you can choose a day before typing the title.

### Fixed
- On the phone, an out-of-date account's "Out of date" note was cut off when the account also showed where it's held ("Nelnet · …"). The note now has its own line under it, so it's always readable; only a long agent name after the date is shortened.
- Adding a Net worth account with a first balance while the account couldn't be saved (say you were offline) no longer leaves that balance stored on its own. The balance is now saved only once the account has been.

### Behind the scenes
- Two small new database tables hold the Net worth accounts and their balances. At this size they cost well under a cent a month.
- One more small database table remembers which of your accounts each Fidelity account goes to. It costs well under a cent a month.
- Another small database table keeps each day's holdings from a Fidelity file. It costs well under a cent a month.
- An agent key can't be named "Fidelity file", since that name marks balances read from Fidelity's file.

## 2026-11-24

### Fixed
- Two unrelated all-day events on different calendars no longer show as one just because their titles share a small word. A coworker's "Out of office" and a family "Night out" were merged over the word "out"; filler words like out, off and all, and out-of-office words like office, OOO and PTO, no longer count as a match.
- On your computer, a booked House job could be moved to Waiting with the stopwatch on its Tasks row, which took it off Today on its appointment day. Booked jobs no longer show the stopwatch, and moving a House job to Waiting or back to open from a task row now follows the same checks as its details (an archived job, or one waiting to be retried, is refused with the usual red message).
- Undo after Make it a task always brings the note or brief item back and removes the task, even on a slow connection. Before, tapping Undo before the task had saved could hide a note for good, or leave a brief item checked off, with no task either.
- The sign-in screen no longer comes up blank after an update. If it can't load (say you were signed out after a new version went out), the app switches to the new version and reloads by itself, once. If it still can't load, or you're offline, it says so with a Try again button.
- A spring or fall House job done before its usual day, because you booked it earlier or moved its date, now comes back next year instead of a few days later in the same season. Done more than a year late, it comes back on the next usual day still ahead, so it isn't overdue straight away.
- Tasks set to repeat "After completing" now come back one interval after the day you completed them, however the repeat was made. A weekly task now lands a week after the day you did it rather than on the same weekday, so finishing it early no longer brings it straight back; "every 3 months" counts three months from when you did it. Repeats with a pattern, like every weekday or the last Friday, still land on their next matching day. The repeat label now reads "Every week after done" or "Every 3 months after done".
- A brief hiccup reading your notification settings no longer sends notifications with the default settings (like a 7:30 morning brief when you've turned it off or set it for later, or event reminders you've turned off). That run now sends nothing and the next one, a few minutes later, tries again, so your brief still comes at the time you chose.
- Holidays, and birthdays from the older contacts Birthdays calendar, are each their own event again. Searching "christmas" lists Christmas Eve and Christmas Day separately, and "Same as…" or "Not the same event" on one holiday no longer applies to every other holiday. A choice on a holiday also carries over to the same holiday next year. Any such choice you made on a holiday or contacts' birthday before this fix no longer does anything; make it again if you still want it.

## 2026-11-23

### Added
- Copy calendar event notes with one tap in the event details on your phone or computer.

## 2026-11-20

### Added
- A notification when an agent books a House job: "Booked: Clean the gutters" with "Lawn Doctor · Tue, Nov 24, 9:00 AM". Tapping it opens the job in House. If the agent changes the appointment, the new notification replaces the old one. Nothing is sent for bookings you make yourself, for To book or for a cleared booking. It's on by default; turn it off under Settings > Notifications > Bookings.
- Agents can book House jobs for you. Once you've said yes to having a job booked, an agent can mark it To book (arranging it itself, with the vendor), note that it's waiting to hear back with a day to follow up, mark it booked with the appointment date and time, or clear the booking. It shows in House straight away, with which agent last changed it; if you change the booking yourself, it's yours again. Agents also see every job's booking and what it's waiting on, with the key you have; booking itself is a new permission, so existing agent keys need replacing to get it.
- Mark a House job as waiting on someone, like a vendor you've asked for a quote, from its details: who it's waiting on and, if you like, a day to follow up. House shows "Waiting on Lawn Doctor · 3 days" on the job's row and in its details. Like any waiting task it leaves Today and Tasks (it's on the Waiting tab), comes back on Today on the follow-up day with a notification, and stays in House the whole time. Marking the job booked ends the waiting, and the next time the job comes up it starts fresh.
- Book someone for a House job, from its details. Book a pro marks it To book, with who's arranging it (you or the agent) and which vendor (the job's usual one to start with). Mark booked records the appointment date and time; that becomes the job's due date and time, so it isn't overdue while it's booked and it shows on Today that day. You can mark it booked straight away without To book first, for DIY jobs too. Clear booking takes the booking and the time off and keeps the date. House shows To book or Booked on the job's row and in its details, with the vendor and the appointment. Marking it done fills in the booked vendor as who did it, and the next time the job comes up it starts unbooked. Moving a booked job to another day (Postpone, a new date, Next day or the Later button) asks first, because it clears the booking. Demo mode has one job To book and one booked.
- Agents can record who did a House job, what it cost and notes on the visit when they mark it done, the same way you can, and add or change them later, say when the invoice email arrives. If they don't say who did it, it's the job's usual vendor for a Pro job and you otherwise, as in the app. They also see who did each past visit and what it cost. Marking done with details works with the agent key you have; changing details later is a new permission, so existing keys need replacing to get it.
- Record who did a House job, what it cost and notes on the visit. When you mark a job done from its details, Who did it starts on the job's usual vendor for a Pro job and on you otherwise; pick another vendor or choose Someone else… and type a name for a one-off hire. Add or change them later from History or the job's Service history, even for a job you checked off with a swipe or a last-done date you entered; the date and the job itself stay as recorded. History shows who did each visit and what it cost, and a vendor's name stays on old visits even after you remove the vendor. The next time the job comes up it starts blank.
- Agents can keep your vendor list too: add a company when you mention one, update its number or notes, or remove it (which takes it off any job that used it). They can also say which House jobs usually use a vendor, and they see each job's usual vendor with its phone number. A vendor an agent adds shows in House > Home with its name, and a second one with the same name is turned away with the existing one pointed out. Adding and changing vendors is a new permission, so existing agent keys need replacing to get it; seeing a job's usual vendor works with the key you have.
- Spring and Fall house jobs are always scheduled. One with no anchor date of its own gets April 1 (spring) or October 1 (fall) and first comes due on the next one, so a default date never shows as overdue. The 10 seasonal jobs you already imported pick this up on their own (when you open House, or overnight); jobs where you chose a date or anchor are left alone. Clearing a seasonal job's due date brings it back to its anchor instead of Needs scheduling.
- A Home view in House for facts about your home, like the furnace filter size or the water heater's age, grouped by area (Heating & cooling, Plumbing…). Add, edit and remove them; removing asks first. A fact an agent added says which agent. Each job's details show the facts for its area, so the filter size is right there when you change the filter. They show straight away when you open the app, even offline.
- Give a House job its usual vendor. Open the job, pick one under Usual vendor, then save. The job's details then show that vendor with a number to tap to call and an address to email, and each vendor under Home lists the jobs that use it (tap one to open it). The vendor stays with the job each time it comes up. Removing a vendor says how many jobs use it, and those jobs go back to having none. An archived job's vendor can't be changed until you restore it.
- Vendors in House's Home view, under the home facts: the companies and people you hire, like Lawn Doctor, with phone, email, what they do and notes. Tap a number to call or an address to email. Add, edit and remove them; removing asks first, and a second vendor with the same name is turned away. They show straight away when you open the app, even offline.
- Agents can read your Home profile and add, edit or remove facts in it, so they look up the filter size instead of guessing and save a detail when you mention one. A fact an agent adds shows in House > Home with its name. If you already have that fact (same name in the same area), the agent is told to edit it instead of adding a second. These are new permissions: existing agent keys need replacing to get them.
- House jobs now show where they stand in their details: Overdue (in red, with how many days), Due today, Due soon (within the next two weeks), Later, or Needs scheduling when there's no date yet.
- Agents see the same status on every House job, with how many days until it's due or how late it is, and can ask for just the jobs that need attention in the next few days (overdue, coming due, or needing a date). Your current agent key already allows this.
- Change who usually does a House job. Open the job and pick DIY or Pro, then save. The change carries on to every time the job comes up after this; jobs you've already done keep the label they had, and History now shows it. Two imported jobs that said "DIY or Pro" and "DIY check; Pro if problems" keep that wording until you pick one. Agents can change it too, with the key they already have.
- Postpone a House job from its details: 1 week, 2 weeks or Pick a date. It moves the due date later without marking the job done, so nothing goes into its service history, and the schedule after it stays the same (a spring or fall job still comes back on its usual date). Agents can do the same with a new permission; existing keys need replacing to get it.
- A "Research ready" pill on Today (under the headline) when an agent has finished research on one of your notes or answered a follow-up question you haven't looked at yet. Tap it to open the note. Once you've opened it the pill goes away, on all your devices, and comes back if there's something new. With several, it says "3 research updates" and opens Notes, where those notes are marked New.
- A Delete revoked keys button under Settings > Agent keys clears revoked keys out of the list, after you confirm. Keys that still work are never touched.
- Agents can read, create and manage House maintenance jobs, including schedules, completions and service history, when their key has the new House permissions. Existing keys need to be replaced to grant those permissions.
- Search everything from any screen. On the phone, tap the round search button beside the tab bar; on a computer, click Search in the sidebar or press ⌘K (Ctrl+K on Windows) or /. One box finds tasks, events, notes, orders, house jobs, briefings and the app's pages, with the best matches first. Tap a result to open it.
- Ask an agent a follow-up question about research on a note. Once findings are in, type a question in the box under them and tap Ask. The question shows as "Waiting for an answer" until an agent replies, and the answer appears under it. The card shows the latest question; the note shows them all. Make it a task copies the questions and answers into the task's notes.
- A notification when an agent finishes research on a note or answers your follow-up ("Research ready: Winter tires"). Tapping it opens that note. It's on by default; turn it off under Settings > Notifications > Research and answers.

### Fixed
- Opening House the first time after the update no longer flashes a string of red "Couldn't save" messages while it fills in the spring and fall dates. The dates were saving fine; the app was trying each one several times at once. A save refused because something changed elsewhere now says so in plain words.
- When an agent books a House job without saying who's arranging it, the job now shows the agent as arranging it, even if you had been.
- Postponing a booked House job with Pick a date keeps the date picker open until you answer "Clear the booking?", so Cancel leaves your picked date in place.
- Agents no longer see an old booking or waiting note on a House job's past visits, and recording when a job was last done no longer copies the current booking, waiting or visit details onto that entry.

### Behind the scenes
- House jobs gained a few fields for bookings (no new table; cost: nothing).
- A new small table holds Vendors (cost: effectively nothing).
- A new small table holds Home facts (cost: effectively nothing). Saved copies on your devices are refreshed once after this update.
- The automated House screen check finds House under More on the phone again, and now checks the new status in the details.

## 2026-11-19

### Fixed
- Completing an overdue daily task on a fixed schedule brings up the next scheduled day. Finish yesterday’s task today and today’s task appears.

## 2026-11-18

### Fixed
- Turning the phone sideways while reading a briefing and then back upright no longer leaves the text enlarged. Text now stays the size the page set, both ways round.

## 2026-11-15

### Added
- Swipe left on a Done order on the phone to delete it, with confirmation before it is removed.

### Changed
- Deleting a repeating task no longer ends it: the one you delete goes, and the next one comes up on its usual schedule (deleting this week's "Water plants" brings up next week's). The delete confirmation says when the next one is due. To stop a task repeating, set its Repeat to Never instead.

### Fixed
- If the server ever fails to make the next copy of a repeating task when you complete it (for example during a brief AWS outage), it is now made automatically within a day, so the series doesn't quietly stop. Series that have really ended and tasks you've unchecked are left alone.
- Settings > Notifications no longer shows the default choices (brief at 7:30, new-briefing alerts off) when your saved ones fail to load on a poor connection, and no longer gets stuck on "Loading…". It says it couldn't load them and offers Try again, and saving no longer fails because settings already exist.
- Events that run past midnight now show on every day they cover, not just the day they start. A trip from Sunday 3 PM to Tuesday 11 AM fills Monday and shows "Until 11:00 AM" on Tuesday; on Today it's what's on now all through Monday (unless a meeting is on), counting down to when the trip ends. A late event from 10 PM to 2 AM shows as on now after midnight, counting down to when it really ends. Its details show the whole time, from start to finish.
- A repeating task no longer stops repeating when you complete it and tap Undo straight away. Completing it again now brings up the next one as usual, and tasks that had already stopped this way start repeating again the next time you complete them.
- Undoing a snooze on a brief item that had already come back from an earlier snooze (for example, one you snoozed yesterday until this morning) now keeps it on today's brief. Before, Undo made it disappear for good, and agents stopped seeing it under today.
- Completed tasks are now listed with the most recently finished first, on the phone and desktop, and keep that order while searching and as older ones finish loading. Before, they showed in no particular order.
- On the phone's Completed tab, a task finished more than six days ago now shows its date, such as "Completed Oct 5" (with the year if it was another year), instead of just a weekday that made it look like it was done this week. The desktop Completed column now adds the year too.
- Repeat rules typed as "weekly", "daily", "monthly", "yearly", "every other week" (or day, month, year) or "every fortnight" now work, in the app and when an agent adds a task. Wording that still can't be understood now explains what to type instead of an agent getting "Internal error" or the app saying "This rule can’t be used."
- Briefings you read offline now stay read: once you're back online they're marked read without opening them again. Deleting a briefing that can't be saved brings it back with the red "Couldn't delete" message instead of disappearing and quietly returning later, and a delete no longer leaves a briefing in the list that won't open. Offline with nothing saved, the Briefings screen says you're offline instead of "Loading…".
- Notifications in Settings now only say "on" when this device will actually get them. If turning them on fails (for example on a poor connection), you see a short message and the switch stays off. If the server stops sending to this device (for example because its push address expired), the app quietly signs it up again with a new address the next time it's open, and Settings updates to match. When you're offline and the app can't check, Settings says "Unable to verify notifications" (tap it to check again) instead of guessing on or off.
- On the computer, Quick add on Tasks no longer keeps yesterday's date when the page is left open overnight: unless you picked a date yourself, it moves on to the new day, so new tasks aren't added as overdue.

## 2026-11-13

### Fixed
- Settings now shows and copies the complete MCP URL, including `/mcp`, so it is ready to paste into an agent's connection settings.

### Added
- Push notifications for orders: when an agent adds an order or changes its status, your devices get a notification such as "Out for delivery: Running shoes · Nike · Arriving today". Tapping it opens Orders. Changes you make yourself in the app don't notify you. It's on by default; turn it off under Settings > Notifications > Order updates.
- Orders, under More on the phone and in the desktop sidebar: everything you've bought that hasn't arrived yet. Each order shows its status in colour (blue Ordered, purple Shipped, orange Out for delivery, red Delayed, green Arrived, grey Returned or Cancelled), the store and order number, and when it should arrive, such as "Arrives tomorrow" or "Arrives Nov 18 – 20", turning red with "3 days late" once that day has passed. Tiles at the top count each status and filter to it when tapped. Tap Track to open the carrier's tracking page (made automatically for UPS, USPS, FedEx and DHL), Mark arrived to move it to Done (with Undo), or the card to edit it. Tap + to add one.
- Agents can read, add and update orders with three new tools (get_orders, add_order, update_order), for example adding an order from a confirmation email and marking it shipped or arrived as later emails come in. They won't add the same order twice. Like other new tools, they need a key made from now on: make a new key in Settings > Agent keys for any agent that should track orders.

## 2026-11-12

### Added
- Notes, under More on the phone and in the desktop sidebar. Each note is its own card with an optional title, the text (links are tappable) and who wrote it and when. Tap + to write one, tap a card to edit or delete it. "Make it a task" opens a new task filled in with the note, due today, for you to adjust; once added, the note leaves Notes, with Undo for a few seconds.
- Agents can add notes too, with a new add_note tool. A key only gets it if it's made from now on: make a new key in Settings > Agent keys for any agent that should add notes.
- Research on notes. Switch on Research in a note and it shows "Research requested"; an agent picks it up, looks into it and posts what it found in a shaded section under the note, with its name and the time (links are tappable). Remove the findings in the note to clear them, or to have it researched again while Research is still on. Making a researched note into a task copies the findings into the task's notes. Agents use two new tools, get_research_requests and post_research, which also need a key made from now on.

## 2026-11-11

### Changed
- On the phone, the bottom tabs are now Today, Calendar, Tasks, Briefings and More. More opens House and the AWS dashboard; AWS has moved out of Settings. Desktop navigation stays the same.

## 2026-11-10

### Added
- Birthdays and holidays on your calendar. Your contacts' birthdays come in as a new Birthdays calendar (rose), and every holiday calendar you subscribe to in Google, including observances like Mother's Day and the clock changes, as Holidays (teal). They show as all-day events on Calendar and in Today's Schedule card, but don't count toward the "busy" headline or the events count. If you've already added a birthday or holiday yourself, the two show as one event with your title and notes. On desktop, each has its own on/off filter. The morning brief notification now starts with today's birthdays, for example "🎂 Mom's birthday".
- Costs by project on the AWS page. A Project menu in Costs lets you pick All projects (the default) or one project, such as Command Center, Wellbeing App or Family Photos, plus Unallocated for charges that aren't tagged with a project. The total, daily chart and By service list all switch to that project for Yesterday, 7 days and Month. Projects come from the `project` tag on your AWS resources, so only charges from tagged resources count toward a project, and only from when they were tagged. The month forecast stays on All projects; a project shows its daily average instead.
- An Apps section on the AWS page, between EC2 and Costs, listing your Amplify apps. Each card shows whether the latest deploy of its main branch is deploying, queued, deployed, failed or cancelled, what it's deploying (for example "PR #22 · t3/ec2-controls"), when it started or finished and how long it took. Deploys update the moment they start or finish, even with the page closed. Tap an app for its web address, repository, last 5 deploys, any other branches and a link to the Amplify console. It's read-only.
- Start, stop and reboot EC2 instances from the AWS page. Tap an instance for its details and the buttons. Only instances you've tagged `command-center:control` = `true` in the EC2 console get them (AWS itself enforces this). Stop and Reboot ask first, and Stop warns when the public IP will change. The page checks every few seconds while something is starting or stopping, and shows when you last started or stopped each one.
- An AWS page: your EC2 instances in every region, whether each is running or stopped, and whether AWS's health checks pass, updating live while it's open. Below that, what the AWS account cost yesterday, over the last 7 days and so far this month (with a forecast for the month), with a daily chart and a breakdown by service. On the phone it's in Settings under AWS dashboard; on desktop it's AWS in the sidebar. It's read-only for now.

### Changed
- EC2 instances, Apps and Costs on the AWS dashboard now expand and collapse independently, starting collapsed whenever you open it. Their summaries stay visible in the headings.
- Each service in the AWS page's cost breakdown now has its own colour, and keeps it when you switch between Yesterday, 7 days and Month.
- The launch screen gets out of the way sooner: about a second faster on most starts, and straight away once your saved tasks, brief and calendar are showing.

### Fixed
- In dark mode, "Starting" and "Stopping" on the AWS page now show an amber dot instead of the same green as "Running".

### Behind the scenes
- AWS costs now update once a day (6 AM) and when you tap Refresh, instead of every 6 hours, which brings what the page costs to run down to about 60¢ a month.
- Your sign-in now stays fresh for a day instead of an hour, so opening the app after a break skips a check with the sign-in service and your latest tasks and calendar arrive a little sooner.
- Quick switches to another app now skip reloading every list. The app still reloads after more than 30 seconds away or when it comes back online.

## 2026-11-09

### Changed
- The app now loads only the tasks you're working with (open ones, ones finished in the last 30 days, and home care), so it stays quick as your history grows. Older completed tasks load when you open the Completed tab, and "Delete all completed" appears once they're in.
- The app opens straight to your tasks, brief and calendar as they were last time, then updates them once it reconnects, instead of waiting on the network. It also shows them when you're offline. Signing out removes these saved copies.
- Overdue tasks on Today now show their due date in a red pill, matching the Tasks tab.
- Today's Tasks card now includes overdue tasks on phone and desktop.
- Out-of-office blocks on your work calendar ("OOO", "Out of office", "PTO" and the like) no longer show on Today, so Up next shows your real next meeting and they don't count towards a busy day. They still show on Calendar.

### Behind the scenes
- The calendar, brief, briefings and event matches now load in far fewer trips to the server (up to 1000 items at a time instead of 100), so they fill in sooner when you open or return to the app. Notifications, agents, cleanup and repeating tasks read the database the same way.

## 2026-11-08

### Added
- Settings now has Sign out, which removes saved briefings and turns off notifications on that device. Agent keys show their permissions and expiry, and you can give each agent only the tools it needs.
- Arrange your tasks your way: on the phone, touch and hold a task (on Today or the Tasks tab) until it lifts, then drag it up or down. The order shows the same on both tabs and on desktop. New tasks, and ones you move to another day, go to the bottom until you place them; repeating tasks like daily meds keep their spot each day.
- The same event on more than one calendar (say, a work install also on the family calendar) now shows as one event, with a two-colour edge and the work title first (then personal, then family). Tap it to see each calendar's version. If the app misses a pair, use "Same as…" on the event to merge it, or "Not the same event" to split one it got wrong; the choice sticks for repeating events too.
- A Sync now button next to the calendar status (bottom of Calendar on the phone, the sidebar on desktop) fetches your Google and Outlook calendars straight away instead of waiting for the next 10-minute sync.
- On the phone, pop-up sheets (event details, tasks, notes, settings and the rest) close with a swipe down, like other iPhone apps: drag from the top of the sheet, or from anywhere when it's scrolled to the top.
- Your work Outlook calendar shows in the app alongside Google: work meetings appear in blue on Calendar and Today (including repeating meetings, moved or cancelled ones, and Teams "Join meeting" links). It updates every 10 minutes from the calendar link you shared, which is kept as a private setting. The status at the bottom of Calendar says "Synced with Google and Outlook", or "Outlook sync failing" if the link stops working.

### Changed
- Sign-in requires an authenticator app. New agent keys expire after 90 days; existing keys get 30 days to rotate after their first use following this update.
- Tasks on the phone are easier to scan: each task's due date now sits in a chip on the right (red when overdue), its other details sit together in a quiet line under the title, and the row of four buttons is gone. Tap a task to see its notes, mark it as waiting, check when it was added or delete it. Swiping works as before.
- Calendar colours: work (Outlook) meetings are now blue, and your private calendar moved to a purple-blue so the two stay easy to tell apart.

### Fixed
- Briefings enforce their security rules before any supplied HTML, including unusually formatted documents. Interactive buttons and links still work.

### Behind the scenes
- Agent notes moved to `AGENTS.md`; `CLAUDE.md` now imports them.
- Agent requests have size, batch and rate limits. Hosting sends security headers, and dependency updates remove the reported critical advisories.

## 2026-11-07

### Changed
- Today on the phone is redesigned: a one-line read on your day at the top ("A busy afternoon.") with quick chips for events, tasks and anything overdue; an "Up next" card with a countdown to your next meeting and a strip of the coming hours; the brief numbered with each agent's name; and tidy Schedule and Tasks cards that list everything for the day.
- Calendar on the phone is now a proper day view, like Outlook's: the month and week stay pinned at the top, and the day is laid out hour by hour with each event as a coloured block at its time. It opens near the current time (or the day's first event), shows a line for "now", and you can swipe the timeline to go to the next or previous day. All-day events sit in a row above the hours; sync status and the Google Calendar link moved to the bottom.
- The phone app looks and feels more like a native iPhone app: the tab bar now floats as a frosted capsule above the content, with the current tab highlighted; scrolling down shows a slim frosted bar with the screen's name at the top; pop-up sheets slide up with a grab handle; rows and buttons react when you press them.
- Calendar's week strip is cleaner, like the iPhone Calendar: no boxes, the selected date in a filled circle and today in colour.
- Task rows on the phone use a pencil icon for Edit, and their buttons are a quieter grey so the task itself stands out.

## 2026-11-05

### Changed
- Calendar colours: events from the shared calendar are now green and your private calendar is blue (they were the other way round).

## 2026-11-01

### Added
- Desktop: each task on Today and Tasks has a calendar-arrow button that moves it a day later, like swiping left on the phone (tomorrow, or the next day when you're looking at another day or it's due later).

### Fixed
- Desktop Tasks: in a narrower window the bin button no longer spills past the edge of the list; less important columns hide a bit sooner instead.

## Older months

- [October 2026](docs/changelog/2026-10.md)
