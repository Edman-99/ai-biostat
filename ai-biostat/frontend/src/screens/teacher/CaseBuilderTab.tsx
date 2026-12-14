import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useServices } from '@/app/ServicesContext'
import type { Lang } from '@/api/types'
import type { VarType } from '@/domain/cases/CaseDefinition'
import {
  blanksOf, buildCustomCase, dataOf, emptySpec, emptyText, keywordsPattern, LAZY, LANGS, PREVIEW_ROWS, problemsOf, textFor,
  type CustomCaseSpec, type CustomProgram, type CustomText,
} from '@/domain/cases/CustomCase'
import { Note } from '@/ui/common'
import { PageHead } from '@/ui/AppShell'

const PROGRAMS: CustomProgram[] = ['med', 'stom', 'oz', 'pharm', 'spec']
const TYPES: VarType[] = ['q', 'n', 'o', 'b', 'id']
const LANG_LABEL: Record<Lang, string> = { ru: 'RU', kk: 'KZ', en: 'EN' }
const OPEN_KEY = 'aib-builder-open'   // какой кейс был открыт (возврат из предпросмотра)

const remember = (id: string | null) => { try { id ? sessionStorage.setItem(OPEN_KEY, id) : sessionStorage.removeItem(OPEN_KEY) } catch { /* нет */ } }
const remembered = () => { try { return sessionStorage.getItem(OPEN_KEY) } catch { return null } }

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="bfield"><span>{label}</span>{children}</label>
}

function Section({ title, children, open = false }: { title: string; children: ReactNode; open?: boolean }) {
  return <details className="panel bsec" open={open}><summary><b>{title}</b></summary><div className="bsec-body">{children}</div></details>
}

/** Форма одного кейса. Общие поля (данные, типы, код, правильные ответы) — в spec; тексты — в spec.text[язык]. */
function Builder({ initial, onClose }: { initial: CustomCaseSpec; onClose: () => void }) {
  const { t } = useTranslation()
  const { customCases, caseEdits, codeRunner, app } = useServices()
  const [spec, setSpec] = useState<CustomCaseSpec>(initial)
  const [lang, setLang] = useState<Lang>(initial.sourceLang)
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null)
  const [runMsg, setRunMsg] = useState<Record<string, string>>({})

  const T: CustomText = { ...emptyText(), ...spec.text[lang] }
  const base = textFor(spec, spec.sourceLang)
  const ph = (k: keyof CustomText) => (lang !== spec.sourceLang ? String(base[k] ?? '') : '')
  const setT = <K extends keyof CustomText>(k: K, v: CustomText[K]) =>
    setSpec(s => ({ ...s, text: { ...s.text, [lang]: { ...emptyText(), ...s.text[lang], [k]: v } } }))
  const setArr = (k: 'methodOptions' | 'checklist' | 'checklistKeywords' | 'fragments' | 'chartLabels' | 'dataErrors', i: number, v: string) => {
    const arr = [...(T[k] as string[])]; while (arr.length <= i) arr.push(''); arr[i] = v; setT(k, arr)
  }
  const { columns, rows } = useMemo(() => { try { return dataOf(spec) } catch { return { columns: [], rows: [] } } }, [spec])
  const problems = useMemo(() => { try { return problemsOf(spec) } catch { return [{ key: 'csv' }] } }, [spec])
  const def = useMemo(() => { try { return buildCustomCase(spec, spec.sourceLang) } catch { return null } }, [spec])

  const persist = async (next: CustomCaseSpec): Promise<string> => {
    if (next.id) { await customCases.save(next.id, next); return next.id }
    const { id } = await customCases.create(next)
    setSpec(s => ({ ...s, id })); remember(id)
    return id
  }
  const act = async (label: string, f: () => Promise<void>) => {
    setBusy(label); setMsg(null)
    try { await f() } catch (e) { setMsg({ kind: 'bad', text: (e as Error).message }) } finally { setBusy('') }
  }
  const save = (status = spec.status) => act('save', async () => {
    const next = { ...spec, status }
    await persist(next); setSpec(s => ({ ...s, status })); await caseEdits.load()
    setMsg({ kind: 'ok', text: t('builder.saved') })
  })
  const preview = () => act('preview', async () => {
    const id = await persist(spec); await caseEdits.load(); remember(id); app.previewCase(id)
  })
  const translate = () => act('translate', async () => {
    const src = { ...emptyText(), ...spec.text[spec.sourceLang] }
    const out: CustomCaseSpec['text'] = { ...spec.text }
    for (const target of LANGS.filter(l => l !== spec.sourceLang)) {
      const { texts } = await customCases.translate(spec.sourceLang, target, src)
      out[target] = { ...emptyText(), ...texts }
    }
    setSpec(s => ({ ...s, text: out }))
    setMsg({ kind: 'ok', text: t('builder.translated') })
  })
  const run = (L: 'R' | 'Python') => act(`run${L}`, async () => {
    if (!def) return
    setRunMsg(m => ({ ...m, [L]: t('builder.f.running') }))
    const answers = blanksOf(spec.code[L]).answers
    const res = await codeRunner.run({ def: { ...def, code: { ...def.code, outputs: { R: '', Python: '' } } }, lang: L, mode: 'template', blanks: answers, code: '' }, () => {})
    if (res.simulated) { setRunMsg(m => ({ ...m, [L]: t('builder.f.runSim') })); return }
    if (!res.ok) { setRunMsg(m => ({ ...m, [L]: t('builder.f.runFail', { err: res.error || res.kind }) })); return }
    setSpec(s => ({ ...s, outputs: { ...s.outputs, [L]: res.output } }))
    setRunMsg(m => ({ ...m, [L]: '' }))
  })
  const upload = (file: File | undefined) => {
    if (!file) return
    file.text().then(text => setSpec(s => ({ ...s, csv: text, fileName: s.fileName === 'data.csv' ? file.name : s.fileName, types: {}, accepted: {}, outcome: '', errors: [] })))
  }
  const setErr = (i: number, patch: Partial<CustomCaseSpec['errors'][number]>) =>
    setSpec(s => ({ ...s, errors: s.errors.map((e, j) => (j === i ? { ...e, ...patch } : e)) }))
  const check = (ok: boolean, label: string) => <li key={label} className={ok ? 'ok' : 'bad'}>{ok ? '✓' : '✗'} {label}</li>
  const ta = (k: keyof CustomText, rowsN = 3) => (
    <textarea className="t" rows={rowsN} value={String(T[k] ?? '')} placeholder={ph(k)} onChange={e => setT(k, e.target.value as never)} />
  )
  const inp = (k: keyof CustomText) => <input className="t" value={String(T[k] ?? '')} placeholder={ph(k)} onChange={e => setT(k, e.target.value as never)} />

  return (
    <>
      <button className="btn ghost" onClick={() => { remember(null); onClose() }}>{t('builder.back')}</button>
      <h1 className="serif" style={{ marginTop: 8 }}>{T.title || base.title || t('builder.untitled')} {spec.id && <span className="tag">#{spec.id}</span>} <span className="tag">{t(`builder.status.${spec.status}`)}</span></h1>

      <div className="spread builder-langs">
        <div className="row"><span className="small muted">{t('builder.langTabs')}:</span>
          <div className="lang">{LANGS.map(l => <button key={l} aria-pressed={lang === l} onClick={() => setLang(l)}>{LANG_LABEL[l]}{l === spec.sourceLang ? ' ★' : ''}</button>)}</div>
        </div>
        <button className="btn" disabled={!!busy} onClick={translate}>{busy === 'translate' ? t('builder.translating') : t('builder.translate')}</button>
      </div>
      <p className="small muted">{t('builder.langNote')}</p>

      <Section title={t('builder.sec.basic')} open>
        <div className="bgrid">
          <Field label={t('builder.program')}>
            <select className="t" value={spec.program} onChange={e => setSpec(s => ({ ...s, program: e.target.value as CustomProgram }))}>
              {PROGRAMS.map(p => <option key={p} value={p}>{t(`teacher.allCases.folder.${p}`)}</option>)}
            </select>
          </Field>
          <Field label={t('builder.sourceLang')}>
            <select className="t" value={spec.sourceLang} onChange={e => setSpec(s => ({ ...s, sourceLang: e.target.value as Lang }))}>
              {LANGS.map(l => <option key={l} value={l}>{LANG_LABEL[l]}</option>)}
            </select>
          </Field>
        </div>
        <Field label={t('builder.f.title')}>{inp('title')}</Field>
        <div className="bgrid">
          <Field label={t('builder.f.shortTitle')}>{inp('shortTitle')}</Field>
          <Field label={t('builder.f.methods')}>{inp('methods')}</Field>
        </div>
      </Section>

      <Section title={t('builder.sec.situation')}>
        <Field label={t('builder.f.situation')}>{ta('situation', 7)}</Field>
        <Field label={t('builder.f.goal')}>{ta('goal', 2)}</Field>
      </Section>

      <Section title={t('builder.sec.data')}>
        <div className="bgrid">
          <Field label={t('builder.f.fileName')}><input className="t" value={spec.fileName} onChange={e => setSpec(s => ({ ...s, fileName: e.target.value.trim() }))} /></Field>
          <Field label={t('builder.f.upload')}><input type="file" accept=".csv,text/csv" onChange={e => upload(e.target.files?.[0])} /></Field>
        </div>
        {rows.length > 0 && (
          <>
            <p className="small muted">{t('builder.f.csvInfo', { cols: columns.length, rows: rows.length })}</p>
            <div className="tbl" style={{ maxHeight: 260, overflow: 'auto' }}><table>
              <thead><tr>{columns.map(c => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>{(def?.data.preview ?? []).map((r, i) => (
                <tr key={i} className={def?.data.errors[i + 1] ? 'flag' : ''}>{columns.map(c => <td key={c}>{String(r[c] ?? '')}</td>)}</tr>
              ))}</tbody>
            </table></div>
          </>
        )}
        <p style={{ marginTop: 12 }}><b>{t('builder.f.errors')}</b></p>
        {spec.errors.map((e, i) => (
          <div key={i} className="berr">
            <Field label={t('builder.f.errRow')}>
              <select className="t" value={e.row} onChange={ev => setErr(i, { row: Number(ev.target.value) })}>
                {Array.from({ length: PREVIEW_ROWS }, (_, k) => <option key={k} value={k + 1}>{k + 1}</option>)}
              </select>
            </Field>
            <Field label={t('builder.f.errCol')}>
              <select className="t" value={e.column} onChange={ev => setErr(i, { column: ev.target.value })}>
                <option value="">—</option>{columns.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label={t('builder.f.errValue')}><input className="t" value={e.value} onChange={ev => setErr(i, { value: ev.target.value })} /></Field>
            <Field label={t('builder.f.errText')}><input className="t" value={T.dataErrors[i] ?? ''} placeholder={base.dataErrors[i] && lang !== spec.sourceLang ? base.dataErrors[i] : ''} onChange={ev => setArr('dataErrors', i, ev.target.value)} /></Field>
            <button className="btn ghost small" onClick={() => {
              setSpec(s => ({ ...s, errors: s.errors.filter((_, j) => j !== i), text: Object.fromEntries(Object.entries(s.text).map(([l, x]) => [l, { ...x!, dataErrors: (x!.dataErrors ?? []).filter((_, j) => j !== i) }])) }))
            }}>✕</button>
          </div>
        ))}
        <button className="btn small" disabled={spec.errors.length >= 6} onClick={() => setSpec(s => ({ ...s, errors: [...s.errors, { row: 1, column: '', value: '' }] }))}>{t('builder.f.addError')}</button>
        <div className="bgrid" style={{ marginTop: 12 }}>
          <Field label={t('builder.f.retryHint')}>{inp('retryHint')}</Field>
          <Field label={t('builder.f.allFoundNote')}>{inp('allFoundNote')}</Field>
        </div>
      </Section>

      <Section title={t('builder.sec.vars')}>
        {columns.length === 0 ? <p className="muted small">{t('builder.problems.csv')}</p> : (
          <div className="tbl"><table>
            <thead><tr><th /><th>{t('builder.f.varLabel')}</th><th>{t('builder.f.varType')}</th><th>{t('builder.f.varAccepted')}</th><th>{t('builder.f.varOutcome')}</th></tr></thead>
            <tbody>{columns.map(c => (
              <tr key={c}>
                <td><code>{c}</code></td>
                <td><input className="t" value={T.variables[c] ?? ''} placeholder={lang !== spec.sourceLang ? base.variables[c] ?? '' : ''}
                  onChange={e => setT('variables', { ...T.variables, [c]: e.target.value })} /></td>
                <td><select className="t" value={spec.types[c] ?? ''} onChange={e => setSpec(s => ({ ...s, types: { ...s.types, [c]: e.target.value as VarType } }))}>
                  <option value="">—</option>{TYPES.map(k => <option key={k} value={k}>{t(`step3.types.${k}`)}</option>)}
                </select></td>
                <td className="small">{TYPES.filter(k => k !== spec.types[c] && k !== 'id').map(k => (
                  <label key={k} className="row" style={{ gap: 4 }}><input type="checkbox" checked={!!spec.accepted[c]?.includes(k)}
                    onChange={e => setSpec(s => ({ ...s, accepted: { ...s.accepted, [c]: e.target.checked ? [...(s.accepted[c] ?? []), k] : (s.accepted[c] ?? []).filter(x => x !== k) } }))} />{t(`step3.types.${k}`)}</label>
                ))}</td>
                <td><input type="radio" name="b-outcome" checked={spec.outcome === c} onChange={() => setSpec(s => ({ ...s, outcome: c }))} /></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Section>

      <Section title={t('builder.sec.method')}>
        <Field label={t('builder.f.methodQuestion')}>{ta('methodQuestion', 2)}</Field>
        {[0, 1, 2, 3, 4].map(i => (
          <div key={i} className="row bopt">
            <input type="radio" name="b-correct" checked={spec.methodCorrect === i} onChange={() => setSpec(s => ({ ...s, methodCorrect: i }))} title={t('builder.f.correct')} />
            <input className="t" value={T.methodOptions[i] ?? ''} placeholder={lang !== spec.sourceLang ? base.methodOptions[i] ?? '' : t('builder.f.option', { n: i + 1 })} onChange={e => setArr('methodOptions', i, e.target.value)} />
            {spec.methodCorrect === i && <span className="tag">{t('builder.f.correct')}</span>}
          </div>
        ))}
        <div className="bgrid">
          <Field label={t('builder.f.methodRetryHint')}>{ta('methodRetryHint', 2)}</Field>
          <Field label={t('builder.f.methodFailNote')}>{ta('methodFailNote', 2)}</Field>
        </div>
      </Section>

      <Section title={t('builder.sec.code')}>
        <p className="small muted">{t('builder.f.codeHelp')}</p>
        {(['R', 'Python'] as const).map(L => (
          <div key={L} style={{ marginBottom: 14 }}>
            <Field label={L}><textarea className="t code-area" rows={8} spellCheck={false} value={spec.code[L]} onChange={e => setSpec(s => ({ ...s, code: { ...s.code, [L]: e.target.value } }))} /></Field>
            <p className="small muted">{t('builder.f.blanks', { list: blanksOf(spec.code[L]).answers.join(', ') || '—' })}</p>
            <button className="btn small" disabled={!!busy || !rows.length || !blanksOf(spec.code[L]).answers.length} onClick={() => run(L)}>{t('builder.f.run')}</button>
            {runMsg[L] && <p className="small" style={{ color: 'var(--warn)' }}>{runMsg[L]}</p>}
            <Field label={`${t('builder.f.output')} (${L})`}><textarea className="t code-area" rows={5} value={spec.outputs[L]} onChange={e => setSpec(s => ({ ...s, outputs: { ...s.outputs, [L]: e.target.value } }))} /></Field>
          </div>
        ))}
        <Field label={t('builder.f.chartTitle')}>{inp('chartTitle')}</Field>
        {[0, 1, 2, 3].map(i => (
          <div key={i} className="row bopt">
            <input className="t" value={T.chartLabels[i] ?? ''} placeholder={t('builder.f.chartLabel')} onChange={e => setArr('chartLabels', i, e.target.value)} />
            <input className="t" type="number" min={0} max={100} style={{ width: 110 }} value={spec.chartValues[i] ?? ''} placeholder={t('builder.f.chartValue')}
              onChange={e => setSpec(s => { const v = [...s.chartValues]; v[i] = Number(e.target.value); return { ...s, chartValues: v } })} />
          </div>
        ))}
      </Section>

      <Section title={t('builder.sec.interp')}>
        {[0, 1, 2, 3].map(i => (
          <div key={i} className="bgrid">
            <Field label={t('builder.f.checkItem', { n: i + 1 })}><input className="t" value={T.checklist[i] ?? ''} placeholder={lang !== spec.sourceLang ? base.checklist[i] ?? '' : ''} onChange={e => setArr('checklist', i, e.target.value)} /></Field>
            <Field label={t('builder.f.keywords')}><input className="t" value={T.checklistKeywords[i] ?? ''} onChange={e => setArr('checklistKeywords', i, e.target.value)} /></Field>
          </div>
        ))}
        <Field label={t('builder.f.reference')}>{ta('referenceConclusion', 5)}</Field>
        <p className="small"><b>{t('builder.f.check')}</b></p>
        <ul className="bchecks">{(def?.interpretation.checklist ?? []).map((c, i) =>
          check(new RegExp(c.pattern.source, c.pattern.flags).test(textFor(spec, lang).referenceConclusion), `${i + 1}. ${c.label}`))}</ul>
      </Section>

      <Section title={t('builder.sec.ai')}>
        {[0, 1, 2, 3].map(i => (
          <div key={i} className="row bopt">
            <input type="radio" name="b-wrong" checked={spec.aiWrongIndex === i} onChange={() => setSpec(s => ({ ...s, aiWrongIndex: i }))} title={t('builder.f.wrong')} />
            <textarea className="t" rows={2} value={T.fragments[i] ?? ''} placeholder={lang !== spec.sourceLang ? base.fragments[i] ?? '' : t('builder.f.fragment', { n: i + 1 })} onChange={e => setArr('fragments', i, e.target.value)} />
            {spec.aiWrongIndex === i && <span className="tag" style={{ color: 'var(--bad)' }}>{t('builder.f.wrong')}</span>}
          </div>
        ))}
        <Field label={t('builder.f.aiKeywords')}>{inp('aiKeywords')}</Field>
        <div className="bgrid">
          <Field label={t('builder.f.aiFound')}>{ta('aiFound', 2)}</Field>
          <Field label={t('builder.f.aiMissed')}>{ta('aiMissed', 2)}</Field>
        </div>
        {(() => {
          const re = new RegExp(keywordsPattern(LANGS.map(l => textFor(spec, l).aiKeywords)).source, 'i')
          return <ul className="bchecks">{check(re.test(textFor(spec, lang).aiMissed) && !LAZY.some(x => re.test(x)), t('builder.f.aiCheck'))}</ul>
        })()}
      </Section>

      <Section title={t('builder.sec.debrief')}>
        <div className="bgrid">
          <Field label={t('builder.f.typesRepeat')}>{inp('typesRepeat')}</Field>
          <Field label={t('builder.f.methodSecondTryRepeat')}>{inp('methodSecondTryRepeat')}</Field>
          <Field label={t('builder.f.methodFailedRepeat')}>{inp('methodFailedRepeat')}</Field>
          <Field label={t('builder.f.aiRepeat')}>{inp('aiRepeat')}</Field>
        </div>
        <Field label={t('builder.f.tutorQuestions')}>{ta('tutorQuestions', 4)}</Field>
      </Section>

      <div className="panel builder-foot">
        {problems.length
          ? <Note kind="warn"><b>{t('builder.problemsTitle')}</b><ul>{problems.map((p, i) => <li key={i}>{t(`builder.problems.${p.key}`, p.params)}</li>)}</ul></Note>
          : <Note kind="ok">{t('builder.ready')}</Note>}
        {msg && <Note kind={msg.kind}>{msg.text}</Note>}
        <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
          <button className="btn" disabled={!!busy} onClick={() => save()}>{busy === 'save' ? t('common.saving') : t('builder.save')}</button>
          <button className="btn" disabled={!!busy || !rows.length} onClick={preview}>{t('builder.preview')}</button>
          {spec.status === 'published'
            ? <button className="btn" disabled={!!busy} onClick={() => save('draft')}>{t('builder.unpublish')}</button>
            : <button className="btn primary" disabled={!!busy || problems.length > 0} onClick={() => save('published')}>{t('builder.publish')}</button>}
        </div>
      </div>
    </>
  )
}

/** Вкладка «Конструктор кейсов» (только главный преподаватель): список своих кейсов и форма. */
export function CaseBuilderTab() {
  const { t } = useTranslation()
  const { customCases, caseEdits, app } = useServices()
  const [list, setList] = useState<CustomCaseSpec[] | null>(null)
  const [open, setOpen] = useState<CustomCaseSpec | null>(null)
  const [error, setError] = useState('')
  const [program, setProgram] = useState<CustomProgram>('med')
  const [source, setSource] = useState<Lang>('ru')

  const load = useCallback(() => {
    customCases.list().then(l => {
      setList(l)
      const id = remembered()
      if (id) setOpen(o => o ?? l.find(x => x.id === id) ?? null)
    }).catch(e => setError((e as Error).message))
  }, [customCases])
  useEffect(load, [load])

  if (open) return <Builder key={open.id ?? 'new'} initial={open} onClose={() => { setOpen(null); load(); void caseEdits.load() }} />

  const title = (s: CustomCaseSpec) => textFor(s, s.sourceLang).title || t('builder.untitled')
  return (
    <>
      <PageHead eyebrow={t('teacher.tabs.builder')} title={t('builder.title')} lead={t('builder.lead')} />
      {error && <Note kind="bad">{error}</Note>}
      <div className="panel row" style={{ flexWrap: 'wrap', gap: 12, alignItems: 'end' }}>
        <Field label={t('builder.program')}>
          <select className="t" value={program} onChange={e => setProgram(e.target.value as CustomProgram)}>
            {PROGRAMS.map(p => <option key={p} value={p}>{t(`teacher.allCases.folder.${p}`)}</option>)}
          </select>
        </Field>
        <Field label={t('builder.sourceLang')}>
          <select className="t" value={source} onChange={e => setSource(e.target.value as Lang)}>
            {LANGS.map(l => <option key={l} value={l}>{LANG_LABEL[l]}</option>)}
          </select>
        </Field>
        <button className="btn primary" onClick={() => setOpen(emptySpec(program, source))}>{t('builder.new')}</button>
      </div>
      {!list ? <p className="muted">{t('common.loading')}</p> : list.length === 0 ? <p className="muted">{t('builder.empty')}</p> : (
        <div className="tbl"><table>
          <thead><tr>{(t('builder.headers', { returnObjects: true }) as string[]).map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
          <tbody>{list.map(s => (
            <tr key={s.id}>
              <td>#{s.id}</td><td style={{ whiteSpace: 'normal' }}>{title(s)}</td>
              <td>{t(`teacher.allCases.folder.${s.program}`)}</td>
              <td><span className="tag">{t(`builder.status.${s.status}`)}</span></td>
              <td className="row" style={{ gap: 6 }}>
                <button className="btn small" onClick={() => { remember(s.id!); setOpen(s) }}>{t('builder.edit')}</button>
                <button className="btn small" onClick={() => app.previewCase(s.id!)}>{t('builder.preview')}</button>
                {s.status === 'draft' && <button className="btn ghost small" onClick={() => {
                  if (!window.confirm(t('builder.confirmDelete', { title: title(s) }))) return
                  customCases.remove(s.id!).then(() => { load(); void caseEdits.load() }).catch(e => setError((e as Error).message))
                }}>{t('builder.delete')}</button>}
              </td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </>
  )
}
