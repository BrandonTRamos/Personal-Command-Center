import { Authenticator, ThemeProvider, defaultDarkModeOverride } from '@aws-amplify/ui-react'
import App from './App.tsx'
import { useThemePref } from './lib/theme'

const authTheme = { name: 'command-center', overrides: [defaultDarkModeOverride] }

/** Sign-in gate, in the same light/dark mode as the app. */
export function SignedIn() {
  const pref = useThemePref()
  return (
    <ThemeProvider theme={authTheme} colorMode={pref}>
      {/* Single user: accounts are created by an admin, so no sign-up form. */}
      <Authenticator hideSignUp>
        <App />
      </Authenticator>
    </ThemeProvider>
  )
}
