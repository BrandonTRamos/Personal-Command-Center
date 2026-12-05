# 11: The iPhone app says when a newer version is ready

**Spec:** `.scratch/iphone-app/spec.md` ("The build banner", stories 37 and 38).

**What to build:** When a newer version of Command Center has been deployed than the one the iPhone app is running, a banner says so: "A newer version is ready · Open TestFlight". Tapping it opens TestFlight, where Brandon updates. It sits where the Web app's Refresh banner sits, which the iPhone app doesn't have.

**How it knows.** The iPhone build records the commit it was built from. Each deploy publishes a small file on the live site naming the commit it deployed (ticket 04 added it). The app compares the two when it opens, when it returns from the background, and every 30 minutes while open, as the Refresh banner checks today.

- The same commit: no banner
- A different one: the banner
- The check fails (offline, the file missing or not understood): no banner, and nothing is reported
- A notes-only merge deploys nothing, so the file doesn't change and no banner shows
- A build made by hand from a branch is for trying something on the phone, and shows no banner
- The banner can show a few minutes before TestFlight has the build, since the deploy and the build run side by side. Accepted in the spec

**Reading the file.** The iPhone app's pages come from a different address than the live site, and a web page isn't normally allowed to read from another address. Either native code reads it, through the native bridge, or the live site allows that one file to be read from anywhere. Choose here, and say why in the pull request. The file holds nothing private: a commit that is already public. The second choice changes the live site's headers for that file, which is a change to the Web app's deploy, so say so. Whichever is chosen must fit the content security policy the iPhone build carries.

Opening TestFlight goes through the native bridge.

**Infrastructure:** none in AWS, unless the live site's headers change for that one file. Cost: none.

**Blocked by:** 06

**Status:** ready-for-agent

- [ ] The rule that decides whether to show the banner is pure and has tests: the same commit, a different one, a failed check, a file that isn't understood, a build from a branch
- [ ] The iPhone build records its commit, and whether it was built from `main`
- [ ] The banner shows in the iPhone app only; the Web app's Refresh banner and its build are unchanged
- [ ] It is checked on opening, on return and every 30 minutes while open
- [ ] Tapping it opens TestFlight
- [ ] The Swift compiles in the pull request's check
- [ ] Tried on Brandon's phone and recorded under `## Comments`: no banner on the newest build; a banner after a merge; TestFlight opened from it; no banner after updating; nothing shown in airplane mode
- [ ] `AGENTS.md` (Updates) and the notes under `docs/iphone/` are up to date; `CHANGELOG.md` has its lines
- [ ] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments
