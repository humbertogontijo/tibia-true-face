import { createAuthClient } from 'better-auth/react'
import { getPublicApiUrl } from './public-api-url'

export const authClient = createAuthClient({
  baseURL: getPublicApiUrl(),
})
