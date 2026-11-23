import { Button, Text } from '@kyungjong-kim/ui-kit'
import type { ReactNode } from 'react'

interface MenuLayoutProps {
  title: string
  /** Shown on the right of the title row, e.g. the star count. */
  aside?: ReactNode
  onBack?: () => void
  children: ReactNode
  footer?: ReactNode
}

/** Full-screen, phone-width column used by every menu screen. */
export function MenuLayout({ title, aside, onBack, children, footer }: MenuLayoutProps) {
  return (
    <div className="flex h-full justify-center overflow-y-auto bg-surface-subtlest text-[var(--color-text-primary)]">
      <main className="flex w-full max-w-[420px] flex-col gap-group-lg px-inline-lg py-stack-lg">
        <header className="flex items-center gap-group-sm">
          {onBack && (
            <Button variant="ghost" size="sm" onClick={onBack} aria-label="뒤로">
              {'<'}
            </Button>
          )}
          <Text as="h1" variant="typography-headline-md" className="flex-1">
            {title}
          </Text>
          {aside}
        </header>
        <div className="flex flex-1 flex-col gap-group-md">{children}</div>
        {footer && <footer className="flex flex-col gap-group-sm">{footer}</footer>}
      </main>
    </div>
  )
}

export function Stars({ count }: { count: number }) {
  return (
    <Text variant="typography-label-md-medium" className="text-[var(--color-text-warning-strong)]">
      <span role="img" aria-label={`별 ${count}개`}>
        ★ {count}
      </span>
    </Text>
  )
}

export function Gold({ amount }: { amount: number }) {
  return (
    <Text variant="typography-label-md-medium" className="text-[var(--color-text-secondary)]">
      <span role="img" aria-label={`골드 ${amount}`}>
        ● {amount}
      </span>
    </Text>
  )
}

/** Stars and gold side by side, for screen headers. */
export function Wallet({ stars, gold }: { stars: number; gold: number }) {
  return (
    <div className="flex items-center gap-group-sm">
      <Gold amount={gold} />
      <Stars count={stars} />
    </div>
  )
}
