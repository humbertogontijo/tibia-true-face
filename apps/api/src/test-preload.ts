/** Ensures `lib/db` and `lib/auth` can load when running tests that only exercise the HTTP app. */
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL =
    'postgresql://test:test@127.0.0.1:5432/tibiagram_test_placeholder'
}
if (!process.env.BETTER_AUTH_SECRET || process.env.BETTER_AUTH_SECRET.length < 32) {
  process.env.BETTER_AUTH_SECRET = 'x'.repeat(32)
}
