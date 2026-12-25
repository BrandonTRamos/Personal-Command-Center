# Good tests

Made 2026-12-24 from the 30 days before it: every CI run on a pull request, every failed deploy, and the test runs in local agent sessions.

## Caught a mistake

A test that was already committed, failed, and was made to pass by fixing the code.

- `scripts/iphone/deployed.test.ts`: is all in the list, with every file of this repo that it bundles. On 2026-12-12 it caught a new file that the functions bundled and the iPhone release's wait didn't know about.

No test failed on a pull request in CI in those 30 days. Other local failures were new tests written before their code, tests changed along with a planned change, or false alarms.

## Guard a fixed bug

115 tests added by a commit that fixed a bug or a review finding, with that commit.

### `amplify/functions/agent-keys/script.test.ts`

- offers every tool in policy.ts and defaults to the same tools as a key made without a list (`92017c1`)

### `amplify/functions/notify/deliver.test.ts`

- reads records with no kind, as the Web app saves them, as web push devices (`e5b0af9`)

### `amplify/functions/notify/webPush.test.ts`

- words a failure with no status by its message, never as [object Object] (`1ea5373`)
- never puts the device's push address or keys in the reason (`1ea5373`)

### `amplify/functions/task-repeat/series.test.ts`

- adopts a next occurrence that exists without being recorded (`e5b0af9`)

### `scripts/check-runner.test.ts`

- reads npm’s record of what is installed (`4b98d10`)

### `scripts/color-tokens.test.ts`

- an id in a selector is not a color, whatever comes before it (`4b98d10`)
- a string or an address in a stylesheet hides no color after it (`4b98d10`)
- what only looks like a comment in a component hides no color after it (`4b98d10`)
- a color in a component’s comment is not a fixed color, wherever the comment is (`4b98d10`)
- refuses a fixed hex color in a stylesheet, naming the file, line and fix (`3741762`)
- a color token may hold fixed colors, over several lines too (`3741762`)
- using a token beside a fixed color, or as a fallback, does not excuse it (`3741762`)
- a comment with a reason excuses its own line, or the next one when it stands alone (`3741762`)
- a comment without a reason excuses nothing (`3741762`)
- leaves alone what only looks like a color (`3741762`)

### `scripts/doc-limits.test.ts`

- a missing file is found inside quotes, brackets and options too (`4b98d10`)
- a doc may point to a line, a range of lines or a heading in a file (`4b98d10`)

### `scripts/iphone/clientBuilds.test.ts`

- folds away every check for the iPhone build, and drops the modules only it uses (`b85f31b`)

### `src/lib/awsProblems.test.ts`

- opens the app’s details, and the app itself when it has an address (`9b3438d`)
- opens the instance’s details, by its ID when it has no name (`9b3438d`)

### `src/lib/booking.test.ts`

- no longer counts a done occurrence as Booked (`709736d`)

### `src/lib/briefingPreview.test.ts`

- turns the page into plain text with a read time at about 220 words a minute (`e3cec98`)
- leaves out the head, styles, scripts, noscript, drawings and comments (`e3cec98`)
- has no deck or read time for a page with no prose (`e3cec98`)
- decodes entities once, and keeps words apart across blocks and line breaks (`e3cec98`)
- keeps a word whole across inline tags (`e3cec98`)
- skips a leading heading that repeats the title, ignoring case, spacing and punctuation (`e3cec98`)
- cuts a long deck on a word, near 160 characters, with an ellipsis (`e3cec98`)
- drops a comma or semicolon left at the cut, and cuts mid-word only when a word runs on (`e3cec98`)
- reads a page whose head is never closed, or that has a title and no head (`e3cec98`)
- keeps words apart across links, spans and buttons, joining only formatting tags (`e3cec98`)
- leaves out template contents and keeps a ">" inside a quoted attribute out of the text (`e3cec98`)
- leaves a character reference to half a surrogate pair as written (`e3cec98`)
- reads 350 KB of unclosed %s quickly (`e3cec98`)

### `src/lib/briefings.test.ts`

- says whether the hero is unread or just the latest, with its category when it has one (`e3cec98`)
- names the agent with the day and time, today included (`e3cec98`)

### `src/lib/eitherWrite.test.ts`

- updates first when a row was loaded, creating it if another device deleted it (`92017c1`)
- creates first when the server said there was none, updating if another device made it (`92017c1`)
- falls back when the write was refused because the row appeared or vanished (`92017c1`)
- does not fall back on other errors or success (`92017c1`)
- makes only the first write when it saves (`92017c1`)
- makes the other write when the row appeared or vanished since it was read (`92017c1`)
- gives back any other refusal without trying again (`92017c1`)

### `src/lib/fidelityFile.test.ts`

- reads a file with no blank line after its table: the legal text and download line aren’t accounts (`1da5c06`)
- finds the download line wherever it is, even above the table (`1da5c06`)

### `src/lib/fidelityLinks.test.ts`

- uses its Account’s name, else Fidelity’s name for it, and never its number (`1da5c06`)

### `src/lib/fidelitySave.test.ts`

- saves each row’s new Account, then its link, then its Holdings, then its Balance (`1da5c06`)
- starts every row at once, in the review’s order, so one row never waits on another (`1da5c06`)
- saves nothing else for a row whose new Account fails; the other rows stand (`1da5c06`)
- records no Holdings or Balance when the link fails, and no Balance when the Holdings fail (`1da5c06`)
- counts only the Balances that saved (`1da5c06`)
- skips what a row doesn’t have: an existing Account, an unchanged link, no Holdings, an ignore with only its link (`1da5c06`)
- reports a failed ignore or name refresh, though it records no Balance (`1da5c06`)
- counts the accounts updated, says when only choices were remembered, and says nothing when every Balance failed (`1da5c06`)

### `src/lib/fidelityUpload.test.ts`

- skips a linked Account whose Kind was changed to one that can’t take a file, saying how to fix it (`1da5c06`)
- refreshes Fidelity’s name on ignored and skipped links too, writing only the name and only when it changed (`1da5c06`)
- hides quantities and values while amounts are hidden, with the Account sheet’s dots (`1da5c06`)

### `src/lib/hideAmounts.test.ts`

- hides the change line’s amount (in words, not dots read aloud) but keeps its direction, percentage and day (`ec5c007`)

### `src/lib/netWorth.test.ts`

- is false when the sheet saves what the Account already has, incl. its Kind’s default rhythm (`92017c1`)
- is true when the name, Kind, where it’s held or rhythm changes (`92017c1`)
- names an Account in messages, cut to 40 characters (`92017c1`)

### `src/lib/netWorthChart.test.ts`

- says "amount hidden" to screen readers instead of reading out the dots (`ec5c007`)

### `src/lib/netWorthClosed.test.ts`

- gives no number of days of Holdings while they aren’t known (still loading, or they couldn’t be loaded) (`1da5c06`)

### `src/lib/netWorthOutOfDate.test.ts`

- is off until turned down, then stays turned down (`92017c1`)
- still works when the browser won’t store it (`92017c1`)

### `src/lib/netWorthRows.test.ts`

- turns empty fields into unset ones (`92017c1`)
- keeps where it’s held, a known rhythm and the closing day (`92017c1`)
- leaves out an Account with an unknown Kind and ignores an unknown rhythm (`92017c1`)
- turns an empty source (Brandon’s own) into an unset one (`92017c1`)
- creates a new day’s Balance, writing only its stored fields (`92017c1`)
- updates the day’s Balance it replaces (`92017c1`)
- makes the other write when another device created or deleted that day’s row since the list was read (`92017c1`)

### `src/lib/notes.test.ts`

- keeps the chip that is on after adding a note it shows, else goes back to All (`f5117e8`)

### `src/lib/pushAnnounce.test.ts`

- tells every listener until it stops listening (`b5f6b1e`)
- drops a check result when something newer was announced since the check started (`b5f6b1e`)
- shows the check, then what is announced (`b5f6b1e`)
- ignores a slower check once the toggle has announced something newer (`b5f6b1e`)
- says unable to verify when the check fails, and nothing once stopped (`b5f6b1e`)

### `src/lib/reorder.test.ts`

- swaps a two-row group when the last row is shorter (border-bottom removed on last child) (`0bd7c83`)
- reaches first, middle, and last slots in an equal-height list within dragBounds (`0bd7c83`)
- reaches every slot in both directions with unequal row heights (`0bd7c83`)
- is invariant to non-zero list offsets and fractional row heights (`0bd7c83`)
- handles empty lists and single rows safely (`0bd7c83`)

### `src/lib/taskDraft.test.ts`

- isn’t saved until the save goes through, then shows the task as saved (`9b3438d`)
- keeps the edits unsaved when the save fails and the task goes back (`9b3438d`)
- keeps what is typed during a save, and doesn’t call it saved (`9b3438d`)
- takes changes made from the list during a save once it is over (`9b3438d`)
- stops saying saved after another edit (`9b3438d`)

### `src/lib/taskEmpty.test.ts`

- says each tab has nothing in it (`9b3438d`)
- says when Added by hides everything in the tab (`9b3438d`)
- names the search, and says when Added by hides its matches (`9b3438d`)

### `src/lib/taskLine.test.ts`

- reads the number in “%s” as a time, not a day (`9b3438d`)
- reads a day and a time after the same month (`9b3438d`)
- takes “at” before a time and “on” before a date into the part (`9b3438d`)
- leaves “at” and “on” anywhere else (`9b3438d`)
- gives “at” and “on” back with the part turned into words (`9b3438d`)

### `src/lib/taskLineLabel.test.ts`

- says the day, time and category that will be saved (`9b3438d`)
- leaves out what the line doesn’t have (`9b3438d`)
- adds the year when it isn’t this one (`9b3438d`)
- asks for the task when only a date or time was typed (`9b3438d`)

### `src/lib/taskTime.test.ts`

- splits a reminder into what only a screen reader hears and what a row shows (`28a50e5`)

### `src/lib/tasks.test.ts`

- keeps the active chip once nothing is left under it, so it can still be seen and cleared (`e678963`)
- adds no second chip for an active category still in use in another case (`e678963`)
- an empty category matches nothing, not the uncategorised tasks (`e678963`)
- compares categories as they are matched, ignoring spacing too (`e678963`)
- puts back the old due date of each task still open on the day it was moved to (`e678963`)
- skips a task completed, moved again or deleted since (`e678963`)
- skips a task set to waiting, or a House job booked for that day, since (`e678963`)

### `src/lib/writeOrder.test.ts`

- keeps a quiet write quiet: a failure shows no message and puts the row back (`1da5c06`)
- deletes the old record before the new one is written, so the new one stays (`1da5c06`)
- leaves the record when the Balance didn’t save, quietly (`1da5c06`)

### `src/native/applePush.test.ts`

- stores address with deviceId and reads it back (`e5b0af9`)

### `src/native/bridgeState.test.ts`

- holds the bridge once connected, and tells whoever is listening (`b85f31b`)
- stops telling a listener that has stopped (`b85f31b`)
