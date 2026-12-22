# One look on every page, and a brief that stands out

**Status:** ready-for-agent

Scoped 2026-12-22 from mockups Brandon asked for and saw beside the current screens. It follows `.scratch/ui-priorities/` (done), which settled what comes first on each page. This one settles how it looks.

## Visual reference

Open the HTML mockup for exact sizes, spacing and colours, at the width given. Every value is inline on its element. Use the images for the before and after.

| Screen | Mockup to build to | Width | Now and proposed |
| --- | --- | --- | --- |
| Phone Today | [Light](./mockup-today.html), [Dark](./mockup-today-dark.html) | 390 | [image](./mockup-today-tasks.png), [Dark](./mockup-dark.png) |
| Phone Tasks | [Light](./mockup-tasks.html) | 390 | [image](./mockup-today-tasks.png) |
| Phone More | [Light](./mockup-more.html) | 390 | [image](./mockup-more-net-worth.png) |
| Phone Net worth | [Light](./mockup-net-worth.html), [Dark](./mockup-net-worth-dark.html) | 390 | [image](./mockup-more-net-worth.png), [Dark](./mockup-dark.png) |
| Desktop Today | [Light](./mockup-desktop-today.html) | 1440 | [proposed only](./mockup-desktop-today.png) |
| Every page | [Shared rules](./mockup-shared-rules.html) | 1440 | [proposed only](./mockup-shared-rules.png) |

How to use them:

- Match what they look like, not how they're written. Build with the app's own components, icons and tokens, and never copy their inline styles or fixed heights.
- For a screen or theme that isn't drawn, use the shared rules and the nearest mockup. Dark Tasks, More and desktop Today take their colours from the Dark mockups.
- Compare the finished screen with its mockup at the same width, in demo mode on the fixed day the browser checks use. The records are the same, so they line up. Put both images in the pull request.

In the paired images, the left of each pair is the app on 2026-12-22 and the right is the proposal. All of them use demo records. The mockups set the layout, order, colour and emphasis. Where they differ from this text, the text wins. Known differences:

- The folded brief titles are shortened by hand. Real ones come from agents and are cut with an ellipsis, as now.
- The monthly reminder and the rest of Net worth below Retirement aren't drawn. They stay.
- Research, meeting join buttons, empty states and Undo aren't drawn. They stay, in the new style.
- The desktop note, reminder and move-to-tomorrow buttons on task rows aren't drawn. They stay.
- Calendar, Briefings, Notes, House, Orders, AWS, desktop Tasks and the sheets aren't drawn. They get only the shared rules below.

## Problem Statement

The app puts the right things first, but each page was styled in its own round of work, and the small differences add up.

1. **Titles jump.** On the phone, the page title starts at seven different heights, from 20px to 86px down the screen. It moves as I go from page to page.
2. **Green means everything.** Buttons, chosen filters, the open page, links and unread dots are all green, so green doesn't tell me what I can press.
3. **Red still leaks.** Red is meant only for late or failed, but More shows a new research answer in red, and Net worth shows an Out of date Account in red.
4. **There are too many text styles.** The main screens use 25 text sizes, from 10px to 40px, and the styles hold 27 weights. Small text is squeezed, so "2 days late" reads as "2days late".
5. **The same control looks different.** The switch between views has three styles: pale green on Today, white on Tasks and solid green on Net worth. Row details mix pills and plain words at slightly different sizes and heights.
6. **The brief is pale.** Your brief is the most important thing on Today, and it's a light tint between other light cards.
7. **More needs decoding.** Orders shows four coloured dots and AWS shows one red dot, where words would say what's wrong.

## Solution

Keep the Radar look, its typeface, its radar and what each page puts first. Give every page the same few rules, and give the brief the one bold surface.

- **Every page:** one title position on the phone, one job for each colour, seven text sizes, one switch and one style of row details.
- **Your brief:** a deep green radar panel in Light and Dark, with "3 need you" as its heading.
- **Today:** Up next becomes one quiet line, on the phone and on desktop.
- **Tasks:** group names sit outside the cards, so more tasks fit.
- **More:** one list that says "1 late" and "1 failed" in words.
- **Net worth:** a larger figure and chart, with Accounts still starting on the first screen.

## User Stories

### Every page

1. As Brandon on the phone, I want every page title at the same height, so that nothing jumps when I change pages.
2. As Brandon on the phone, I want Back beside the title on pages under More, so that it doesn't take a row of its own.
3. As Brandon on the phone, I want each page's header buttons on the title's row with + last, so that my thumb finds them in the same place.
4. As Brandon, I want green to mean something I can press or something new, so that I can tell what's active.
5. As Brandon, I want whatever is selected to turn dark, so that I can see which filter, view or page I'm on without mistaking it for a button.
6. As Brandon, I want red in lists and counts to mean only late or failed, so that red always deserves a look.
7. As Brandon, I want amber to mean high priority or Out of date, so that I can tell "important" and "needs updating" from "late".
8. As Brandon, I want every status said in words as well as colour, so that I never have to decode a dot.
9. As Brandon, I want the same text sizes on every page, so that the app feels like one thing.
10. As Brandon, I want small text at normal spacing, so that words don't run together.
11. As Brandon reading on my phone, I want no text smaller than 12px, so that I can read it at arm's length.
12. As Brandon, I want every switch between views to look the same, so that I know what it does wherever I see it.
13. As Brandon, I want row details as plain words on one line at one height, so that rows are calm and easy to scan.
14. As Brandon, I want High to stay a word in amber, so that I still see priority without a pill.
15. As Brandon, I want all of this in Light and Dark, so that neither feels like the lesser version.
16. As Brandon with larger text, I want headers, tabs and switches to wrap or shorten instead of overlapping, so that I can still use them.
17. As Brandon using a keyboard, I want a visible focus ring on every surface, including the dark brief, so that I know where I am.
18. As Brandon using a screen reader, I want names, counts and selected states read as they are now, so that a visual change costs me nothing.
19. As Brandon with Reduce Motion on, I want no new movement, so that the app stays still.

### Your brief

20. As Brandon, I want the brief to be the one bold panel on Today, so that my eye lands there first.
21. As Brandon, I want its heading to say how many things need me, so that the most useful fact is the largest.
22. As Brandon, I want to see which agent each open item came from, so that I know how much to trust it.
23. As Brandon, I want the most useful action on an item to stand out, so that I can act without comparing buttons.
24. As Brandon, I want an agent's own link to be that action when there is one, so that "Open inbox" comes before "Make task".
25. As Brandon answering a question, I want its answers to look equal, so that the app isn't nudging me toward one.
26. As Brandon, I want each answer in full, so that I know exactly what I'm agreeing to.
27. As Brandon, I want reference links, Snooze and Dismiss on a question to look quieter than its answers, so that I don't press one by mistake.
28. As Brandon on the phone, I want folded items, the updates row and their order to work as now, so that my habits carry over.
29. As Brandon, I want the radar larger but never behind words, so that it gives the page character and stays out of the way.
30. As Brandon, I want the radar to keep its sweep, contacts and progress ticks, so that it still shows how the day is going.
31. As Brandon, I want All clear to look finished rather than empty, so that I know I'm done.
32. As Brandon, I want Undo, Snooze choices and save problems to be readable on the dark panel, so that I can recover from a slip.

### Today

33. As Brandon, I want the current or next event in one line, so that I know where I should be without a card.
34. As Brandon, I want that line to say what follows, so that I can see ahead.
35. As Brandon, I want to tap that line for the event's details, and to join a call from it, so that I lose nothing.
36. As Brandon, I want to know when nothing else is on my calendar, and what tomorrow starts with, so that I can relax or plan.
37. As Brandon on the phone, I want at least my first two tasks in full on the first screen when three things need me, so that Today shows my day.
38. As Brandon at a computer, I want the brief beside my tasks and schedule, so that I see the day at once.
39. As Brandon at a computer, I want the event that's on now marked in Schedule, so that I can find my place in the day.
40. As Brandon at a computer with a narrower window, I want the columns to stack in the order they have now, so that nothing is squeezed.

### Tasks

41. As Brandon on the phone, I want group names outside the cards, so that more tasks fit on a screen.
42. As Brandon, I want the Late group's name in red, so that I can find it while scrolling.
43. As Brandon, I want notes, reminders and repeats to stay visible on phone rows, so that I don't have to open a task to know about them.
44. As Brandon on the phone, I want swiping, dragging to reorder and opening a task to work as now, so that only the look changes.
45. As Brandon at a computer, I want the same group headings and row details on desktop Tasks, so that both layouts match.

### More

46. As Brandon, I want one row for each page, in a fixed order, so that I learn where each one is.
47. As Brandon, I want each row to say what's waiting in words, so that I know what's wrong before I open it.
48. As Brandon, I want the words to match the desktop rail, so that both tell me the same thing.
49. As Brandon, I want new research to look new rather than wrong, so that red keeps its meaning.
50. As Brandon, I want no Net worth amount on More, so that I can open it with someone beside me.
51. As Brandon, I want Settings, Appearance and Calendar sync to stay under the list, so that they're still one tap away.
52. As Brandon, I want a page I haven't opened on this device to describe itself, so that an empty row isn't confusing.

### Net worth

53. As Brandon, I want the total larger with its cents quieter, so that I read the number that matters.
54. As Brandon, I want a taller chart, so that I can see the shape of the year.
55. As Brandon, I want the amounts beside the chart kept, so that I can read its height.
56. As Brandon, I want Assets against Debts drawn as one bar, so that I see the balance between them.
57. As Brandon, I want Hide amounts beside the total, so that the control is next to what it hides.
58. As Brandon hiding amounts, I want every figure hidden that is hidden now, so that a new layout doesn't leak one.
59. As Brandon, I want an Out of date Account in amber, so that it reads as a chore and not a failure.
60. As Brandon, I want to change when history starts from beside the period switch, so that it's still there without a row of its own.
61. As Brandon, I want Search, Import and + to stay in the phone header, so that I don't have to look for them.
62. As Brandon, I want Retirement and its first Account on the first screen, so that I can start checking Accounts without scrolling.

### Delivery

63. As Brandon, I want the shared rules shipped before the page changes, so that every page improves early and later work has something to build on.
64. As Brandon, I want each step to leave the app finished, so that I never use a half-changed screen.
65. As a coding agent, I want the rules written down and checked, so that the next feature doesn't add a 26th text size.

## Implementation Decisions

### Colour

Mockup: [shared rules](./mockup-shared-rules.html), second column.

- Each colour has one job:

| Colour | Means | Used for |
| --- | --- | --- |
| Green | Press it, or it's new | Buttons, links, unread dots, counts of new things, switches that are on, money going the right way |
| Dark | Selected | The chosen view, filter chip or day |
| Red | Late or failed | Late Tasks, Jobs and orders, failed deploys, unhealthy instances |
| Amber | High priority, or Out of date | The word High, its filter chip, Out of date Accounts |
| Radar green | Your brief | The brief's panel, and nothing else in the app |

- Red also keeps three standard uses outside lists and counts: errors and failed saves, delete and other destructive buttons, and money going the wrong way on Net worth.
- There are two strengths of "selected". A chosen view, chip or day is filled dark with light text in Light, and filled light with dark text in Dark. The open page in the tab bar and rail, and the open item in a list, get a neutral grey fill with normal text.
- A selected High chip follows the same rule as any other chip. Unselected, its word stays amber.
- Today's date in Calendar keeps its green mark, since it says "now" and not "selected". The chosen day is dark. When they're the same day, dark wins and the current-time line stays green.
- Calendar colours, order pictures, briefing covers and the colours of the Asset mix don't change.
- New colours are tokens with a Light and a Dark value, as the colour check requires. These come from the mockups, and every pair of text and background passes 4.5:1:

| Token's job | Light | Dark |
| --- | --- | --- |
| Selected fill / its text | `#13222d` / `#ffffff` | `#f2f5f8` / `#13222d` |
| Switch track and soft selection | `#e6ecef` | `#253039` |
| Brief panel | `#0b3b30` | `#0f3a30` |
| Brief text / quiet text | `#ffffff` / `#a9d3c4` | same |
| Brief main action / its text | `#77edbd` / `#0c241d` | same |
| Brief other actions | `#1a5043` | same |
| Brief lines | `#27574b` | same |

- Existing tokens that nothing uses afterwards are removed in the same change.

### Text, corners and spacing

Mockup: [shared rules](./mockup-shared-rules.html), third column.

- There are seven text sizes: 12 small labels, 14 details, 16 row titles and normal text, 20 section headings, 30 phone page titles, 36 desktop page titles and 44 the Net worth total. They're tokens, and styles use the tokens.
- The brief's heading uses the page title size of its layout. The Net worth total is 44px on both layouts.
- There are three weights: 500 for reading, 600 for row titles and controls, 700 for headings and figures.
- Text under 20px has no letter spacing. Larger text is tightened slightly. The all-capitals labels become sentence case at normal spacing.
- The corner sizes are 22px for the brief, 18px for cards, 13px for switches and fields, 10px for what's inside them, and fully round for chips, round buttons and the tab bar. Sheets and small drawn shapes, such as calendar events and chart bars, may keep their own.
- Tab bar labels go from 10.5px to 12px. This was measured: five tabs fit at 375px, also with text 25% larger.
- Not covered: the content of a briefing in its sandboxed reader, the sign-in screen, and the launch screen.

### Page header on the phone

Mockups: [Today](./mockup-today.html) for a tab, [Net worth](./mockup-net-worth.html) for a page with Back and three buttons.

- One shared header component draws the title row on every phone page: Back when the page is under More, the title, one line of summary, and up to three round 44px buttons with + last.
- The title starts 28px down, or 8px below the safe area when that's lower, which is where Today, Tasks and More have it now.
- Back is an arrow beside the title with a 44px target and the accessible name it has now. The separate Back rows go.
- The title fits on one line at 375px at normal size. The summary wraps under it instead of running beneath the buttons. With enlarged text the title may wrap too, but nothing scrolls sideways.
- Buttons on each page stay the ones there now, in this order: page-specific, Search, then page-specific with +. Net worth is the only page with too many, so Hide amounts moves beside the total. It keeps Search, Import and +.
- AWS stays full screen, with Back returning to More. It uses the same title position.
- Desktop headers keep their position, which is already the same everywhere, and take the shared title size.

### Switches, chips and rows

Mockups: [shared rules](./mockup-shared-rules.html), fourth column, and [Tasks](./mockup-tasks.html) for chips and rows in use.

- One switch style replaces the three: a grey track with the chosen part filled dark. It covers every switch between views, periods and options, including those in sheets and Settings. On/off toggles and checkboxes don't change.
- Targets stay at least 44px tall, stretched beyond the drawn shape where needed, as now.
- Row details are one line of 14px words separated by dots or a small icon, all on one baseline: High, category, repeat, reminder, note, agent. No pill surrounds them. How late something is sits at the right in red words, also without a pill.
- The existing accessible wording stays, including the full due date read with the late label.
- Phone task rows still have no checkbox. Swiping completes them, as decided before.

### Your brief

Mockups: [phone](./mockup-today.html), [phone in Dark](./mockup-today-dark.html) and [desktop](./mockup-desktop-today.html), which also shows a question with its answers.

- The panel is radar green in both themes, with the same content, order and rules as now: what counts as needing Brandon, one open item on the phone, every item open on desktop, the folded updates row, expiry, Undo and uncertain saves.
- "Your brief" becomes a small label over the heading, which is the count that needs him ("3 need you") or "All clear". The number of updates is said once, in the updates row. The done count stays available to screen readers as now.
- An open item shows its agent, then its text, then its actions. The phone keeps the round check-off at the end of the action row. Desktop shows it as a Done button in that row.
- Exactly one action on an ordinary item is filled: the agent's first link if it has one, else Make task. The rest are quieter.
- A question's answers all look the same, in full and in the order given. None is filled. Its reference links, Snooze and Dismiss follow as text buttons.
- Buttons are drawn 44px tall in place of the 28px pills with stretched targets.
- The radar moves to the top right corner, larger, with part of it past the panel's edge. It never overlaps text, at any supported width or with enlarged text. It shrinks or hides before it would.
- It keeps its 5.2 second sweep, contacts and ticks, each moving part as its own drawing, and stays still with Reduce Motion. Contacts sit only in the part that shows, and the progress ticks fill from the start of the visible edge, so neither is lost past the corner.
- All clear keeps the panel at a smaller height with the smaller radar.
- Focus rings, Undo, Snooze choices and saving messages inside the panel use the brief's own colours.

### Today

Mockups: [phone](./mockup-today.html), [phone in Dark](./mockup-today-dark.html) and [desktop](./mockup-desktop-today.html).

- Up next loses its card on both layouts and becomes one line: a dot in the calendar's colour, the event, its countdown, and what follows at the right. A merged event shows both calendars' colours in its dot.
- The line is at least 44px tall and opens the event's details. Join stays beside it as its own link. With Join showing, what follows moves to a second line.
- Long names are shortened with an ellipsis, the following event first. The countdown is never cut.
- With nothing left today, the line says so and names tomorrow's first event.
- The rules for which event is next, what follows and the countdown don't change.
- Desktop keeps two columns at 1200px and wider, now of equal width, with Up next and the brief on the left. Below that they stack in today's order.
- Desktop Schedule tints the event that's on now and says when it ends, when the day shown is today.
- Headings for Tasks and Schedule on desktop sit outside their cards, as in Tasks.

### Tasks

Mockup: [phone](./mockup-tasks.html). Desktop headings follow [desktop Today](./mockup-desktop-today.html).

- Group headings move outside the cards on both layouts, with the count beside the name. Late is red. Move to today stays on Late's heading.
- Groups, order, filters, reordering, swipes, search and the desktop details panel don't change.
- Late, Today and Tomorrow, with two tasks each, fit above the tab bar at 390×844.

### More

Mockup: [phone](./mockup-more.html).

- One card with five rows replaces the tile grid and the AWS card: Notes, House, Orders, Net worth, AWS. The order never changes. This reverses the tiles chosen in `.scratch/more-and-tabbar-redesign/`.
- Each row has an icon in the text colour, the page's name, a short description, and at the right what's waiting.
- The summary rules for More return one shape for every page: a description and an optional status with its words and one of three tones, new, late or failed, and out of date. This replaces the order dots, the AWS tone and the mix of badge tones.
- Status words for Notes, Orders and AWS come from the same rules as the rail's counts, so they can't disagree. Notes says "1 answer" or "2 new", House says "1 overdue", Orders "1 late", Net worth "1 out of date" and AWS "1 failed", "1 unhealthy" or "2 problems". With nothing waiting, there's no status.
- "Stale" goes, following the glossary's Out of date.
- States that aren't late, new or out of date, such as researching, booked and deploying, move into the description.
- Everything More never does stays true: no Net worth amounts, no queries, no subscriptions and no AWS check. It reads the copies saved on the device.

### Net worth

Mockups: [phone](./mockup-net-worth.html) and [phone in Dark](./mockup-net-worth-dark.html). Desktop keeps its two columns and takes the same pieces.

- The figure, change line, chart, period switch and totals leave their card and sit on the page. Accounts keep a card for each Kind, with the Kind's name and subtotal outside it.
- Cents are drawn smaller and quieter but always there, so totals still add up exactly.
- The chart is about 150px tall on the phone. It keeps its amounts at the side, its reading by touch, hover and arrow keys, and its tone by direction.
- Assets and Debts are one bar over their two figures. The Debt ratio stays beside Debts. Asset mix stays where it is on each layout.
- History starts becomes a 44px calendar button beside the period switch. Its accessible name includes the current value, such as "History starts: Nov 27".
- The Out of date banner and row marks turn amber and keep their clock, words and action.
- Hide amounts covers the figure and its cents, the change, the chart's amounts, both totals, subtotals, Balances and monthly changes, as now.
- The monthly reminder card stays below the banner. With it declined, Retirement and its first Account still fit above the tab bar at 390×844.

### Other pages

- Calendar, Briefings, Notes, House, Orders, AWS, desktop Tasks, Search, Settings and every sheet get the shared rules only: colour, text, switches, row details and, on the phone, the header. Their layout and content don't change.

### Order of work, data and cost

- The work lands in this order, each step at least one pull request and complete by itself:
  1. Colour and text tokens, the switch, chips and row details, on every page.
  2. The shared phone header, on every page.
  3. Your brief and Up next, on both layouts.
  4. Tasks headings.
  5. More.
  6. Net worth.
- The work is split into 12 tickets in `issues/`. Each names the tickets that block it, and those replace any looser order above.
- Net worth takes its text sizes in its own ticket, so it isn't restyled twice. The last ticket turns the shared rules into a check on every pull request.
- Nothing stored changes. There are no new tables, functions, schedules, agent tools, outside services or packages, and running cost doesn't change.
- The web app and the iPhone app share all of it. Neither gets its own version.
- Each pull request updates the matching reference docs, the architecture page where a feature's description changes, and the changelog. The tab label, Net worth figure size and Back row rules in the reference docs are replaced, not added to.

## Testing Decisions

- Good tests check what someone sees or what a rule returns: where the title is, whether a task is in view, what a row says. They don't check class names, component structure or which token a style uses.
- No new kind of test is needed. Two existing seams cover the work:
  1. **The running app in demo mode, in a real browser.** This is the main seam, since almost everything here is visual. It's also the highest one available.
  2. **Pure rules** for More's summaries, with their tests beside them. They're the only logic that changes shape.
- One new browser check covers the shared rules across all ten phone pages and nine desktop pages, in Light and Dark:
  - every phone title starts at the same height, with and without a safe area;
  - every visible text size is one of the seven, apart from the exceptions named above;
  - chosen views, chips and days share one fill, and it isn't green;
  - text passes 4.5:1, including inside the brief;
  - nothing scrolls sideways at 375, 390, 900 and 1440px, or with text 25% larger;
  - header buttons and Back are at least 44px.
- It joins the browser checks on every pull request only once it has passed 10 times in a row on GitHub, as the rule for those checks says. It should finish in about a minute. If it can't, Light on the phone runs on every pull request and the rest by hand.
- Existing browser checks are updated in the pull request that changes what they expect:
  - Today: the first two tasks clear the tab bar, the Up next line in each of its states with and without Join, equal desktop columns, the brief's heading and buttons, and the radar staying clear of text;
  - the brief's folding, questions, expiry, Snooze and motion checks, whose behaviour must pass unchanged;
  - Tasks: groups, swipes, reordering and the late label's contrast;
  - More: five rows, their words, no dollar sign in the Net worth row, and the summaries refreshing;
  - the rail, phone targets and readability checks;
  - Net worth: hiding amounts leaves no figure showing, and the first Account is in view.
- Pure tests for More's summaries: each page with nothing saved, nothing waiting, one thing and several; new research and answers; overdue and booked Jobs; late and Delayed orders; Out of date Accounts; failed deploys, unhealthy instances and both; and agreement with the rail's counts for the same records.
- By hand before each merge: the screen beside its mockup at the same width, WebKit, Reduce Motion, keyboard focus inside the brief, and the page on Brandon's iPhone for the header and brief.
- Prior art: the existing Today, brief folding, decisions, More, rail, late, phone targets, readability and Net worth scripts, and the tests for More's summaries and the rail's counts.

## Out of Scope

- New features, new pages, or different information on any page.
- Changing the typeface, the app icon, the tab bar's shape or its five tabs, or the launch and sign-in screens.
- A new layout for Calendar, Briefings, Notes, House, Orders, AWS or desktop Tasks.
- Checkboxes on phone task rows.
- A choice of accent colour or text size in Settings.
- What agents send, how brief items are sorted, and notifications.
- How a briefing looks inside its reader.
- Making task checkboxes one shape: round on desktop Today, square on desktop Tasks.

## Further Notes

- Brandon asked for all the proposed changes in this spec. That settles the two choices left open with the mockups: the brief is dark green in place of mint, and More is a list in place of tiles.
- Measurements are from demo mode on a fixed day, Friday, December 11, 2026 at 9:41 AM: title heights at 390×844, and text sizes over all ten phone pages and nine desktop pages. The 27 weights are the values written in the styles.
- After the mockups were first shown, five things were put back that they had dropped by mistake: the agent's name on the phone's open item, Search in the Net worth header, amounts beside its chart, "tasks" in "3 tasks due", and Up next on desktop.
- Earlier choices this reverses: More's tiles and coloured icons, the pale brief with its lavender Up next card, the "High" and late pills, the 10.5px tab labels, the 34px and 40px Net worth figure, its separate Back row, and desktop Today's 1.2 to 1 columns.
- Earlier choices it keeps: no checkboxes on phone tasks, the radar and its motion, no amounts on More, red for late or failed, and what each page shows first.
