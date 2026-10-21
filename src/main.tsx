import '@aws-amplify/ui-react/styles.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { backendConfigured } from './lib/backend'
import { SignedIn } from './SignedIn'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {backendConfigured ? <SignedIn /> : <App />}
  </StrictMode>,
)
