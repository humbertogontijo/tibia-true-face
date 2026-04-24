'use client'

import { Menu } from '@base-ui/react/menu'
import { ChevronDown } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type MeatballMenuProps = {
  children: React.ReactNode
  /** Visually hidden label for the trigger */
  'aria-label'?: string
  className?: string
}

/**
 * Chevron-down trigger + Base UI menu. Children should be `Menu.Item` / `Menu.LinkItem` from `@base-ui/react/menu`.
 */
export function MeatballMenu({
  children,
  'aria-label': ariaLabel = 'Character actions',
  className,
}: MeatballMenuProps) {
  return (
    <div className={cn('shrink-0', className)}>
      <Menu.Root modal={false}>
        <Menu.Trigger
          type="button"
          className={cn(
            buttonVariants({ variant: 'ghost', size: 'icon' }),
            'h-8 w-8 min-h-0 min-w-0 cursor-pointer text-muted-foreground hover:text-foreground',
          )}
          aria-label={ariaLabel}
        >
          <ChevronDown className="size-4" aria-hidden />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner
            side="bottom"
            align="end"
            sideOffset={4}
            positionMethod="fixed"
            className="z-[1100] outline-none"
          >
            <Menu.Popup
              className={cn(
                'z-[1100] min-w-[12rem] overflow-hidden  border border-border bg-popover p-1 text-popover-foreground shadow-lg',
                'origin-[var(--transform-origin)] outline-none',
              )}
            >
              {children}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </div>
  )
}

export const menuItemClass =
  'flex cursor-pointer select-none  px-2 py-1.5 text-sm outline-none data-highlighted:bg-accent data-highlighted:text-accent-foreground'
