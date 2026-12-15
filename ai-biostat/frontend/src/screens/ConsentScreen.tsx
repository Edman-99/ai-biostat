import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAppState, useServices } from '@/app/ServicesContext'
import { CONSENT_VERSION } from '@/domain/consent/Consent'
import { Note } from '@/ui/common'
import { TopBar } from '@/ui/TopBar'

/** Текст согласия (i18n consent.paragraphs). */
export function ConsentText() {
  const { t } = useTranslation()
  return (
    <div className="consent-text">
      {(t('consent.paragraphs', { returnObjects: true }) as string[]).map(p => <p key={p}>{p}</p>)}
    </div>
  )
}

/** Кнопки «согласен / не согласен». */
export function ConsentButtons({ onDone }: { onDone?: () => void }) {
  const { t } = useTranslation()
  const { session } = useServices()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const answer = async (agree: boolean) => {
    setBusy(true); setError('')
    try { await session.giveConsent(agree, CONSENT_VERSION); onDone?.() }
    catch (e) { setError((e as Error).message) }
    finally { setBusy(false) }
  }
  return (
    <>
      {error && <Note kind="bad">{error}</Note>}
      <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
        <button className="btn primary" disabled={busy} onClick={() => answer(true)}>{t('consent.agree')}</button>
        <button className="btn" disabled={busy} onClick={() => answer(false)}>{t('consent.decline')}</button>
      </div>
    </>
  )
}

/** Приветствие (текст автора) и согласие на одном экране. Окно при входе: пока студент/специалист не ответил, сайт показывает только его. */
export function ConsentScreen() {
  const { t } = useTranslation()
  return (
    <>
      <TopBar />
      <main className="center" style={{ maxWidth: 760 }}>
        <p className="eyebrow">{t('welcome.eyebrow')}</p>
        <h1 className="serif">{t('welcome.title')}</h1>
        <div className="panel consent-text">
          {(t('welcome.paragraphs', { returnObjects: true }) as string[]).map(p => <p key={p}>{p}</p>)}
        </div>
        <h2 className="serif" style={{ margin: '24px 0 8px' }}>{t('consent.title')}</h2>
        <div className="panel"><ConsentText /><ConsentButtons /></div>
      </main>
    </>
  )
}

/** Блок в профиле: статус, перечитать лист, отозвать/дать согласие. */
export function ConsentProfile() {
  const { t } = useTranslation()
  const { session } = useServices()
  const me = useAppState().me!
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  if (me.role === 'teacher') return null
  return (
    <div className="panel">
      <h2 style={{ marginTop: 0 }}>{t('consent.profileTitle')}</h2>
      <Note kind={me.consent ? 'ok' : 'warn'}>{t(me.consent ? 'consent.statusYes' : 'consent.statusNo')}</Note>
      <button className="btn ghost small" onClick={() => setOpen(o => !o)}>{open ? '▾' : '▸'} {t('consent.readAgain')}</button>
      {open && <ConsentText />}
      <div className="row" style={{ marginTop: 12 }}>
        {me.consent
          ? <button className="btn" disabled={busy} onClick={async () => { setBusy(true); try { await session.giveConsent(false, '') } finally { setBusy(false) } }}>{t('consent.withdraw')}</button>
          : (open ? <ConsentButtons /> : <button className="btn primary" onClick={() => setOpen(true)}>{t('consent.give')}</button>)}
      </div>
    </div>
  )
}
