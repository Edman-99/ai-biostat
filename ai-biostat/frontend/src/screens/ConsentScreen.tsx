import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAppState, useServices } from '@/app/ServicesContext'
import { CONSENT_VERSION } from '@/domain/consent/Consent'
import { Note } from '@/ui/common'
import { TopBar } from '@/ui/TopBar'

/** Информационный лист исследования (тексты — i18n consent.sections). */
export function ConsentText() {
  const { t } = useTranslation()
  const sections = t('consent.sections', { returnObjects: true }) as [string, string][]
  return (
    <div className="consent-text">
      {sections.map(([h, p]) => <div key={h}><h3>{h}</h3><p>{p}</p></div>)}
      <p className="small muted">{t('consent.version', { v: CONSENT_VERSION })}</p>
    </div>
  )
}

/** Кнопки «согласен / не согласен»; согласие — только после отметки «прочитал(а), мне 18 лет». */
export function ConsentButtons({ onDone }: { onDone?: () => void }) {
  const { t } = useTranslation()
  const { session } = useServices()
  const [read, setRead] = useState(false)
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
      <label className="row" style={{ gap: 8, alignItems: 'flex-start', margin: '16px 0 12px' }}>
        <input type="checkbox" checked={read} onChange={e => setRead(e.target.checked)} style={{ marginTop: 4 }} />
        <span>{t('consent.confirm')}</span>
      </label>
      {error && <Note kind="bad">{error}</Note>}
      <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
        <button className="btn primary" disabled={!read || busy} onClick={() => answer(true)}>{t('consent.agree')}</button>
        <button className="btn" disabled={busy} onClick={() => answer(false)}>{t('consent.decline')}</button>
      </div>
    </>
  )
}

/** Окно при входе: пока студент/специалист не ответил, сайт показывает только его. */
export function ConsentScreen() {
  const { t } = useTranslation()
  return (
    <>
      <TopBar />
      <main className="center" style={{ maxWidth: 760 }}>
        <p className="eyebrow">{t('consent.eyebrow')}</p>
        <h1 className="serif">{t('consent.title')}</h1>
        <p className="muted">{t('consent.lead')}</p>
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
