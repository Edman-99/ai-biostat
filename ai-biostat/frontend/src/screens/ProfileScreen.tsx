import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAppState, useServices } from '@/app/ServicesContext'
import { Note } from '@/ui/common'
import { TopBar } from '@/ui/TopBar'
import { ChangePasswordForm } from './ChangePasswordForm'

/**
 * Профиль. required — студент/специалист ещё не указал фамилию и имя: дальше работать нельзя, пока не заполнит
 * (решение автора 01.12.2026 — преподаватель должен видеть, чья работа; в выгрузки ФИО не попадает).
 */
export function ProfileScreen({ required = false }: { required?: boolean }) {
  const { t } = useTranslation()
  const { app, session } = useServices()
  const me = useAppState().me!
  const [last, setLast] = useState(me.last_name || '')
  const [first, setFirst] = useState(me.first_name || '')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  const filled = !!last.trim() && !!first.trim()
  const save = async () => {
    if (required && !filled) { setMsg(t('profile.requiredMsg')); return }
    setBusy(true); setMsg(t('common.saving'))
    try {
      await session.updateProfile(first.trim(), last.trim())
      setMsg(t('common.saved'))
      if (!required) setTimeout(() => app.closeProfile(), 500)
    } catch (e) { setMsg((e as Error).message); setBusy(false) }
  }

  return (
    <>
      <TopBar />
      <main className="center">
        <div className="panel">
          <h1>{t('profile.title')}</h1>
          {required && <Note kind="warn">{t('profile.required')}</Note>}
          <p className="muted">{t(`roles.${me.role}`)} · {t('common.code')} <b>{me.code}</b>{me.group ? ` · ${t('common.group', { group: me.group })}` : ''}</p>
          <p className="small muted">{t('profile.privacy')}</p>
          <label className="f" htmlFor="pln">{t('profile.lastName')}</label>
          <input className="t" id="pln" value={last} onChange={e => setLast(e.target.value)} autoComplete="family-name" />
          <label className="f" htmlFor="pfn">{t('profile.firstName')}</label>
          <input className="t" id="pfn" value={first} onChange={e => setFirst(e.target.value)} autoComplete="given-name" />
          <div className="row" style={{ marginTop: 20 }}>
            {!required && <button className="btn" onClick={() => app.closeProfile()}>{t('common.backArrow')}</button>}
            <button className="btn primary" disabled={busy || (required && !filled)} onClick={save}>{required ? t('profile.saveContinue') : t('common.save')}</button>
          </div>
          <div className="hint">{msg}</div>
        </div>
        {!required && <ChangePasswordForm />}
      </main>
    </>
  )
}
