'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Link, useRouter } from '@/i18n/navigation'
import { authClient } from '@/lib/auth-client'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

export default function RegisterPage() {
  const t = useTranslations('auth')
  const tc = useTranslations('common')
  const router = useRouter()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    const { error: err } = await authClient.signUp.email({
      email,
      password,
      name,
    })
    setLoading(false)
    if (err) {
      setError(err.message ?? t('registrationFailed'))
      return
    }
    router.push('/account#add-character')
    router.refresh()
  }

  return (
    <div className="mx-auto flex min-h-[50vh] max-w-lg flex-col justify-center px-0 sm:px-4">
      <Card>
        <CardHeader className="space-y-1 text-center sm:text-left">
          <CardTitle>{t('registerTitle')}</CardTitle>
          <CardDescription>{t('registerDescription')}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-4">
            <Field orientation="vertical" className="gap-2">
              <FieldLabel htmlFor="name">{t('displayName')}</FieldLabel>
              <Input
                id="name"
                autoComplete="nickname"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </Field>
            <Field orientation="vertical" className="gap-2">
              <FieldLabel htmlFor="email">{tc('email')}</FieldLabel>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </Field>
            <Field orientation="vertical" className="gap-2">
              <FieldLabel htmlFor="password">{tc('password')}</FieldLabel>
              <Input
                id="password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
              />
            </Field>
            {error ? (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}
            <Button type="submit" className="w-full" size="lg" disabled={loading}>
              {loading ? t('creating') : tc('register')}
            </Button>
            <p className="text-center text-sm">
              {t('hasAccount')}{' '}
              <Link href="/login">{tc('signIn')}</Link>
            </p>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
