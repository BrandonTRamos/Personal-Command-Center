import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { backendConfigured } from './lib/backend'
import { splashLoaded } from './lib/splash'
import { SignedIn } from './SignedIn'

// Demo data is there at once; with a backend the data hooks (or the sign-in screen) end the launch screen.
if (!backendConfigured) for (const part of ['brief', 'tasks', 'events'] as const) splashLoaded(part, true)

// The iPhone app reaches native code through the native bridge, and moves Cognito's token storage to the keychain
// before `<SignedIn />` mounts. The check is written out and loaded with `import()`, so none of it is in the Web
// app's build (docs/iphone/README.md, "The web build").
if (import.meta.env.MODE === 'iphone') {
  void import('./native/iphoneStart').then(({ startIphoneApp }) => {
    startIphoneApp(backendConfigured)
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        {backendConfigured ? <SignedIn /> : <App />}
      </StrictMode>,
    )
  })
} else {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      {backendConfigured ? <SignedIn /> : <App />}
    </StrictMode>,
  )
}
