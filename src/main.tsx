import { Authenticator } from '@aws-amplify/ui-react'
import '@aws-amplify/ui-react/styles.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { backendConfigured } from './lib/backend'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {backendConfigured ? (
      // Single user: accounts are created by an admin, so no sign-up form.
      <Authenticator hideSignUp>
        <App />
      </Authenticator>
    ) : (
      <App />
    )}
  </StrictMode>,
)
