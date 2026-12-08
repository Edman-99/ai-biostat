import type { AppStore, Screen } from '../AppStore'

/**
 * Кнопки браузера «← / →» (v0.33.2): каждый переход между экранами пишется в историю браузера, «назад» возвращает
 * на предыдущий экран сайта (раньше уводил со страницы — сайт одностраничный). Шаги внутри кейса — кнопками кейса.
 */
export class BrowserHistory {
  private last: Screen | null = null
  private fromPop = false

  constructor(private app: AppStore) {}

  start(): void {
    this.last = this.app.getState().screen
    history.replaceState({ screen: this.last }, '')
    this.app.subscribe(() => {
      const screen = this.app.getState().screen
      if (screen === this.last) return
      this.last = screen
      if (this.fromPop) { this.fromPop = false; return }
      // вход/выход — не в историю: «назад» не должен возвращать на экран входа
      if (screen === 'login') history.replaceState({ screen }, '')
      else history.pushState({ screen }, '')
    })
    window.addEventListener('popstate', e => {
      const target = (e.state as { screen?: Screen } | null)?.screen
      const s = this.app.getState()
      if (!target || !s.me || target === 'login') { history.pushState({ screen: s.screen }, ''); return }
      const to = this.safe(target)
      if (to === s.screen) return
      this.fromPop = true
      this.app.navigate(to)
    })
  }

  /** Пройденную диагностику заново не открываем — показываем результат. */
  private safe(target: Screen): Screen {
    const s = this.app.getState()
    if (target === 'diag' && s.diag.done) return 'diagres'
    if (target === 'exitdiag' && s.exit.done) return 'exitres'
    if (target === 'player' && !s.activeCaseId) return 'cases'
    if (target === 'teacher' && s.me?.role !== 'teacher') return 'home'
    return target
  }
}
