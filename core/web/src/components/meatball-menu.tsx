'use client'

import { ChevronDown } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

type MeatballMenuProps = {
  children: React.ReactNode
  /** Visually hidden label for the trigger */
  'aria-label'?: string
  className?: string
}

/**
 * Chevron-down trigger + Radix dropdown menu. Children should be `DropdownMenuItem` from `@/components/ui/dropdown-menu`.
 */
export function MeatballMenu({
  children,
  'aria-label': ariaLabel = 'Character actions',
  className,
}: MeatballMenuProps) {
  return (
    <div className={cn('shrink-0', className)}>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          type="button"
          className={cn(
            buttonVariants({ variant: 'ghost', size: 'icon' }),
            'h-8 w-8 min-h-0 min-w-0 cursor-pointer text-muted-foreground hover:text-foreground',
          )}
          aria-label={ariaLabel}
        >
          <ChevronDown className="size-4" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          side="bottom"
          sideOffset={4}
          className="z-[1100] min-w-[12rem]"
        >
          {children}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
