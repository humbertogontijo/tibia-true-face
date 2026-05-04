import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { account, session, user, verification } from '@tibia-true-face/db/schema'
import { db } from './db'

const secret = process.env.BETTER_AUTH_SECRET
if (!secret || secret.length < 32) {
  throw new Error('BETTER_AUTH_SECRET must be set (min 32 chars)')
}

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: { user, session, account, verification },
    camelCase: true,
  }),
  emailAndPassword: { enabled: true },
  secret,
  baseURL: process.env.BETTER_AUTH_URL ?? 'http://localhost:3001',
  trustedOrigins: [
    process.env.CORS_ORIGIN ?? 'http://localhost:3000',
    process.env.BETTER_AUTH_URL ?? 'http://localhost:3001',
  ],
})
