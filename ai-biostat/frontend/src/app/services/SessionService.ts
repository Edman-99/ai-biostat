import type { AuthApi } from '@/api/AuthApi'
import type { ProgressApi } from '@/api/ProgressApi'
import type { AppStore } from '../AppStore'
import type { LanguageService } from './LanguageService'
import type { DiagnosticEvaluator } from '@/domain/diagnostic/Diagnostic'
import type { SavedState } from '@/domain/progress/types'
import type { CaseEditsService } from './CaseEditsService'

/** Вход, выход, восстановление сессии и профиль. */
export class SessionService {
  constructor(
    private app: AppStore,
    private auth: AuthApi,
    private progress: ProgressApi,
    private lang: LanguageService,
    private diagnostic: DiagnosticEvaluator,
    private caseEdits: CaseEditsService,
  ) {}

  /**
   * Диагностику нужно пройти заново, если ответы старого демо (4 вопроса) не подходят к нынешней или если она
   * отмечена пройденной, но результата нет (пустые pct — осталось от тестов; окно «Диагностика» было пустым, v0.30.1).
   */
  private normalize(saved: SavedState | null): SavedState | null {
    if (!saved || !saved.diagDone) return saved
    const noResult = !saved.pct || Object.keys(saved.pct).length === 0
    if (this.diagnostic.matches(saved.diagAns) && !noResult) return saved
    return { ...saved, diagAns: [], diagDone: false, pct: null }
  }

  /** При открытии сайта: если cookie сессии жива — сразу в работу. */
  async restore(): Promise<void> {
    try {
      const me = await this.auth.me()
      this.lang.applyDefault(me.lang)
      await this.caseEdits.load()
    this.app.signIn(me, this.normalize(await this.progress.load()))
    } catch {
      this.app.navigate('login')
    }
  }

  async login(code: string, password: string): Promise<void> {
    const me = await this.auth.login(code, password)
    this.lang.applyDefault(me.lang)
    await this.caseEdits.load()
    this.app.signIn(me, this.normalize(await this.progress.load()))
  }

  /** Обновить данные о себе (например, преподаватель открыл итоговую диагностику). Ошибки сети не мешают. */
  async refreshMe(): Promise<void> {
    try { this.app.setMe(await this.auth.me()) } catch { /* остаёмся с прежними данными */ }
  }

  /** Согласие на участие в исследовании (или отказ / отзыв); сразу обновляем me — окно согласия закрывается. */
  async giveConsent(agree: boolean, version: string): Promise<void> {
    await this.auth.consent(agree, version)
    const me = this.app.getState().me
    if (me) this.app.setMe({ ...me, consent: agree })
  }

  async logout(): Promise<void> {
    try { await this.auth.logout() } catch { /* всё равно выходим */ }
    location.reload()
  }

  async changePassword(oldPassword: string, newPassword: string): Promise<void> {
    await this.auth.changePassword(oldPassword, newPassword)
  }
}
