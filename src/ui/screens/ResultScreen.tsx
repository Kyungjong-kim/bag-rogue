import { Badge, Button, Card, CardBody, Text } from '@kyungjong-kim/ui-kit'
import type { RunOutcome } from '../../flow/session'
import { resultView } from '../../menu/result'
import { MenuLayout } from '../MenuLayout'

interface ResultScreenProps {
  outcome: RunOutcome
  totalStars: number
  onAgain: () => void
  onTitle: () => void
}

export function ResultScreen({ outcome, totalStars, onAgain, onTitle }: ResultScreenProps) {
  const view = resultView(outcome)
  return (
    <MenuLayout
      title={view.title}
      footer={
        <>
          <Button size="lg" onClick={onAgain}>
            다시 하기
          </Button>
          <Button size="lg" variant="ghost" onClick={onTitle}>
            타이틀로
          </Button>
        </>
      }
    >
      <Card>
        <CardBody className="flex flex-col gap-group-sm">
          <Text variant="typography-body-md-medium">{view.reached}</Text>
          <Text variant="typography-body-sm-base" className="text-[var(--color-text-secondary)]">
            얻은 코인 {view.coins}
          </Text>
          <Text variant="typography-label-lg-medium" className="text-[var(--color-text-warning-strong)]">
            ★ +{view.starsGained} (보유 {totalStars}) · 골드 +{view.gold}
          </Text>
        </CardBody>
      </Card>
      {view.unlocks.length > 0 && (
        <Card>
          <CardBody className="flex flex-col gap-group-xs">
            <Text variant="typography-label-lg-medium">새로 해금</Text>
            <div className="flex flex-wrap gap-group-xs">
              {view.unlocks.map((name) => (
                <Badge key={name} variant="success">
                  {name}
                </Badge>
              ))}
            </div>
          </CardBody>
        </Card>
      )}
    </MenuLayout>
  )
}
