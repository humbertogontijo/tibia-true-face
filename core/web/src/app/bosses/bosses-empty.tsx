import { Card, CardContent } from '@/components/ui/card'
import { BossCheckTimers } from './boss-check-timers'

type Props = { title: string; message: string }

export function BossesEmpty({ title, message }: Props) {
  return (
    <div className="mx-auto max-w-screen-lg space-y-8 px-3 py-6 sm:px-5 md:py-10">
      <Card>
        <CardContent className="space-y-2 py-8 text-center sm:py-10">
          <h1 className="font-mono text-lg font-bold uppercase">{title}</h1>
          <p className="text-sm text-muted-foreground">{message}</p>
        </CardContent>
      </Card>

      <BossCheckTimers />
    </div>
  )
}
