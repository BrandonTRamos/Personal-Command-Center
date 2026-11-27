# Holdings are kept with each Fidelity file, beside the Balance

Brandon uploads the positions file he downloads from Fidelity, and the app records one Balance per Account for the file's day and, with it, that Account's Holdings on that day. This changes ADR 0002, which kept nothing about what an Account holds: the file covers every Fidelity account, the 401k included, and hands over the Holdings at no extra effort, and Holdings that were never recorded can't be rebuilt later. Net worth is still added up from Balances alone.

## Considered Options

- **Balances only from the file, Holdings dropped.** Rejected: it throws away what ADR 0002 itself says can't be recovered, when keeping it costs one upload Brandon is doing anyway.
- **A Holding as its own Account** (Bitcoin, or a brokerage account's cash, counted apart from the account it sits in). Rejected: an Account would stop matching what Fidelity shows for it, and the same money could be counted twice.
- **Choosing single Holdings to leave out of an upload.** Rejected: the Balance would come out lower than Fidelity's figure without saying so. A Fidelity account goes in whole or not at all.
- **Holdings that stand apart from the Balance.** Rejected: they could disagree with the Balance shown beside them. A day's Holdings always add up to that day's Balance, and are removed when that Balance is changed by hand, replaced or deleted.

## Consequences

- Nothing is repriced between uploads. Holdings say what an Account was made of on a day Brandon uploaded a file, and carry that date; the nightly repricing ADR 0002 rejected stays rejected, as does recording deposits and withdrawals.
- An Account updated by hand or by an agent after the last file shows older Holdings than its Balance, each with its own date.
- Each Fidelity account links to exactly one Account by its Fidelity account number, which the app stores. Agents are never given it.
- Holdings history starts with the first upload. Allocation and gains can be shown from then on, per Account now and across Accounts later from the same records.
- Agents that can read Net worth figures can also ask for Holdings; no agent can upload a file.
- The file is read on the device and is not kept.
