import { AlertDialog, Button, Card, CardBody, Text } from '@kyungjong-kim/ui-kit'
import { MenuLayout } from '../MenuLayout'

interface SettingsScreenProps {
  onReset: () => void
  onBack: () => void
}

const CONTROLS: readonly [string, string][] = [
  ['이동', '화면을 누른 채 끌기 · WASD/방향키'],
  ['공격', '자동 — 가방 속 무기가 가까운 적을 노림'],
  ['배치', '대기칸·가방의 아이템을 끌어 놓기'],
  ['회전', '끄는 중 다른 손가락 탭 · R · 회전 버튼'],
  ['판매', '판매 영역으로 끌기'],
  ['설명', '길게 누르기 · 마우스 올리기'],
  ['일시정지', '전투 중 Ⅱ 버튼 · Esc'],
]

export function SettingsScreen({ onReset, onBack }: SettingsScreenProps) {
  return (
    <MenuLayout title="설정" onBack={onBack}>
      <Card>
        <CardBody className="flex flex-col gap-group-xs">
          <Text variant="typography-label-lg-medium">조작</Text>
          {CONTROLS.map(([name, how]) => (
            <div key={name} className="flex gap-group-sm">
              <Text variant="typography-label-md-medium" className="w-16 shrink-0">
                {name}
              </Text>
              <Text variant="typography-body-sm-base" className="text-[var(--color-text-secondary)]">
                {how}
              </Text>
            </div>
          ))}
        </CardBody>
      </Card>
      <AlertDialog
        trigger={<Button variant="destructive">모든 기록 삭제</Button>}
        title="모든 기록을 삭제할까요?"
        description="별, 강화, 해금, 최고 기록, 첫 판 안내 기록이 모두 지워지고 되돌릴 수 없습니다."
        actionText="삭제"
        cancelText="취소"
        destructive
        onAction={onReset}
      />
    </MenuLayout>
  )
}
