'use client'

import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { Copy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Field, FieldDescription, FieldLabel, FieldTitle } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { TibiaOutfitPreview } from '@/components/tibia-outfit-preview'
import { useTibiaWikiCatalog } from '@/components/tibia-wiki-catalog-provider'
import { useTranslations } from 'next-intl'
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

const TIBIA_WIKI_OUTFITER = 'https://tibia.fandom.com/wiki/Outfiter'

/** Radix Select reserves `""` for clearing; mount ids are numeric only. */
const MOUNT_SELECT_NONE = '__mount_none__'

const SLOT_TAB_KEYS: { key: keyof TibiaOutfitColors; labelKey: string; short: string }[] = [
  { key: 'head', labelKey: 'slotHead', short: 'H' },
  { key: 'primary', labelKey: 'slotPrimary', short: 'B' },
  { key: 'secondary', labelKey: 'slotSecondary', short: 'L' },
  { key: 'detail', labelKey: 'slotDetail', short: 'D' },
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
  const t = useTranslations('outfitEditor')
  const tProfile = useTranslations('profile')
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
    return catalog.mounts.flatMap((m) =>
      m.mount_client_ids
        .filter((cid) => /^\d+$/.test(cid))
        .map((cid) => ({ id: cid, label: m.name })),
    )
      .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }))
  }, [catalog])
  const mountSelectValue = useMemo(() => {
    const id = mountId?.trim()
    return id ? id : MOUNT_SELECT_NONE
  }, [mountId])

  const mountLabel = useMemo(() => {
    const id = mountId?.trim()
    if (!id) return null
    return mountChoices.find((m) => m.id === id)?.label ?? tProfile('mountFallback', { id })
  }, [mountChoices, mountId, tProfile])

  const previewLabel = formatOutfitSelection(outfitIndex, gender, addons)
  const colorsLine = formatOutfitColorsLine(outfitColors)

  const handleCopyAll = async () => {
    if (lookTypeId == null) {
      onNotify?.(t('selectValidOutfitFirst'))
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
    onNotify?.(ok ? t('copiedAll') : t('copyFailed'))
  }

  const handleCopyColours = async () => {
    const code = encodeTibiaOutfitCopyColours(outfitColors)
    const ok = await copyText(code)
    onNotify?.(ok ? t('copiedColours') : t('copyFailed'))
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
        <CardDescription>
          {t('tibiaWikiBlurb')}{' '}
          <a
            href={TIBIA_WIKI_OUTFITER}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-foreground underline decoration-muted-foreground/50 underline-offset-2 hover:decoration-foreground"
          >
            {t('tibiaWikiLink')}
          </a>
          .
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
          <div className="flex flex-col items-center gap-3 lg:w-[200px] shrink-0">
            <div className="flex w-full flex-col items-center gap-2">
              <div
                className="relative flex h-48 w-48 items-end justify-center overflow-hidden  border-2 border-border shadow-inner"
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
                    {t('noPreview')}
                  </span>
                )}
              </div>
              <div
                className="flex flex-wrap justify-center gap-1"
                role="group"
                aria-label={t('previewDirection')}
              >
                {[
                  { x: 1, label: 'N' },
                  { x: 2, label: 'E' },
                  { x: 3, label: 'S' },
                  { x: 4, label: 'W' },
                ].map(({ x, label }) => (
                  <Button
                    key={x}
                    type="button"
                    size="sm"
                    variant={previewDirectionX === x ? 'default' : 'outline'}
                    className="h-7 min-w-[2rem] px-2 text-xs"
                    onClick={() => setPreviewDirectionX(x)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
            </div>
            <FieldDescription className="text-center text-xs leading-snug">
              {previewLabel}
            </FieldDescription>
            {mountLabel ? (
              <FieldDescription className="text-center text-xs leading-snug">
                {mountLabel}
              </FieldDescription>
            ) : null}
          </div>

          <div className="min-w-0 flex-1 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field orientation="vertical" className="gap-1.5">
                <FieldLabel htmlFor="oe-outfit">{t('outfitLabel')}</FieldLabel>
                <Select
                  value={String(outfitIndex)}
                  onValueChange={(v) => setOutfitIndex(+(v ?? '0'))}
                >
                  <SelectTrigger id="oe-outfit">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {OUTFIT_ROWS.map((row, i) => (
                      <SelectItem key={row.name} value={String(i)}>
                        {row.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field orientation="vertical" className="gap-1.5">
                <FieldLabel htmlFor="oe-gender">{t('sexLabel')}</FieldLabel>
                <Select
                  value={gender}
                  onValueChange={(v) =>
                    setGender((v ?? 'male') as OutfitGender)
                  }
                >
                  <SelectTrigger id="oe-gender">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="male">{t('male')}</SelectItem>
                    <SelectItem value="female">{t('female')}</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <Field orientation="vertical" className="gap-2">
              <FieldTitle>{t('configure')}</FieldTitle>
              <Card className="p-0">
                <CardContent className="flex flex-col gap-3 px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <Checkbox
                      id="oe-addon-1"
                      checked={addonFirst}
                      onCheckedChange={(c) => setAddonFirst(c === true)}
                    />
                    <Label htmlFor="oe-addon-1" className="cursor-pointer text-sm font-normal">
                      {t('addon1')}
                    </Label>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <Checkbox
                      id="oe-addon-2"
                      checked={addonSecond}
                      onCheckedChange={(c) => setAddonSecond(c === true)}
                    />
                    <Label htmlFor="oe-addon-2" className="cursor-pointer text-sm font-normal">
                      {t('addon2')}
                    </Label>
                  </div>
                </CardContent>
              </Card>
            </Field>

            <Field orientation="vertical" className="gap-1.5">
              <FieldLabel htmlFor="oe-mount">{t('mountLabel')}</FieldLabel>
              <Select
                value={mountSelectValue}
                onValueChange={(v) => {
                  setMountId(v === MOUNT_SELECT_NONE ? null : (v ?? null))
                }}
              >
                <SelectTrigger id="oe-mount">
                  <SelectValue placeholder={t('mountNone')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={MOUNT_SELECT_NONE}>{t('mountNone')}</SelectItem>
                  {mountChoices.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldDescription className="text-xs">{t('mountOptional')}</FieldDescription>
            </Field>
          </div>
        </div>

        <Card className="p-0">
          <CardContent className="space-y-3 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <FieldTitle className="text-foreground">{t('paletteTitle')}</FieldTitle>
            <div className="flex flex-wrap gap-1">
              {SLOT_TAB_KEYS.map(({ key, labelKey, short }) => {
                const label = t(
                  labelKey as
                    | 'slotHead'
                    | 'slotPrimary'
                    | 'slotSecondary'
                    | 'slotDetail',
                )
                return (
                  <Button
                    key={key}
                    type="button"
                    size="sm"
                    variant={paintSlot === key ? 'default' : 'outline'}
                    className="px-2.5 py-1 text-xs"
                    onClick={() => setPaintSlot(key)}
                    title={label}
                  >
                    {label}
                    <span className="ml-1 text-xs">({short})</span>
                  </Button>
                )
              })}
            </div>
          </div>
          <div
            className="grid w-fit gap-px p-px"
            style={{
              gridTemplateColumns: `repeat(${TIBIA_HSI_H_STEPS}, minmax(0, 1fr))`,
            }}
          >
            {Array.from({ length: TIBIA_OUTFIT_PALETTE_SIZE }, (_, index) => {
              const selected = outfitColors[paintSlot] === index
              return (
                <Button
                  key={index}
                  type="button"
                  variant="ghost"
                  title={`#${index}`}
                  className={cn(
                    'h-5 w-5 min-h-0 min-w-0 shrink-0 rounded-none p-0 sm:h-[22px] sm:w-[22px]',
                  )}
                  style={{ background: tibiaOutfitPaletteCss(index) }}
                  onClick={() => setOutfitColorSlot(paintSlot, index)}
                  aria-label={`#${index}`}
                  aria-pressed={selected}
                />
              )
            })}
          </div>
          <FieldDescription className="font-mono text-xs">{colorsLine}</FieldDescription>
          </CardContent>
        </Card>

        <Card className="p-0">
          <CardContent className="space-y-4 p-4">
          <div>
            <FieldTitle className="text-foreground">{t('copyPasteTitle')}</FieldTitle>
            <FieldDescription className="mt-1 text-xs">{t('copyPasteBlurb')}</FieldDescription>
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
              {t('copyAll')}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="gap-1.5"
              onClick={() => void handleCopyColours()}
            >
              <Copy className="h-3.5 w-3.5" aria-hidden />
              {t('copyColours')}
            </Button>
          </div>
          <Field orientation="vertical" className="gap-2">
            <FieldLabel htmlFor="oe-paste">{t('pasteLabel')}</FieldLabel>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Input
                id="oe-paste"
                value={outfitCodePaste}
                onChange={(e) => setOutfitCodePaste(e.target.value)}
                placeholder={t('pasteCodePlaceholder')}
                className="font-mono text-sm"
                autoComplete="off"
                spellCheck={false}
              />
              <Button type="button" variant="secondary" className="shrink-0" onClick={onApplyPaste}>
                {t('apply')}
              </Button>
            </div>
          </Field>
        </CardContent>
        </Card>
      </CardContent>
      {footer}
    </Card>
  )
}
