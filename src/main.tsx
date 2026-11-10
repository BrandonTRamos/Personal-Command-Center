import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { backendConfigured } from './lib/backend'
import { splashLoaded } from './lib/splash'
import { SignedIn } from './SignedIn'

// Demo data is there at once; with a backend the data hooks (or the sign-in screen) end the launch screen.
if (!backendConfigured) for (const part of ['brief', 'tasks', 'events'] as const) splashLoaded(part, true)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {backendConfigured ? <SignedIn /> : <App />}
  </StrictMode>,
)
