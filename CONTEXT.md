# Command Center

Brandon's personal command center: his day, calendar, tasks, notes, orders, home upkeep and AWS account, with outside agents reading and writing parts of it.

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
The state of a Job whose open Occurrence has no due date because it has never been done and no date has been entered. It is not overdue: nothing is known yet, so the fix is to ask Brandon for a date, not to remind him to do the Job.
_Avoid_: Unscheduled, overdue

**Due soon**:
A Job whose open Occurrence is due within the next 14 days, but not today. The window is fixed and doesn't change with how far ahead anyone is looking.
_Avoid_: Upcoming, coming up (the House screen's wider list)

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
