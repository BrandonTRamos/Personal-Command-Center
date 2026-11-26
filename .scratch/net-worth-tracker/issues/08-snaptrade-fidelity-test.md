# 08: Find out whether SnapTrade can keep the Fidelity Accounts current

**Spec:** `.scratch/net-worth-tracker/spec.md`. Terms in capitals are defined in `GLOSSARY.md`.

**Type:** research

**What to find out:** Whether a free SnapTrade personal account can read Brandon's Fidelity balances reliably enough to replace typing them. Nothing is built into Command Center in this issue; the outcome is a yes or no and, on a yes, a short spec for the connection.

It needs Brandon: he signs up, applies for Fidelity access and signs in on Fidelity's own page. No password, key or token goes in chat, code or a commit.

**Questions to answer:**

- Is a personal (free) account approved for Fidelity, and how long does approval take? SnapTrade lists Fidelity as "available after broker approval" and quotes about 2 business days.
- Which of Brandon's Fidelity accounts come through: brokerage, cash management, IRA, HSA, and the 401k in particular?
- Is a single balance per account returned, and does it match Fidelity's own figure for that day?
- How often does it refresh, and does the connection survive two weeks without a reconnect?
- Is the free plan's limit (pages say 5 or 20 connections) enough, and is anything described as free "for a limited time"?
- If SnapTrade is refused or fails: is Plaid's free trial (10 connections for good, Fidelity behind an access request) worth the same test?

**Blocked by:** 01 (so there is somewhere for the figures to go if the answer is yes)

**Status:** ready-for-human

- [ ] Each question above has an answer recorded under `## Answer`, with the dates tested
- [ ] A recommendation: adopt, try Plaid, or stay with typing and the agent tool
- [ ] On "adopt", a follow-up spec covers the scheduled function, where the secret is kept, what happens when the connection drops, and the cost

## Comments
