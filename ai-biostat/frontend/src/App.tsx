import type { ComponentType } from 'react'
import { useState } from 'react'
import { useAppState } from '@/app/ServicesContext'
import type { Screen } from '@/app/AppStore'
import { LoginScreen } from '@/screens/LoginScreen'
import { ProfileScreen } from '@/screens/ProfileScreen'
import { DiagnosticScreen, ExitDiagnosticScreen } from '@/screens/DiagnosticScreen'
import { DiagnosticResultScreen, ExitResultScreen } from '@/screens/DiagnosticResultScreen'
import { HomeScreen } from '@/screens/HomeScreen'
import { PlayerScreen } from '@/screens/player/PlayerScreen'
import { TeacherScreen } from '@/screens/teacher/TeacherScreen'
import { CasesScreen } from '@/screens/CasesScreen'
import { TutorScreen } from '@/screens/TutorScreen'
import { AnalysisScreen } from '@/screens/AnalysisScreen'
import { AiCheckScreen } from '@/screens/AiCheckScreen'
import { ProgressScreen } from '@/screens/ProgressScreen'
import { SurveyScreen } from '@/screens/SurveyScreen'
import { ScreenGuard } from '@/ui/ScreenGuard'
import { isTestGroup } from '@/domain/progress/CaseChoice'
import { WelcomeScreen, welcomeSeen } from '@/screens/WelcomeScreen'
import { ConsentScreen } from '@/screens/ConsentScreen'

const SCREENS: Record<Screen, ComponentType> = {
  login: LoginScreen,
  profile: ProfileScreen,
  diag: DiagnosticScreen,
  exitdiag: ExitDiagnosticScreen,
  diagres: DiagnosticResultScreen,
  exitres: ExitResultScreen,
  home: HomeScreen,
  cases: CasesScreen,
  tutor: TutorScreen,
  analysis: AnalysisScreen,
  aicheck: AiCheckScreen,
  progress: ProgressScreen,
  survey: SurveyScreen,
  player: PlayerScreen,
  teacher: TeacherScreen,
}

export function App() {
  const { screen, me } = useAppState()
  const [, rerender] = useState(0)
  // приветствие пилота — один раз при первом входе студента/специалиста (v0.33.0)
  if (me && me.role !== 'teacher' && screen !== 'login' && !welcomeSeen(me.code)) {
    return <WelcomeScreen code={me.code} onClose={() => rerender(n => n + 1)} />
  }
  // v0.39.0: пока студент/специалист не ответил на согласие — только окно согласия (до диагностики)
  const needConsent = !!me && me.role !== 'teacher' && screen !== 'login' && screen !== 'profile' && me.consent === null
  const View = needConsent ? ConsentScreen : SCREENS[screen]
  // защита от скриншотов — только у студентов (решение автора 26.11.2026); тестовые группы «…ТЕСТ» без защиты —
  // админ снимает скриншоты для практического руководства (решение автора 01.12.2026)
  const testGroup = isTestGroup(me?.group)
  return <>{me?.role === 'student' && !testGroup && screen !== 'login' && <ScreenGuard code={me.code} />}<View /></>
}
