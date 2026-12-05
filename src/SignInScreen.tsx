// Loaded only when signed out, so the sign-in UI and its styles stay out of the main bundle.
import { Authenticator, ThemeProvider, defaultDarkModeOverride } from '@aws-amplify/ui-react'
import '@aws-amplify/ui-react/styles.css'
import { useThemePref } from './lib/theme'
import { connectedIphoneSession } from './native/sessionState'

const authTheme = { name: 'command-center', overrides: [defaultDarkModeOverride] }

export default function SignInScreen() {
  const pref = useThemePref()
  return (
    <ThemeProvider theme={authTheme} colorMode={pref}>
      {/* Single user: accounts are created by an admin, so no sign-up form. SignedIn swaps in the app on sign-in. */}
      {import.meta.env.MODE === 'iphone' ? (
        <Authenticator hideSignUp services={connectedIphoneSession()?.authenticatorServices}>{() => <></>}</Authenticator>
      ) : (
        <Authenticator hideSignUp>{() => <></>}</Authenticator>
      )}
    </ThemeProvider>
  )
}
