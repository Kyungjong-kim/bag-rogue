import { Toaster, toast } from '@kyungjong-kim/ui-kit'
import { useEffect } from 'react'
import type { Screen, ScreenStore } from '../flow/screen'
import type { GameSession, Step } from '../flow/session'
import { GrowthScreen } from './screens/GrowthScreen'
import { ResultScreen } from './screens/ResultScreen'
import { SelectScreen } from './screens/SelectScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { TitleScreen } from './screens/TitleScreen'
import { useStoreState } from './useStoreState'

export interface AppProps {
  session: GameSession
  screens: ScreenStore
  /** Moves the game to a flow step (starts scenes or shows a menu). */
  goTo: (step: Step) => void
}

/** React menus over the Phaser canvas. Renders nothing while the game (battle or prep) is on screen. */
export function App({ session, screens, goTo }: AppProps) {
  const screen = useStoreState(screens)
  const meta = useStoreState(session.meta)
  const inMenu = screen.kind !== 'game'

  useEffect(() => {
    if (inMenu) for (const notice of session.notices.splice(0)) toast(notice)
  }, [inMenu, session])

  const show = (next: Screen): void => {
    screens.dispatch(next)
  }
  const toTitle = () => show({ kind: 'title' })

  return (
    <>
      {inMenu && (
        <div className="pointer-events-auto h-full">
          {screen.kind === 'title' && <TitleScreen stars={meta.stars} gold={meta.gold} show={show} />}
          {screen.kind === 'select' && <SelectScreen meta={meta} initial={session.lastChoice} onStart={(choice) => goTo(session.startRun(choice))} onBack={toTitle} />}
          {screen.kind === 'progress' && (
            <GrowthScreen
              meta={meta}
              onLevelUp={() => session.meta.dispatch({ type: 'levelUp' })}
              onBuyPerk={(id) => session.meta.dispatch({ type: 'buyPerk', id })}
              onBack={toTitle}
            />
          )}
          {screen.kind === 'settings' && (
            <SettingsScreen
              onReset={() => {
                goTo(session.resetProgress())
                toast('모든 기록을 삭제했습니다')
              }}
              onBack={toTitle}
            />
          )}
          {screen.kind === 'result' && (
            <ResultScreen outcome={screen.outcome} totalStars={meta.stars} onAgain={() => goTo(session.startRun(session.lastChoice))} onTitle={() => goTo(session.dismissResult())} />
          )}
        </div>
      )}
      {/* Above the footer buttons, clear of the screen title. */}
      <Toaster position="bottom-center" offset={128} mobileOffset={{ bottom: 128 }} />
    </>
  )
}
