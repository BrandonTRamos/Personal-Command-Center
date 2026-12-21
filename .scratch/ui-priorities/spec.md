# What needs you first: Today, Tasks, Calendar, Orders, AWS and the rail

Status: ready-for-agent

## Visual reference

- [iPhone: Today, Tasks, Orders, AWS](./mockup-iphone.png)
- [Desktop Today](./mockup-desktop-today.png)
- [Desktop Tasks](./mockup-desktop-tasks.png)
- [Desktop Calendar](./mockup-desktop-calendar.png)

The mockups use demo records and set the layout, order and emphasis. Where they differ from this text, the text wins. Known differences:

- Wording from agents and tasks is shortened in places. The app always shows the full text once an item is open.
- The desktop Tasks "Added by" filter and the desktop Calendar event details aren't drawn. Both are described below.
- The meeting button is drawn with a phone icon. Keep the app's own video icon.
- Dark is drawn only for AWS on the phone. Every screen must work in both themes.

## Problem Statement

The app looks good, but it gives routine things as much room as urgent ones, so what needs me is often far down the page or in small print.

1. **Today buries my tasks.** With the demo data, the first task is 1.8 screens down on the phone (390×844) and 1.4 screens down on desktop (1440×900). Every item in Your brief is fully open, including ones that need nothing from me, and desktop Today uses one 770px column with empty space on both sides.
2. **Red means two things.** High priority and late are both red, so late tasks don't stand out.
3. **Late counts disagree.** In the demo, Today on the phone says "1 overdue" while Tasks says "2 overdue" above an Overdue group of 1. Today counts only tasks from earlier days, but the Tasks header also counts tasks past their time today.
4. **Desktop Tasks is crowded.** The Quick add form fills a third of the page, and each row shows up to five controls and details I rarely need.
5. **The desktop week can open at midnight.** One event running past midnight stretches the grid to midnight and draws tall columns through the night.
6. **Problems are hard to see on AWS and Orders.** A failed deploy is a word in a closed card's heading. On the phone, about two orders fit on a screen.
7. **The desktop rail is eight unnamed icons.** I have to hover to learn what each one is, and a dot doesn't say how much is waiting.
8. **Notes has two rough edges.** Search and + swap places compared with other phone screens, and short desktop cards stretch to match their neighbour.

## Solution

Keep the Radar look and change the order and emphasis. What needs me comes first and open, what's only informative folds away, and red is kept for late or failed.

- **Today:** Your brief separates what needs me from updates. Tasks start on the first screen, and desktop uses two columns.
- **Tasks:** late tasks share one group. High priority is an amber "High" label. Desktop gets a one-line add, quieter rows and a details panel.
- **Calendar:** the desktop week opens on my day, with events that cross midnight as bars on top and the tasks due each day.
- **Orders and AWS:** late and failed things come first, with the button I need.
- **Desktop rail:** names and counts.

## User Stories

### Priority and late, everywhere

1. As Brandon, I want red to mean only late or failed, so that I notice it when it matters.
2. As Brandon, I want high-priority tasks marked with an amber "High" label, so that I can tell important from late.
3. As Brandon, I want the label to say "High" in words, so that I don't have to rely on colour.
4. As Brandon, I want a task that is both high priority and late to show both signals, so that neither hides the other.
5. As Brandon, I want the same late count on Today, Tasks and the rail, so that I can trust it.
6. As Brandon, I want a task past its time today to count as late, so that a missed 8 AM task isn't overlooked.
7. As Brandon, I want waiting tasks never to count as late, so that things in someone else's hands don't nag me.
8. As Brandon, I want late tasks to say how late they are, such as "2 days late" or "since 8 AM", so that I don't have to work it out.
9. As Brandon using a screen reader, I want the full due date read with the late label, so that I get the exact date.

### Your brief

10. As Brandon, I want the brief to say how many items need me and how many are updates, so that I know what's left at a glance.
11. As Brandon, I want updates that need nothing from me folded into one row, so that they don't push my tasks away.
12. As Brandon, I want to open that row and check off updates, so that I can still read and clear them.
13. As Brandon, I want agents' questions always counted as needing me, so that a deadline is never folded away.
14. As Brandon, I want the brief to work as before for agents that don't mark updates, so that nothing important is hidden by mistake.
15. As Brandon on the phone, I want the first item open and the rest as single rows, so that the brief stays short.
16. As Brandon on the phone, I want tapping a row to open it and close the last one, so that only one is open at a time.
17. As Brandon on the phone, I want the next item to open once I finish the open one, so that I can work straight down the list.
18. As Brandon on the phone, I want a question's row to show its deadline, so that I know which can't wait.
19. As Brandon on desktop, I want every item that needs me open, since there's room.
20. As Brandon, I want check-off, Make task, Snooze, links, answers, Dismiss and Undo to work as they do now, so that nothing is lost.
21. As Brandon, I want the brief to say All clear once nothing needs me, even with updates left, so that I know I'm done.

### Phone Today

22. As Brandon, I want my first task visible without scrolling when the brief has three items that need me, so that Today shows my day.
23. As Brandon, I want the date, tasks due and late count in one line under the title, so that the header is short.
24. As Brandon, I want to tap the late count to open Tasks, so that I keep that shortcut.
25. As Brandon, I want the current or next event in a compact card with its join button, so that I can join a call in one tap.
26. As Brandon, I want the card to name what follows the current event, so that I can see ahead without a time strip.
27. As Brandon, I want the day switch beside Tasks and Schedule in one row, so that it takes less room.
28. As Brandon, I want swiping between days to keep working, so that my habits still work.
29. As Brandon, I want Settings in More only, so that the header keeps just Search and +.

### Desktop Today

30. As Brandon, I want Up next and Your brief on the left with Tasks and Schedule on the right, so that I see my whole day at once.
31. As Brandon, I want Tasks and Schedule both visible, so that I don't switch between them.
32. As Brandon, I want one day switch to change both, so that they never show different days.
33. As Brandon with a narrower window, I want the columns to stack in the old order, so that nothing is squeezed.
34. As Brandon, I want the latest unread briefing below the schedule, so that it's there but not in the way.

### Tasks

35. As Brandon, I want all late tasks in one Late group, including ones past their time today, so that the group matches its count.
36. As Brandon, I want Move to today to skip tasks already due today, so that the button only does something useful.
37. As Brandon, I want a task in the Late group to stay in the order I arranged, so that my order isn't lost.
38. As Brandon on the phone, I want the category chips kept, so that I can still filter.
39. As Brandon on desktop, I want to add a task by typing one line, so that adding is quick.
40. As Brandon, I want dates, times and #category in that line recognised and highlighted, so that I can see what will be saved.
41. As Brandon, I want to turn a recognised part back into plain words, so that "Read Friday Night Lights" keeps its title.
42. As Brandon, I want a line without a date to be due today, as Quick add does now, so that my habit carries over.
43. As Brandon, I want More options to open the full form with what I typed filled in, so that I can set notes, priority, repeat and reminders.
44. As Brandon, I want to press N to start a task from anywhere on desktop, so that I don't reach for the mouse.
45. As Brandon, I want each desktop row to show only the title, category, a short note and when it's due, so that the list is easy to scan.
46. As Brandon, I want row actions to appear on hover or keyboard focus, so that rows stay quiet but nothing is out of reach.
47. As Brandon on a touch screen in the desktop layout, I want the row actions always visible, since I can't hover.
48. As Brandon, I want to select a task and see and edit it beside the list, so that I don't lose my place.
49. As Brandon, I want search and the Added by filter to stay on desktop, so that I can still narrow the list.

### Desktop Calendar

50. As Brandon, I want the week to open around now or my first event, so that I don't scroll past the night.
51. As Brandon, I want events that cross midnight drawn as bars across their days, so that a trip looks like one thing.
52. As Brandon, I want each bar to show its real times, so that I know when it starts and ends.
53. As Brandon, I want early or late events within one day still shown at their times, so that nothing is hidden.
54. As Brandon, I want to see how many tasks are due each day and how many are late, so that I can plan the week in one place.
55. As Brandon, I want to click a day's tasks to open them, so that the count leads somewhere.
56. As Brandon, I want the calendar switches in the header, so that the week gets the full width.
57. As Brandon, I want to click an event for its details, so that I still have join links, merging and descriptions.

### Orders

58. As Brandon, I want orders grouped as Late, Today and Coming up, so that I see when things arrive.
59. As Brandon, I want each order in one short row with its arrival on the right, so that more fit on a screen.
60. As Brandon, I want Track and Mark arrived shown on late orders and ones arriving today, so that they're there when I need them.
61. As Brandon, I want to open any other order to track it or mark it arrived, so that no order loses those actions.
62. As Brandon, I want the status, such as "shipped" or "out for delivery", in the row's text, so that I don't lose it with the tiles.
63. As Brandon, I want orders without a date last, so that they don't get in the way.

### AWS

64. As Brandon, I want anything broken in one card at the top, so that I see it as soon as the page opens.
65. As Brandon, I want that card to open the failed deploy or unhealthy instance, so that I can act on it.
66. As Brandon, I want several problems listed together, so that one doesn't hide another.
67. As Brandon, I want no problem card when all is well, so that it keeps its meaning.
68. As Brandon, I want Apps, EC2 and Costs open when the page loads, so that I don't tap three times.
69. As Brandon, I want this to add no Cost Explorer requests, so that it costs nothing more to look.

### Desktop rail

70. As Brandon, I want page names in the rail when there's room, so that I don't guess at icons.
71. As Brandon, I want late tasks, unread briefings, new research, late orders and failed deploys counted in the rail, so that I know where to go.
72. As Brandon with a narrower window, I want the slim icon rail back, so that pages keep their width.
73. As Brandon, I want no money shown in the rail, so that my net worth and costs stay private on a shared screen.

### Notes

74. As Brandon on the phone, I want Search and + in the same order on every screen, so that I don't tap the wrong one.
75. As Brandon on desktop, I want short notes to be short cards, so that the page has no large blank areas.

### Every screen

76. As Brandon, I want all of this in Light and Dark, so that I can use either.
77. As Brandon using a keyboard or screen reader, I want folded rows to say whether they're open, so that I can use them without a mouse.
78. As Brandon with Reduce Motion on, I want no new movement, so that my setting is respected.

## Implementation Decisions

### Late and High

- One rule decides late everywhere: the existing `isOverdue` (due before today, or due today with its time passed, and neither done nor waiting). Phone Today stops working it out separately.
- The first task group holds every late task and is shown as "Late". Its internal name can stay `Overdue`. "Overdue" becomes "late" in the task counts on screen, matching Orders. Search still finds tasks by either word.
- Tasks past their time today move from the Today group to Late. Move to today considers only tasks due before today, and Undo keeps its current rules.
- Dragging to reorder stays limited to one group. Saved order still applies within each group.
- A pure function returns the late wording: "1 day late", "2 days late", or "since 8 AM" for a task past its time today. The accessible name keeps the full due date and time.
- High priority uses new amber tokens for Light and Dark with at least 4.5:1 text contrast. It is a small "High" label at the start of the row's second line. The red left bar on high-priority rows goes, and the High filter chip uses the same amber. Rows no longer show "Normal". Low keeps its quiet label.
- Brandon rejected "!!" and chose this label over a flag and a coloured edge.

### Your brief

- Brief items get one new optional field, `kind`, whose only value is `update`. A missing value means the item needs Brandon, so existing items and agents behave as before.
- The `add_summary` tool accepts an optional `kind: "update"`, described to agents as for information that needs no action. Any other value is refused with a readable error. It can't be combined with `decision`: a question always needs Brandon. `get_today` returns the field.
- The pure function that builds the day's brief returns items that need Brandon and updates separately, each oldest first as now. Both layouts use it.
- The heading counts both, such as "3 need you · 2 updates". With nothing left that needs him, it reads All clear with the smaller radar, and any updates stay as the folded row.
- The updates row starts folded whenever Today opens. The fold isn't saved.
- On the phone, one item that needs him is open at a time, starting with the oldest. Checking off, snoozing, answering, dismissing or making a task opens the next. A refresh or a newly arrived item never changes which one is open.
- A folded row shows the agent's icon, the item's text on one line, and a question's deadline or the number of links.
- A folded question sends nothing. Its current safeguards for saving, uncertainty, expiry and Snooze stay as they are, and the feedback area stays reachable.
- Notifications and the icon badge keep their current rules. Updates still count as something an agent added.

### Today

- Phone header: title, then one line with the date, tasks due and late count. The late count is a button to Tasks with a 44px target. The greeting, busy-day line, chips and gear go. Settings stays in More and Search.
- Tasks due and late don't overlap in that line, as with today's chips. In the demo that is 3 due and 2 late. The mockup's "4 tasks" is wrong.
- Phone Up next: a compact card with the current or next event, a line naming what follows, and the join button. The time strip goes on the phone and desktop. With nothing left today, it keeps its current message.
- The phone's day switch shares a row with the Tasks and Schedule switch. It shows the current day's name with next and previous arrows, and tapping the name returns to today. Add task in the header follows the selected day, as the old button did.
- Research and briefing shortcuts keep their rules and stay below the tasks on the phone.
- Desktop uses two columns at 1200px and wider, about 1.2 to 1: Up next and Your brief on the left; Tasks, Schedule and the briefing card on the right. Below that it stacks in the same order in one column.
- This reverses the earlier choice of a single centred column on desktop.
- One day switch controls both desktop cards. Up next and Your brief always stay on today. The desktop Tasks and Schedule switch goes. The Schedule card becomes a short list with free gaps, and Calendar keeps the full timeline.

### Desktop Tasks

- A pure parser turns one line plus the current time and known categories into a title, due date, due time, category and the position of each recognised part. The input draws its highlights from those positions.
- It recognises: today, tomorrow, weekday names (the next one, never today), "next" plus a weekday (that day in the following Monday-to-Sunday week), month and day ("Dec 25", "12/25", next year if already past), times ("3pm", "3:30 pm", "15:30"), and `#category`. Bare numbers are never times.
- The last date, time and category win. A time without a date means today. No date means today, following midnight as Quick add does now. `#category` matches existing categories with the current matching rule and otherwise creates one. It is one word; categories with spaces come from the full form.
- Pressing Backspace right after a recognised part, or clicking it, turns it into plain text until it's edited. A line that is only recognised parts can't be added.
- More options opens the existing Add task sheet filled in with what was recognised. The Quick add sidebar form goes. The phone keeps its sheet.
- N focuses the line on Tasks and opens the Add task sheet elsewhere on desktop. It follows the search shortcut's rules: never while typing, with a modifier key or with a sheet open.
- Selecting a task opens it in a panel beside the list, with the same fields, rules and actions as the task sheet, sharing its code. With nothing selected the list uses the full width. Where the panel doesn't fit, the sheet opens as it does now.
- Unsaved edits in the panel follow the sheet's current rules when another task is selected or it's closed.
- Search stays in the header. Added by becomes a menu beside it that shows when a filter is on.
- "Added" and the agent's name move into the panel, except that a task from an agent still names it in the row.

### Desktop Calendar

- The timeline functions split a week's events into bars and timed blocks. All-day events and any timed event covering more than one day are bars; all others are blocks. An event that ends at exactly midnight covers one day.
- Bars that cover neighbouring days join into one and are stacked so none overlap. Bars from outside the week are cut at its edges. Timed bars show their start and end.
- The hour range is worked out from blocks only. It is 7 AM to 7 PM by default and grows for early or late events.
- The grid scrolls inside its card and opens where the shared opening rule says: near now this week, else near the first event. It moves again only when the week changes or its events first arrive.
- This applies to the desktop week only. The phone day view and its midnight rules don't change.
- A row under the bars shows tasks due each day, and today's includes the late count. It uses the same per-day task rule as Today, and clicking it opens Today on that day.
- Calendar switches move to the header and stay independent. Clicking an event opens the existing event details in a dialog, replacing the side panel.

### Orders

- The status tiles and their filter go. A new pure grouping replaces grouping by status for On the way: Late, Today, Coming up. An order is in the first group that fits. Each is soonest first, with undated orders last in Coming up.
- Late uses the existing late rule plus the Delayed status. Out for delivery counts as Today.
- Late and Today rows show Track (or View order) and Mark arrived. For other orders, the order's sheet offers both.
- The mockup shows these buttons under each row in those groups. Undo, swipe to delete in Done, and the desktop Delivery details panel don't change.

### AWS

- A pure function lists problems from data already loaded: production deploys that failed most recently, and running instances failing a health check. It shares its rules with the summary on More, so the two always agree.
- The problem card sits above everything and is absent with no problems. One problem shows its name, time and commit title; several show a row each. Buttons open the existing app or instance details, plus Open app when the app has an address.
- While the first check runs, saved data is shown with its usual "checked" line. A problem never shows as current without its time.
- Apps, EC2 and Costs start open on both layouts and can still be closed. This reverses the earlier choice to start them closed. On the phone, Costs shows the month so far as one row that opens to the full section.
- The page makes no new AWS or Cost Explorer requests. It stays full screen on the phone, with Back to More and no tab bar.

### Desktop rail

- At 1200px and wider the rail is about 196px wide with names. From 900px to 1199px it stays the 84px icon rail with labels on hover, and counts become dots.
- Counts: late tasks, unread briefings, notes with new research or answers, late orders, and AWS problems. Late and failed are red and say so in words where there's room ("1 late", "1 failed"); the rest use the accent colour. Zero shows nothing. Accessible names include the count.
- Orders and AWS counts come from the copies saved on this device, as the More tiles do. The rail never queries, subscribes or starts an AWS check, and never shows money.
- Appearance moves to Settings only. Sync status shows its text beside the icon in the wide rail.

### Notes

- Search comes before + on every phone header.
- Desktop note cards use their natural height in two columns. Reading and keyboard order still follow the list.

### Data, cost and delivery

- The only stored change is the optional brief field. No tables, functions, schedules or outside services are added, and running cost doesn't change.
- Suggested order, each shippable alone: (1) late rule, High label and phone Today; (2) desktop Today and the rail; (3) the brief's `kind` field and updates row; (4) desktop Calendar; (5) desktop Tasks; (6) Orders; (7) AWS; (8) Notes.
- Until step 3 ships, every item counts as needing Brandon and no updates row appears.
- Agents must be told about `kind` before updates fold, so step 3 updates the agent setup docs.
- Each PR updates the matching reference docs, the interactive architecture page and the changelog.

## Testing Decisions

- Good tests check what comes out for a given input: which group a task lands in, what a label says, what a tool returns. They don't check component structure, class names or internal calls.
- No new kind of test is needed. Three existing seams cover the work:
  1. **Pure rules** in the shared library, with tests beside them. This is the main seam.
  2. **The MCP request handler**, which takes a whole request and returns a response, as the current server tests do.
  3. **The demo browser checks** (`scripts/radar/`), for layout and behaviour in the real app with fictional records.
- Pure rules to test:
  - Late: earlier days, past time today, exactly at the due time, waiting and done tasks; Today, Tasks and the rail giving the same count; late wording; and Move to today skipping tasks due today.
  - The brief split: missing `kind`, updates, questions, snoozed items, order, done count and All clear with updates left.
  - The one-line parser: each form it recognises, parts turned back to text, several dates, a past month and day, weekday names said on that weekday, category matching, and text that only looks like a date.
  - Week layout: events crossing midnight, ending at midnight, or starting before the week; stacking; merged events; and the hour range ignoring bars.
  - Order groups: late, delayed with a future date, out for delivery, a date window and no date.
  - AWS problems: none, one, several, a deploy running after a failure, stopped instances, and agreement with the More summary.
- MCP tests: `add_summary` with, without and with an invalid `kind`; `kind` together with `decision`; and `get_today` returning it.
- Browser checks at 390×844, 1000×844 and 1440×900 in Light and Dark, in Chromium and WebKit:
  - the first task is above the tab bar on phone Today, and in view on desktop Today at 1440×900;
  - the week opens in the daytime with the demo's camping trip and overnight migration;
  - touch targets are at least 44px and nothing scrolls sideways;
  - row actions can be reached by keyboard;
  - Reduce Motion adds no movement.
- Prior art: the tests for tasks, day view, brief, timeline, orders, More summaries and Amplify apps; the MCP server tests; and the existing Today, phone targets, decisions and house-orders browser scripts. Existing checks that expect the old layout change in the same PR.

## Out of Scope

- Changing the Radar colours, typeface, card style, tab bar or launch screen.
- Briefings, House and Net worth, apart from their names and counts in the rail.
- One-line add on the phone, and recognising priority, repeats or reminders in the line.
- Creating or editing calendar events, a month view, and dragging tasks onto the calendar.
- Letting the app guess whether a brief item needs action. Agents say so.
- Redeploying or cancelling builds from the app, and build logs.
- Changes to notifications or the icon badge.
- Dragging to reorder on desktop.

## Further Notes

- Measurements come from the demo at 9:40 AM on a Monday, with the default five brief items.
- The demo needs some items marked as updates so that the folded row can be checked. In the mockup these are the spending item and the car registration item.
- Two earlier choices are reversed: the single-column desktop Today, and AWS sections starting closed.
