import { defineAuth } from '@aws-amplify/backend'

/** Single-user app: email + password and an authenticator-app code. Self sign-up is disabled in backend.ts. */
export const auth = defineAuth({
  loginWith: {
    email: true,
  },
  multifactor: {
    mode: 'REQUIRED',
    totp: true,
  },
})
