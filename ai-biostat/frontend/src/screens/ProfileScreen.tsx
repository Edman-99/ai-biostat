import { useTranslation } from 'react-i18next'
import { useAppState, useServices } from '@/app/ServicesContext'
import { TopBar } from '@/ui/TopBar'
import { ChangePasswordForm } from './ChangePasswordForm'
import { ConsentProfile } from './ConsentScreen'

/** Профиль: код, роль, группа и смена пароля. Имён в системе нет — только коды (решение автора 01.12.2026). */
export function ProfileScreen() {
  const { t } = useTranslation()
  const { app } = useServices()
  const me = useAppState().me!
  return (
    <>
      <TopBar />
      <main className="center">
        <div className="panel">
          <h1>{t('profile.title')}</h1>
          <p className="muted">{t(`roles.${me.role}`)} · {t('common.code')} <b>{me.code}</b>{me.group ? ` · ${t('common.group', { group: me.group })}` : ''}</p>
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn" onClick={() => app.closeProfile()}>{t('common.backArrow')}</button>
          </div>
        </div>
        <ConsentProfile />
        <ChangePasswordForm />
      </main>
    </>
  )
}
