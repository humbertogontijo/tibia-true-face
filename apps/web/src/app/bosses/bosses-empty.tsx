import { Card, CardContent } from '@/components/ui/card'

type Props = { title: string; message: string }

export function BossesEmpty({ title, message }: Props) {
  return (
    <div className="px-3 py-10 sm:px-5">
      <Card>
        <CardContent className="space-y-2 py-8 text-center sm:py-10">
          <h1 className="font-mono text-lg font-bold uppercase">{title}</h1>
          <p className="text-sm text-muted-foreground">{message}</p>
        </CardContent>
      </Card>
    </div>
  )
}
