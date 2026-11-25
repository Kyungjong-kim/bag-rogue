import { Button, RadioGroup, RadioGroupItem } from '@kyungjong-kim/ui-kit'
import { useState } from 'react'
import type { CharacterId, MetaState, StageId, WeaponId } from '../../core/types'
import type { RunChoice } from '../../flow/session'
import { characterOptions, stageOptions, startWeaponOptions } from '../../menu/select'
import { MenuLayout, Wallet } from '../MenuLayout'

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
  const weapons = startWeaponOptions(meta)
  const NONE = 'none'
  const [startWeapon, setStartWeapon] = useState<string>(weapons.some((w) => w.id === initial.startWeapon) ? (initial.startWeapon ?? NONE) : NONE)
  const chosenWeapon = startWeapon === NONE ? null : (startWeapon as WeaponId)

  return (
    <MenuLayout
      title="모험 준비"
      aside={<Wallet stars={meta.stars} gold={meta.gold} />}
      onBack={onBack}
      footer={
        <Button size="lg" onClick={() => onStart({ characterId, stageId, startWeapon: chosenWeapon })}>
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
          <RadioGroupItem
            key={s.id}
            value={s.id}
            label={s.locked && s.available ? `${s.name} (잠김)` : s.name}
            helperText={s.locked ? (s.lockHint ?? undefined) : (s.best ?? undefined)}
            disabled={s.locked}
          />
        ))}
      </RadioGroup>
      {weapons.length > 0 && (
        <RadioGroup label="추가 시작 무기" value={startWeapon} onValueChange={setStartWeapon}>
          <RadioGroupItem value={NONE} label="없음" />
          {weapons.map((w) => (
            <RadioGroupItem key={w.id} value={w.id} label={w.name} />
          ))}
        </RadioGroup>
      )}
    </MenuLayout>
  )
}
