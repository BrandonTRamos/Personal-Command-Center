# 05: An agent reads Holdings

**Spec:** `.scratch/fidelity-positions-upload/spec.md`. Terms in capitals are defined in `GLOSSARY.md`.

**What to build:** An agent that may read Net worth figures can ask for Holdings. `get_net_worth` gains an optional `holdings` argument; with `holdings: true`, each open Account in the result carries its newest Holdings and their day. It is the same key permission, so Brandon's existing key works as it is.

Follow the spec's Agent tool section.

**Blocked by:** 04

**Status:** ready-for-agent

- [ ] Without `holdings`, or with `holdings: false`, the result is exactly what it is today
- [ ] With `holdings: true`, each open Account gains `holdings`: `{ date, items: [{ name, symbol, quantity, price, value, costBasis }] }` from its newest Balance that has Holdings, items largest value first, missing values null; an Account with none has `holdings: null`
- [ ] A Holdings record that no longer counts for its Balance (corrected, typed over, recorded over) is left out
- [ ] Closed Accounts carry no Holdings
- [ ] `holdings` that isn't true or false is refused with a plain message; other unknown arguments are still refused
- [ ] A test asserts no Fidelity account number appears anywhere in a result of `get_net_worth` or `record_balance`
- [ ] A key without the `get_net_worth` permission is still refused; a key with it needs no replacement
- [ ] The tool's description says Holdings are as of the day given, not live prices
- [ ] Settings' wording for the permission says it includes Holdings ("Read net worth figures and holdings")
- [ ] `AGENTS.md`, `docs/architecture.html`, `docs/security.md` and `CHANGELOG.md` are updated as the Working preferences in `AGENTS.md` require
- [ ] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments
