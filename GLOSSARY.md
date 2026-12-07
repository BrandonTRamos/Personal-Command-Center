# Command Center

Brandon's personal command center: his day, calendar, tasks, notes, orders, home upkeep and AWS account, with outside agents reading and writing parts of it.

## Clients

**Web app**:
Command Center running in a browser. Brandon's client at a computer.
_Avoid_: Site, desktop app, PWA

**iPhone app**:
Command Center as an app built for iOS and installed on Brandon's own iPhone, not offered to anyone else.
_Avoid_: Native app, mobile app, iOS app, desktop app

**Installed web app**:
The Web app added to the iPhone's home screen.
_Avoid_: PWA, home-screen app, phone app

## House

**Job**:
One recurring piece of home upkeep, such as "Clean the gutters", with an area, a frequency and a DIY or Pro label. It lasts for good; each time it comes due is an Occurrence.
_Avoid_: Task (a Task is an ordinary to-do), item, family

**DIY / Pro**:
Who usually does a Job: Brandon himself (DIY) or a hired Vendor (Pro). It says what's usual, not what's allowed: any Job can be booked with a Vendor, and the label can be changed.
_Avoid_: Who, owner

**Occurrence**:
One time a Job comes due. A Job has at most one open Occurrence; completed ones become its Service history.
_Avoid_: Instance, current task

**Service history**:
The completed Occurrences of a Job, kept permanently. Their dates and the Job's details on them are fixed; their Service details stay editable.
_Avoid_: Log, past tasks

**Service details**:
What Brandon records about one completed Occurrence: who did it (a Vendor, or Brandon himself), what it cost, and notes on the visit. Separate from the Job's own notes.
_Avoid_: Completion notes, job notes

**Anchor**:
The date in its season that a Spring or Fall Job repeats from each year. When none is chosen, a Job gets a default one for its season (April 1 or October 1) and first comes due on the next one, so seasonal Jobs are never unscheduled.
_Avoid_: Season date

**Needs scheduling**:
The state of a Job whose open Occurrence has no due date because it has never been done and no date has been entered. It is not overdue: nothing is known yet, so the fix is to ask Brandon for a date, not to remind him to do the Job. The House screen labels these Jobs "Needs dates" (the Checklist chip and its list) and a row "Needs date".
_Avoid_: Unscheduled, overdue

**Due soon**:
A Job whose open Occurrence is due within the next 14 days, but not today. The window is fixed and doesn't change with how far ahead anyone is looking.
_Avoid_: Upcoming, coming up (the House screen's wider list)

**Seasonal rhythm**:
How many of the current season's active Spring (March to August) or Fall (September to February) Jobs have been done this season, shown on the House screen as "Fall rhythm · 3 of 5 done". A completion counts only when it falls in the season's window and its Occurrence belongs to this season by its Anchor, so last season's Occurrence finished late doesn't count.
_Avoid_: Progress, seasonal score

**Schedule coverage**:
What the House screen shows in place of the Seasonal rhythm when no active Job belongs to the current season: how many active Jobs have a due date (or are waiting on their next Occurrence) out of all active Jobs.
_Avoid_: Coverage, scheduled percentage

**Postpone**:
To move a Job's open Occurrence to a later due date without recording it as done. Not the brief's Snooze, which hides an item for a while and brings it back unchanged.
_Avoid_: Snooze, defer, skip

**Home profile**:
The facts about Brandon's house that Jobs depend on, as a free-form list of Home facts.
_Avoid_: Equipment list, house settings

**Home fact**:
One labelled fact in the Home profile, filed under a Job area, such as "Furnace filter size: 16×25×1" under Heating & cooling. Brandon or an agent can add one.
_Avoid_: Attribute, spec, equipment

### Booking a Vendor

**Vendor**:
A company or person Brandon hires for home upkeep, such as Lawn Doctor, kept once in a shared list. A Job can name the Vendor it usually uses.
_Avoid_: Contact, contractor, pro (Pro is the Job's DIY/Pro label)

**To book**:
A Job's open Occurrence that Brandon has approved for a Vendor to do and that someone now needs to arrange. Brandon can set it himself, or an agent can once he has said yes. Before approval nothing is recorded: the Job is just due or Due soon.
_Avoid_: Needs scheduling (that means no due date), approved

**Booked**:
A Job's open Occurrence with an agreed appointment date and time. The appointment is its due date and time.
_Avoid_: Scheduled, appointment set

**Booker**:
Who is arranging this Occurrence with the Vendor: Brandon or an agent. Either can.
_Avoid_: Owner, assignee

Waiting for a Vendor to reply uses the ordinary Waiting on state with a follow-up date, not a booking state of its own.

## Net worth

**Net worth**:
What Brandon owns minus what he owes, added up from the Balances of his Accounts. It is a number and its trend. What is inside an investment Account (its Holdings) is kept beside it and never changes the figure. Credit cards and belongings such as cars are left out.
_Avoid_: Portfolio, wealth, total balance

**Account**:
One thing with a dollar value that counts toward Net worth: an investment or bank account, the house, the mortgage or another loan. Each is either an Asset or a Debt. Not the AWS account or the sign-in account.
_Avoid_: Holding (that is a fund inside an investment account), item, position

**Kind**:
The one group an Account belongs to: Retirement (401k, IRAs, HSA), Investments (taxable brokerage), Cash, Property or Debt. It says how reachable the money is, not what the account holds.
_Avoid_: Type, category (that is for Tasks), asset class

**Asset / Debt**:
Which side of Net worth an Account is on: an Asset adds to it, a Debt takes away from it. Accounts of the Debt Kind are Debts; every other Kind is an Asset.
_Avoid_: Liability, loan (a loan is one sort of Debt)

**Balance**:
An Account's dollar value on a given day, recorded by Brandon or an agent. For the house it is the estimated value; for a Debt, what is still owed. It can be recorded for today or any earlier day, at most one per Account per day, and it stands until a later one is recorded.
_Avoid_: Value, amount, total

**Holding**:
One thing inside an investment Account on a given day, such as a fund, a stock, a coin or its cash, with its quantity and dollar value. Holdings come from the positions file Brandon downloads from Fidelity and say what an Account was made of that day.
_Avoid_: Position (Fidelity's word), security, asset (an Asset is an Account's side of Net worth)

**Out of date**:
An Account whose latest Balance is older than its update rhythm allows (monthly for most, every six months for the house). The Net worth figure still counts its last Balance; the mark says not to trust it fully.
_Avoid_: Stale, overdue (that is for Tasks and Jobs)

**Closed**:
An Account that has ended, such as a paid-off loan or a retirement account rolled into another. Its earlier Balances stay in the history and it counts as nothing from its closing date on. Not the same as deleting it, which removes it from the history altogether.
_Avoid_: Archived (that is for House Jobs), removed, inactive
