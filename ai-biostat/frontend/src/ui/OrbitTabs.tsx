import { useState } from 'react'
import { useTranslation } from 'react-i18next'

type OrbitKey = 'data' | 'method' | 'conclusion' | 'tutor'
const ORBS: { key: OrbitKey; cls: string }[] = [
  { key: 'data', cls: 'orb o1' }, { key: 'method', cls: 'orb o2' }, { key: 'conclusion', cls: 'orb o3' },
]

/** Схема на главной: «Данные — Метод — Вывод» вокруг репетитора; нажатие показывает короткое пояснение. */
export function OrbitTabs() {
  const { t } = useTranslation()
  const [open, setOpen] = useState<OrbitKey>('data')
  return (
    <div className="orbit">
      <div className="orbit-visual" role="group" aria-label={t('overview.orbit.label')}>
        {ORBS.map(o => (
          <button key={o.key} type="button" className={o.cls} aria-pressed={open === o.key} aria-controls="orbit-info" onClick={() => setOpen(o.key)}>
            {t(`overview.orbit.${o.key}`)}
          </button>
        ))}
        <button type="button" className="orb-core" aria-pressed={open === 'tutor'} aria-controls="orbit-info" onClick={() => setOpen('tutor')}>
          <b>AI</b><small>{t('overview.orbit.tutor')}</small>
        </button>
      </div>
      <div className="orbit-info" id="orbit-info" aria-live="polite">
        <b>{t(`overview.orbit.info.${open}.title`)}</b>
        <p>{t(`overview.orbit.info.${open}.text`)}</p>
      </div>
    </div>
  )
}
