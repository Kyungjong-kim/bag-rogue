import { Badge, Button, Card, CardBody, Progress, Tabs, TabsContent, TabsList, TabsTrigger, Text } from '@kyungjong-kim/ui-kit'
import type { MetaState, UpgradeKey } from '../../core/types'
import { unlockRows, upgradeRows } from '../../menu/progress'
import { MenuLayout, Stars } from '../MenuLayout'

interface ProgressScreenProps {
  meta: MetaState
  onBuy: (key: UpgradeKey) => void
  onBack: () => void
}

export function ProgressScreen({ meta, onBuy, onBack }: ProgressScreenProps) {
  return (
    <MenuLayout title="해금·강화" aside={<Stars count={meta.stars} />} onBack={onBack}>
      <Tabs defaultValue="upgrades" className="flex flex-col gap-group-md">
        <TabsList>
          <TabsTrigger value="upgrades">강화</TabsTrigger>
          <TabsTrigger value="unlocks">해금</TabsTrigger>
        </TabsList>
        <TabsContent value="upgrades" className="flex flex-col gap-group-sm">
          {upgradeRows(meta).map((u) => (
            <Card key={u.key}>
              <CardBody className="flex flex-col gap-group-sm">
                <div className="flex items-center justify-between">
                  <Text variant="typography-label-lg-medium">{u.name}</Text>
                  <Text variant="typography-label-md-base" className="text-[var(--color-text-secondary)]">
                    {u.effect}
                  </Text>
                </div>
                <Progress value={u.level} max={u.max} size="sm" label={`단계 ${u.level}/${u.max}`} />
                <Button size="sm" variant="secondary" disabled={!u.canBuy} onClick={() => onBuy(u.key)}>
                  {u.nextCost === null ? '최대 단계' : `★ ${u.nextCost} 강화`}
                </Button>
              </CardBody>
            </Card>
          ))}
        </TabsContent>
        <TabsContent value="unlocks" className="flex flex-col gap-group-sm">
          {unlockRows(meta).map((u) => (
            <Card key={u.id}>
              <CardBody className="flex items-center justify-between gap-group-sm">
                <div className="flex flex-col">
                  <Text variant="typography-label-lg-medium">{u.name}</Text>
                  <Text variant="typography-caption" className="text-[var(--color-text-tertiary)]">
                    {u.condition}
                  </Text>
                </div>
                <Badge variant={u.unlocked ? 'success' : 'outline'} size="sm">
                  {u.unlocked ? '해금됨' : '잠김'}
                </Badge>
              </CardBody>
            </Card>
          ))}
        </TabsContent>
      </Tabs>
    </MenuLayout>
  )
}
