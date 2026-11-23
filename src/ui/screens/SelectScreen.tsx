import { Badge, Button, RadioGroup, RadioGroupItem } from '@kyungjong-kim/ui-kit'
import { useState } from 'react'
import type { CharacterId, MetaState, StageId } from '../../core/types'
import type { RunChoice } from '../../flow/session'
import { characterOptions, stageOptions } from '../../menu/select'
import { MenuLayout, Stars } from '../MenuLayout'

interface SelectScreenProps {
  meta: MetaState
  initial: RunChoice
  onStart: (choice: RunChoice) => void
  onBack: () => void
}

export function SelectScreen({ meta, initial, onStart, onBack }: SelectScreenProps) {
  const characters = characterOptions(meta)
  const stages = stageOptions(meta)
  const firstOpen = <T extends { id: string; locked: boolean }>(list: T[], wanted: string): string =>
    list.find((o) => o.id === wanted && !o.locked)?.id ?? list.find((o) => !o.locked)?.id ?? wanted
  const [characterId, setCharacterId] = useState(firstOpen(characters, initial.characterId) as CharacterId)
  const [stageId, setStageId] = useState(firstOpen(stages, initial.stageId) as StageId)

  return (
    <MenuLayout
      title="모험 준비"
      aside={<Stars count={meta.stars} />}
      onBack={onBack}
      footer={
        <Button size="lg" onClick={() => onStart({ characterId, stageId })}>
          출발
        </Button>
      }
    >
      <RadioGroup label="캐릭터" value={characterId} onValueChange={(v) => setCharacterId(v as CharacterId)}>
        {characters.map((c) => (
          <RadioGroupItem key={c.id} value={c.id} label={c.locked ? `${c.name} (잠김)` : c.name} helperText={c.locked ? `해금: ${c.lockHint}` : c.stats} disabled={c.locked} />
        ))}
      </RadioGroup>
      <RadioGroup label="스테이지" value={stageId} onValueChange={(v) => setStageId(v as StageId)}>
        {stages.map((s) => (
          <div key={s.id} className="flex items-start justify-between gap-group-sm">
            <RadioGroupItem value={s.id} label={s.locked ? `${s.name} (잠김)` : s.name} helperText={s.locked ? `해금: ${s.lockHint}` : undefined} disabled={s.locked} />
            {s.best && (
              <Badge variant={s.best === '클리어' ? 'success' : 'outline'} size="sm">
                {s.best}
              </Badge>
            )}
          </div>
        ))}
      </RadioGroup>
    </MenuLayout>
  )
}
