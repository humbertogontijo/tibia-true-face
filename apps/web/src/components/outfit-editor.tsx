'use client'

import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { Copy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { TibiaOutfitPreview } from '@/components/tibia-outfit-preview'
import { useTibiaWikiCatalog } from '@/components/tibia-wiki-catalog-provider'
import { cn } from '@/lib/utils'
import {
  OUTFIT_ROWS,
  TIBIA_HSI_H_STEPS,
  TIBIA_OUTFIT_PALETTE_SIZE,
  addonBoolsFromAddonLevel,
  addonsFromTibiaAddonBools,
  encodeTibiaOutfitCopyAll,
  encodeTibiaOutfitCopyColours,
  tibiaMountSectionForCopyAll,
  formatOutfitColorsLine,
  formatOutfitSelection,
  tibiaOutfitPaletteCss,
  type AddonLevel,
  type OutfitGender,
  type TibiaOutfitColors,
} from '@/lib/outfitLookTypes'

const selectClassName =
  'flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

const SLOT_TABS: {
  key: keyof TibiaOutfitColors
  label: string
  short: string
}[] = [
  { key: 'head', label: 'Head', short: 'H' },
  { key: 'primary', label: 'Primary', short: 'B' },
  { key: 'secondary', label: 'Secondary', short: 'L' },
  { key: 'detail', label: 'Detail', short: 'D' },
]

export type OutfitEditorProps = {
  outfitIndex: number
  setOutfitIndex: (i: number) => void
  gender: OutfitGender
  setGender: (g: OutfitGender) => void
  addons: AddonLevel
  setAddons: (a: AddonLevel) => void
  outfitColors: TibiaOutfitColors
  setOutfitColorSlot: (key: keyof TibiaOutfitColors, value: number) => void
  mountId: string | null
  setMountId: (id: string | null) => void
  lookTypeId: number | null
  outfitCodePaste: string
  setOutfitCodePaste: (s: string) => void
  onApplyPaste: () => void
  onNotify?: (message: string) => void
  /** Placed at the bottom of the card (e.g. save action when dirty) */
  footer?: ReactNode
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

export function OutfitEditor({
  outfitIndex,
  setOutfitIndex,
  gender,
  setGender,
  addons,
  setAddons,
  outfitColors,
  setOutfitColorSlot,
  mountId,
  setMountId,
  lookTypeId,
  outfitCodePaste,
  setOutfitCodePaste,
  onApplyPaste,
  onNotify,
  footer,
}: OutfitEditorProps) {
  const [paintSlot, setPaintSlot] = useState<keyof TibiaOutfitColors>('head')
  const [previewDirectionX, setPreviewDirectionX] = useState(3)
  const { first: addonFirst, second: addonSecond } = addonBoolsFromAddonLevel(addons)

  const setAddonFirst = useCallback(
    (on: boolean) => {
      setAddons(addonsFromTibiaAddonBools(on, addonSecond))
    },
    [addonSecond, setAddons],
  )

  const setAddonSecond = useCallback(
    (on: boolean) => {
      setAddons(addonsFromTibiaAddonBools(addonFirst, on))
    },
    [addonFirst, setAddons],
  )

  const catalog = useTibiaWikiCatalog()
  const mountChoices = useMemo(() => {
    if (!catalog?.mounts.length) return []
    return catalog.mounts
      .filter((m) => m.mount_id && /^\d+$/.test(m.mount_id))
      .map((m) => ({ id: m.mount_id!, label: m.name }))
      .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }))
  }, [catalog])
  const mountLabel = useMemo(() => {
    const id = mountId?.trim()
    if (!id) return null
    return mountChoices.find((m) => m.id === id)?.label ?? `Mount ${id}`
  }, [mountChoices, mountId])

  const previewLabel = formatOutfitSelection(outfitIndex, gender, addons)
  const colorsLine = formatOutfitColorsLine(outfitColors)

  const handleCopyAll = async () => {
    if (lookTypeId == null) {
      onNotify?.('Select a valid outfit first.')
      return
    }
    const code = encodeTibiaOutfitCopyAll(
      lookTypeId,
      addonFirst,
      addonSecond,
      outfitColors,
      tibiaMountSectionForCopyAll({
        mountId,
        mountDisplayName:
          mountId?.trim() && /^\d+$/.test(mountId.trim())
            ? mountChoices.find((m) => m.id === mountId.trim())?.label ?? ''
            : '',
      }),
    )
    const ok = await copyText(code)
    onNotify?.(
      ok ? 'Copied “Copy (all)” — paste in the Tibia outfit window.' : 'Could not copy.',
    )
  }

  const handleCopyColours = async () => {
    const code = encodeTibiaOutfitCopyColours(outfitColors)
    const ok = await copyText(code)
    onNotify?.(ok ? 'Copied “Copy (colours)”.' : 'Could not copy.')
  }

  return (
    <Card className="border-border/80 shadow-md">
      <CardHeader>
        <CardTitle>Outfit</CardTitle>
        <CardDescription>
          Pick outfit, addons, and colours; use copy/paste for the Tibia client, then save —
          similar to{' '}
          <span className="font-medium text-foreground">TibiaWiki Outfiter</span>.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
          <div className="flex flex-col items-center gap-3 lg:w-[200px] shrink-0">
            <div className="flex w-full flex-col items-center gap-2">
              <div
                className="relative flex h-48 w-48 items-end justify-center overflow-hidden rounded-lg border-2 border-border shadow-inner"
                style={{
                  backgroundColor: '#18181b',
                  backgroundImage:
                    'linear-gradient(45deg,#27272a 25%,transparent 25%),linear-gradient(-45deg,#27272a 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#27272a 75%),linear-gradient(-45deg,transparent 75%,#27272a 75%)',
                  backgroundSize: '10px 10px',
                  backgroundPosition: '0 0, 0 5px, 5px -5px, -5px 0px',
                }}
                title={previewLabel}
              >
                {lookTypeId != null ? (
                  <TibiaOutfitPreview
                    lookTypeId={lookTypeId}
                    addons={addons}
                    colors={outfitColors}
                    mountId={mountId}
                    directionX={previewDirectionX}
                    width={176}
                    height={176}
                    alt={previewLabel}
                    className="object-contain object-bottom"
                  />
                ) : (
                  <span className="p-2 text-center text-xs text-muted-foreground">
                    No preview
                  </span>
                )}
              </div>
              <div
                className="flex flex-wrap justify-center gap-1"
                role="group"
                aria-label="Preview direction"
              >
                {[
                  { x: 1, label: 'N' },
                  { x: 2, label: 'E' },
                  { x: 3, label: 'S' },
                  { x: 4, label: 'W' },
                ].map(({ x, label }) => (
                  <button
                    key={x}
                    type="button"
                    className={cn(
                      'h-7 min-w-[2rem] rounded border px-2 text-xs font-medium transition-colors',
                      previewDirectionX === x
                        ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                        : 'border-border bg-background text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                    )}
                    onClick={() => setPreviewDirectionX(x)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-center text-xs text-muted-foreground leading-snug">
              {previewLabel}
            </p>
            {mountLabel ? (
              <p className="text-center text-xs text-muted-foreground leading-snug">
                {mountLabel}
              </p>
            ) : null}
          </div>

          <div className="min-w-0 flex-1 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="oe-outfit">Outfit</Label>
                <select
                  id="oe-outfit"
                  className={selectClassName}
                  value={outfitIndex}
                  onChange={(e) => setOutfitIndex(+e.target.value)}
                >
                  {OUTFIT_ROWS.map((row, i) => (
                    <option key={row.name} value={i}>
                      {row.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="oe-gender">Sex</Label>
                <select
                  id="oe-gender"
                  className={selectClassName}
                  value={gender}
                  onChange={(e) => setGender(e.target.value as OutfitGender)}
                >
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-sm font-medium">Configure</span>
              <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/40 px-4 py-3">
                <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                  <input
                    type="checkbox"
                    className="h-4 w-4 shrink-0 rounded border-input accent-primary"
                    checked={addonFirst}
                    onChange={(e) => setAddonFirst(e.target.checked)}
                  />
                  <span>Addon 1</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                  <input
                    type="checkbox"
                    className="h-4 w-4 shrink-0 rounded border-input accent-primary"
                    checked={addonSecond}
                    onChange={(e) => setAddonSecond(e.target.checked)}
                  />
                  <span>Addon 2</span>
                </label>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="oe-mount">Mount</Label>
              <select
                id="oe-mount"
                className={selectClassName}
                value={mountId ?? ''}
                onChange={(e) =>
                  setMountId(e.target.value === '' ? null : e.target.value)
                }
              >
                <option value="">None</option>
                {mountChoices.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
              <p className="text-xs text-muted-foreground">
                Optional; shown on your profile next to the outfit.
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium text-foreground">Colour palette</span>
            <div className="flex flex-wrap gap-1">
              {SLOT_TABS.map(({ key, label, short }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPaintSlot(key)}
                  className={cn(
                    'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                    paintSlot === key
                      ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                      : 'border-border bg-background text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                  )}
                  title={label}
                >
                  {label}
                  <span className="ml-1 text-xs opacity-80">({short})</span>
                </button>
              ))}
            </div>
          </div>
          <div
            className="grid w-fit gap-px rounded-md border border-border bg-border p-px"
            style={{
              gridTemplateColumns: `repeat(${TIBIA_HSI_H_STEPS}, minmax(0, 1fr))`,
            }}
          >
            {Array.from({ length: TIBIA_OUTFIT_PALETTE_SIZE }, (_, index) => {
              const selected = outfitColors[paintSlot] === index
              const used =
                outfitColors.head === index ||
                outfitColors.primary === index ||
                outfitColors.secondary === index ||
                outfitColors.detail === index
              return (
                <button
                  key={index}
                  type="button"
                  title={`#${index}`}
                  className={cn(
                    'h-5 w-5 sm:h-[22px] sm:w-[22px]',
                    'border border-black/15 transition-transform hover:z-10 hover:scale-125 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    selected &&
                      'z-10 scale-110 ring-2 ring-primary ring-offset-2 ring-offset-background',
                    !selected && used && 'ring-1 ring-foreground/25',
                  )}
                  style={{ background: tibiaOutfitPaletteCss(index) }}
                  onClick={() => setOutfitColorSlot(paintSlot, index)}
                  aria-label={`Palette ${index}`}
                  aria-pressed={selected}
                />
              )
            })}
          </div>
          <p className="font-mono text-xs text-muted-foreground">{colorsLine}</p>
        </div>

        <div className="space-y-4 rounded-lg border border-border bg-muted/30 p-4">
          <div>
            <p className="text-sm font-medium text-foreground">Copy / paste (Tibia client)</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Copy codes to paste in-game, or paste a code from the client and apply it here.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="gap-1.5"
              disabled={lookTypeId == null}
              onClick={() => void handleCopyAll()}
            >
              <Copy className="h-3.5 w-3.5" aria-hidden />
              Copy (all)
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="gap-1.5"
              onClick={() => void handleCopyColours()}
            >
              <Copy className="h-3.5 w-3.5" aria-hidden />
              Copy (colours)
            </Button>
          </div>
          <div className="space-y-2">
            <Label htmlFor="oe-paste">Paste (all / colours)</Label>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Input
                id="oe-paste"
                value={outfitCodePaste}
                onChange={(e) => setOutfitCodePaste(e.target.value)}
                placeholder="Paste “Copy (all)” or “Copy (colours)” from Tibia…"
                className="font-mono text-sm"
                autoComplete="off"
                spellCheck={false}
              />
              <Button type="button" variant="secondary" className="shrink-0" onClick={onApplyPaste}>
                Apply
              </Button>
            </div>
          </div>
        </div>
      </CardContent>
      {footer}
    </Card>
  )
}
