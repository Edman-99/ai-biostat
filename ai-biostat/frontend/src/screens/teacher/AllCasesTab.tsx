import { useTranslation } from 'react-i18next'
import { useServices } from '@/app/ServicesContext'
import { CASE_FOLDERS, PILOT_CATALOG } from '@/cases/CaseRegistry'
import { useLang } from '@/core/i18n'
import { pick } from '@/core/localized'
import { PageHead } from '@/ui/AppShell'
import { useCaseLabel } from '../useCaseLabel'

/** Вкладка главного преподавателя: все кейсы пилота, разложенные по папкам ОП, с предпросмотром. */
export function AllCasesTab() {
  const { t } = useTranslation()
  const lang = useLang()
  const { app } = useServices()
  const { label } = useCaseLabel()

  return (
    <>
      <PageHead eyebrow={t('teacher.tabs.cases')} title={t('teacher.allCases.title')} lead={t('teacher.allCases.lead')} />
      {CASE_FOLDERS.map(f => {
        const items = PILOT_CATALOG.filter(f.match)
        return (
          <details key={f.key} className="panel case-folder" open>
            <summary>
              <span className="folder-icon" aria-hidden>📁</span>
              <b>{t(`teacher.allCases.folder.${f.key}`)}</b>
              <span className="muted small">{t('teacher.allCases.count', { count: items.length })}</span>
            </summary>
            <p className="small muted" style={{ margin: '6px 0 14px' }}>{t(`teacher.allCases.who.${f.key}`)}</p>
            <div className="case-grid">
              {items.map(e => (
                <article key={e.id} className="case-card">
                  <div className="case-top"><span>{pick(e.methods, lang)}</span><b>{label(e.id, true)}</b></div>
                  <h2>{pick(e.title, lang)}</h2>
                  {e.draft && <span className="tag" style={{ alignSelf: 'flex-start' }}>{t('builder.status.draft')}</span>}
                  <button className="btn" onClick={() => app.previewCase(e.id)}>{t('teacher.allCases.open')} →</button>
                </article>
              ))}
            </div>
          </details>
        )
      })}
    </>
  )
}
