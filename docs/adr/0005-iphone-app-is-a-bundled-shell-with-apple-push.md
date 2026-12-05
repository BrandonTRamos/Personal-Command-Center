# The iPhone app is a bundled shell around the web code, with Apple push

Command Center on the iPhone becomes an iPhone app: a native shell (Capacitor) around the same screens as the Web app, with the web code bundled inside it, built in the cloud and delivered through TestFlight, as TinCan's is. Unlike TinCan's, nothing was failing in the Installed web app: the first version only matches it, and is groundwork for things a web page can't do (widgets, a Face ID lock, the share sheet), each a later decision. Notifications are the one part that has to be rebuilt, because web push doesn't work inside a shell, so the backend sends through Apple's push service to the iPhone app.

## Considered Options

- **Keep the Installed web app.** Rejected by Brandon: it rules out the native extras for good.
- **A shell that loads the live site.** Web changes would reach the phone as they do now, with a build only when native code changes. Rejected by Brandon in favour of TinCan's way: the app opens from its own files, and opening with no network is already proven there. The cost is a cloud build for every merge, and no Refresh banner.
- **A first version with no notifications**, keeping the Installed web app beside it for them. Rejected: reminders and the brief are the core of the app, and an iPhone app without them could never replace the Installed web app.
- **Rewriting the screens natively.** Not considered further: a second set of screens for one person's app.

## Consequences

- **The backend changes**, which TinCan's didn't: the notify function sends to Apple as well as by web push, device records say which kind they are, and there is one new secret.
- **A change reaches the phone as a new build**, when TestFlight installs it, not when Brandon taps Refresh. The iPhone app says when a newer version has been deployed and opens TestFlight.
- **The service worker isn't in the iPhone app.** Opening offline comes from the bundled files and the saved copies in web storage. Whether saved briefings can be read offline there is not known until it is tried on the phone.
- **Sign-in is kept in the keychain**, since iOS may clear a web view's storage. A session still lasts 30 days.
- **There is a stop point.** The bare shell and one test push are tried on Brandon's phone before anything is built on them. If the shell fails at something it can't fix, the work stops and the Installed web app carries on.
- **The Installed web app stays** on the phone until the iPhone app has passed its check there. The Web app on the desktop keeps its service worker, its Refresh banner and its browser notifications.
- **The repo is public** so that the builds are free: ADR 0004.
