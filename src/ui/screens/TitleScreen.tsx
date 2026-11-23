import { Button, Text } from '@kyungjong-kim/ui-kit'
import type { Screen } from '../../flow/screen'
import { Wallet } from '../MenuLayout'

interface TitleScreenProps {
  stars: number
  gold: number
  show: (screen: Screen) => void
}

export function TitleScreen({ stars, gold, show }: TitleScreenProps) {
  return (
    <div className="flex h-full items-center justify-center bg-surface-subtlest text-[var(--color-text-primary)]">
      <main className="flex w-full max-w-[320px] flex-col items-center gap-group-xl px-inline-lg">
        <div className="flex flex-col items-center gap-group-xs">
          <Text as="h1" variant="typography-display-sm">
            Bag Rogue
          </Text>
          <Text variant="typography-body-md-base" className="text-[var(--color-text-secondary)]">
            가방을 채우고, 살아남아라
          </Text>
          <Wallet stars={stars} gold={gold} />
        </div>
        <nav className="flex w-full flex-col gap-group-sm">
          <Button size="lg" onClick={() => show({ kind: 'select' })}>
            시작
          </Button>
          <Button size="lg" variant="secondary" onClick={() => show({ kind: 'progress' })}>
            성장
          </Button>
          <Button size="lg" variant="ghost" onClick={() => show({ kind: 'settings' })}>
            설정
          </Button>
        </nav>
      </main>
    </div>
  )
}
