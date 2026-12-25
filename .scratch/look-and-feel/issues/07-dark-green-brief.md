# 07: The dark green brief

Spec: [spec.md](../spec.md), sections Your brief; Colour.

Build to: [phone Today](../mockup-today.html), [phone Today in Dark](../mockup-today-dark.html) and [desktop Today](../mockup-desktop-today.html), which also shows a question with its answers. The spec's "How to use them" says how, and its text wins where they differ.

**What to build:** Your brief is the one bold panel on Today: deep green in Light and Dark, headed "3 need you", with a larger radar in its corner. The most useful action on each item stands out, and a question's answers all look equal.

**Blocked by:** 02 (Seven text sizes on the main pages)

**Status:** ready-for-agent

- [ ] The panel, its text, buttons and lines use the brief's own tokens, with the values in the spec. Nothing else in the app uses that green.
- [ ] "Your brief" is a small label over the heading, which is the count that needs Brandon, or "All clear". The number of updates is said once, in the updates row. Screen readers still get the done count.
- [ ] An open item shows its agent, its text, then its actions. The phone keeps the round check-off; desktop has a Done button in the row.
- [ ] One action on an ordinary item is filled: the agent's first link if it has one, else Make task.
- [ ] A question's answers are in full, in order and alike, with none filled. Its links, Snooze and Dismiss follow as text buttons.
- [ ] The radar never overlaps text at any supported width or with enlarged text; it shrinks or hides first.
- [ ] The radar keeps its 5.2 second sweep and contacts, and its progress ticks fill from the visible edge. Each moving part is still its own drawing, and Reduce Motion leaves it still.
- [ ] All clear is a shorter panel with the smaller radar, also with updates left.
- [ ] Undo, Snooze choices, expiry, saving and unconfirmed-save messages are readable on the panel, and focus rings show on it.
- [ ] The checks for folding, questions, expiry, Snooze and motion pass with their behaviour unchanged. Only what they expect of the look is updated.
- [ ] Light and Dark both work, touch targets are at least 44px, and nothing scrolls sideways at 375, 390, 900 and 1440px or with text 25% larger.
- [ ] The PR shows the finished screen beside its mockup at the same width, on the browser checks' fixed day.
- [ ] The matching reference docs, the architecture page (where a feature's description changes) and the changelog are updated in the same PR.
