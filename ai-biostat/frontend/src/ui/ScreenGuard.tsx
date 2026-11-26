import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * Защита от снимков экрана у студентов (решение автора 26.11.2026). Браузер НЕ может полностью запретить
 * скриншот или запись экрана (Win+Shift+S, телефон, OBS, фото камерой ему не видны), поэтому — меры сдерживания:
 * 1) водяной знак убран по решению автора 26.11.2026 (мешал читать);
 * 2) чёрный экран, когда окно теряет фокус или вкладка скрыта (так срабатывает большинство «ножниц» и записи),
 *    и после клавиши PrintScreen / сочетаний снимка на Mac — плюс попытка очистить буфер обмена;
 * 3) запрет копирования текста страницы, правой кнопки, перетаскивания и печати (кроме PDF-отчёта по кейсу).
 * В полях ввода (код, ответы) копирование и вставка работают.
 */
const isField = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.closest('input, textarea, [contenteditable="true"]') !== null)

export function ScreenGuard(_: { code: string }) {
  const { t } = useTranslation()
  const [hidden, setHidden] = useState(false)

  useEffect(() => {
    const root = document.documentElement
    root.classList.add('screen-guard')
    let timer: number | undefined

    const flash = () => {
      setHidden(true)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => { if (document.hasFocus() && !document.hidden) setHidden(false) }, 1500)
      navigator.clipboard?.writeText(t('guard.clipboard')).catch(() => { /* нет доступа — ничего */ })
    }
    const onBlur = () => setHidden(true)
    const onFocus = () => { window.clearTimeout(timer); timer = window.setTimeout(() => setHidden(false), 300) }
    const onVisibility = () => { if (document.hidden) setHidden(true) }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'PrintScreen' || e.code === 'PrintScreen') { e.preventDefault(); flash(); return }
      const k = e.key.toLowerCase()
      if (e.metaKey && e.shiftKey && ['3', '4', '5', 's'].includes(k)) { flash(); return }   // снимок экрана на Mac / Windows
      if ((e.ctrlKey || e.metaKey) && ['p', 's', 'u'].includes(k)) { e.preventDefault(); return }   // печать, сохранение, исходник
      if ((e.ctrlKey || e.metaKey) && ['c', 'x', 'a'].includes(k) && !isField(e.target)) e.preventDefault()
    }
    const block = (e: Event) => { if (!isField(e.target)) e.preventDefault() }

    window.addEventListener('blur', onBlur)
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('keyup', onKey, true)
    for (const ev of ['copy', 'cut', 'contextmenu', 'dragstart', 'selectstart']) document.addEventListener(ev, block, true)
    return () => {
      root.classList.remove('screen-guard')
      window.clearTimeout(timer)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('keyup', onKey, true)
      for (const ev of ['copy', 'cut', 'contextmenu', 'dragstart', 'selectstart']) document.removeEventListener(ev, block, true)
    }
  }, [t])

  return (
    <>
      {hidden && (
        <div className="guard-shield" role="alert">
          <p>{t('guard.title')}</p>
          <p className="small">{t('guard.back')}</p>
        </div>
      )}
    </>
  )
}
