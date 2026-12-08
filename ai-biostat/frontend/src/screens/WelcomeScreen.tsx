import { useTranslation } from 'react-i18next'
import { TopBar } from '@/ui/TopBar'

const key = (code: string) => `aib_welcome_${code}`

/** Приветствие показывали этому участнику на этом устройстве? */
export function welcomeSeen(code: string): boolean {
  try { return localStorage.getItem(key(code)) === '1' } catch { return true }
}

/**
 * Приветствие пилота (v0.33.0, текст автора 08.12.2026): один раз при первом входе студента/специалиста, до диагностики.
 * Информированное согласие автор решил пока не делать (вариант с согласием — коммит 89028fc, отменён 74bfbcb).
 */
export function WelcomeScreen({ code, onClose }: { code: string; onClose: () => void }) {
  const { t } = useTranslation()
  const close = () => {
    try { localStorage.setItem(key(code), '1') } catch { /* приватный режим — покажем ещё раз */ }
    onClose()
  }
  return (
    <>
      <TopBar />
      <main className="center" style={{ maxWidth: 680 }}>
        <div className="panel">
          <p className="eyebrow">{t('welcome.eyebrow')}</p>
          <h1 className="serif">{t('welcome.title')}</h1>
          {(t('welcome.paragraphs', { returnObjects: true }) as string[]).map(p => <p key={p} style={{ lineHeight: 1.6 }}>{p}</p>)}
          <p><b>{t('welcome.thanks')}</b></p>
          <button className="btn primary" onClick={close}>{t('welcome.start')} →</button>
        </div>
      </main>
    </>
  )
}
