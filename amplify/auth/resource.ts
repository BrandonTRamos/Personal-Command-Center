import { defineAuth } from '@aws-amplify/backend'

/** Single-user app: email + password sign-in. Self sign-up is disabled in backend.ts. */
export const auth = defineAuth({
  loginWith: {
    email: true,
  },
})
