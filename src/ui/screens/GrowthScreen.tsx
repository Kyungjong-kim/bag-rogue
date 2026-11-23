import { Badge, Button, Card, CardBody, Progress, Tabs, TabsContent, TabsList, TabsTrigger, Text } from '@kyungjong-kim/ui-kit'
import type { MetaState, PerkId } from '../../core/types'
import { growthView, perkTiers, unlockRows } from '../../menu/progress'
import { MenuLayout, Wallet } from '../MenuLayout'

interface GrowthScreenProps {
  meta: MetaState
  onLevelUp: () => void
  onBuyPerk: (id: PerkId) => void
  onBack: () => void
}

/** 성장 (gold levels), 돌파 (star perks) and 해금 (unlock list). */
export function GrowthScreen({ meta, onLevelUp, onBuyPerk, onBack }: GrowthScreenProps) {
  const growth = growthView(meta)
  return (
    <MenuLayout title="성장" aside={<Wallet stars={meta.stars} gold={meta.gold} />} onBack={onBack}>
      <Tabs defaultValue="growth" className="flex flex-col gap-group-md">
        <TabsList>
          <TabsTrigger value="growth">성장</TabsTrigger>
          <TabsTrigger value="perks">돌파</TabsTrigger>
          <TabsTrigger value="unlocks">해금</TabsTrigger>
        </TabsList>
        <TabsContent value="growth" className="flex flex-col gap-group-sm">
          <Card>
            <CardBody className="flex flex-col gap-group-sm">
              <div className="flex items-center justify-between">
                <Text variant="typography-headline-sm">Lv {growth.level}</Text>
                <Text variant="typography-label-md-base" className="text-[var(--color-text-secondary)]">
                  최대 Lv {growth.cap}
                </Text>
              </div>
              <Progress value={growth.level} max={growth.max} size="sm" label={`성장 ${growth.level}/${growth.max}`} />
              {growth.nextGain && <Text variant="typography-body-sm-base">다음 레벨: {growth.nextGain}</Text>}
              {growth.needsBreakthrough && (
                <Text variant="typography-body-sm-base" className="text-[var(--color-text-warning-strong)]">
                  돌파해야 더 올릴 수 있어요 (돌파 탭)
                </Text>
              )}
              <Button
                disabled={!growth.canLevel}
                onClick={onLevelUp}
                aria-label={growth.nextCost === null ? undefined : `${growth.nextCost} 올리기 (골드, 레벨 +1)`}
              >
                {growth.nextCost === null ? (growth.needsBreakthrough ? '돌파 필요' : '최대 레벨') : `● ${growth.nextCost} 올리기`}
              </Button>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="flex flex-col gap-group-xs">
              <Text variant="typography-label-lg-medium">누적 효과</Text>
              {growth.totals.map((line) => (
                <Text key={line} variant="typography-body-sm-base" className="text-[var(--color-text-secondary)]">
                  {line}
                </Text>
              ))}
            </CardBody>
          </Card>
        </TabsContent>
        <TabsContent value="perks" className="flex flex-col gap-group-sm">
          {perkTiers(meta).map((t) => (
            <Card key={t.tier}>
              <CardBody className="flex flex-col gap-group-sm">
                <div className="flex items-center justify-between">
                  <Text variant="typography-label-lg-medium">돌파 {t.tier} · Lv {t.requiredLevel}</Text>
                  <Badge variant={t.opened ? 'success' : t.reached ? 'warning' : 'outline'} size="sm">
                    {t.opened ? '돌파함' : t.reached ? '돌파 가능' : `Lv ${t.requiredLevel} 필요`}
                  </Badge>
                </div>
                {t.perks.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-group-sm">
                    <div className="flex flex-col">
                      <Text variant="typography-label-md-medium">{p.name}</Text>
                      <Text variant="typography-caption" className="text-[var(--color-text-tertiary)]">
                        {p.description}
                      </Text>
                    </div>
                    {p.owned ? (
                      <Badge variant="success" size="sm">
                        보유
                      </Badge>
                    ) : (
                      <div className="flex shrink-0 flex-col items-end gap-group-xxs">
                        <Button size="sm" variant="secondary" disabled={!p.canBuy} onClick={() => onBuyPerk(p.id)} aria-label={`${p.name} ★ ${t.cost}`}>
                          ★ {t.cost}
                        </Button>
                        {p.blocked && (
                          <Text variant="typography-caption" className="text-[var(--color-text-tertiary)]">
                            {p.blocked === 'level' ? `Lv ${t.requiredLevel} 필요` : '별 부족'}
                          </Text>
                        )}
                      </div>
                    )}
                  </div>
                ))}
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
