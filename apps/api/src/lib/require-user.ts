import { auth } from './auth'

export async function requireUser(c: { req: { raw: { headers: Headers } } }) {
  const session = await auth.api.getSession({ headers: c.req.raw.headers })
  if (!session?.user) return null
  return session.user
}
