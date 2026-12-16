import type { Localized } from '@/core/localized'

/**
 * Компетенции. Ключи в pct — русские названия: так они уже сохранены у студентов и в выгрузке,
 * поэтому для показа на другом языке используется BLOCK_KEY → blocks.<key>.
 */
export type Block = 'Биостатистика' | 'Работа с данными' | 'Интерпретация' | 'Работа с ИИ'
export const BLOCK_KEY: Record<string, string> = {
  'Биостатистика': 'biostat', 'Работа с данными': 'data', 'Интерпретация': 'interp', 'Работа с ИИ': 'ai',
}
const BLOCK_ORDER: Block[] = ['Биостатистика', 'Работа с данными', 'Интерпретация', 'Работа с ИИ']

export interface DiagnosticQuestion {
  block: Block
  question: Localized
  options: Localized[]
  answer: number
}

/** Показывается на главной, пока диагностика не пройдена. */
export const DEFAULT_PCT: Record<string, number> = { 'Биостатистика': 0, 'Работа с данными': 0, 'Интерпретация': 0, 'Работа с ИИ': 0 }

/**
 * Подсчёт диагностики: % верных ответов в каждой компетенции. Вопросы — domain/diagnostic/questions.ts
 * (вариант А — входная, Б — итоговая; 10 вопросов по четырём компетенциям).
 */
export class DiagnosticEvaluator {
  /** legacy — полный набор из 20 вопросов: по нему считаются ответы тех, кто прошёл диагностику до сокращения. */
  constructor(private questions: DiagnosticQuestion[], readonly variant: 'A' | 'B' = 'A',
              private legacy: DiagnosticQuestion[] = []) {}

  get count() { return this.questions.length }
  question(i: number) { return this.questions[i] }

  /** Набор вопросов, на который даны эти ответы (текущий или старый полный). */
  private setFor(answers: unknown[] | undefined): DiagnosticQuestion[] {
    return this.legacy.length && answers?.length === this.legacy.length ? this.legacy : this.questions
  }

  /** Сколько вопросов было в пройденной диагностике (10 — сейчас, 20 — у прошедших раньше). */
  total(answers: unknown[] | undefined): number { return this.setFor(answers).length }

  /** Ответы сохранены для этого набора вопросов? (иначе — старое демо из 4 вопросов, проходить заново) */
  matches(answers: unknown[] | undefined): boolean {
    return Array.isArray(answers) && (answers.length === this.count || (this.legacy.length > 0 && answers.length === this.legacy.length))
  }

  percentages(answers: (number | null)[]): Record<string, number> {
    const questions = this.setFor(answers)
    return Object.fromEntries(BLOCK_ORDER.map(block => {
      const items = questions.map((q, i) => ({ q, i })).filter(x => x.q.block === block)
      const right = items.filter(({ q, i }) => answers[i] === q.answer).length
      return [block, items.length ? Math.round(right / items.length * 100) : 0]
    }))
  }

  /** Всего верных ответов (для выгрузки и сравнения «до/после»). */
  score(answers: (number | null)[]): number {
    return this.setFor(answers).filter((q, i) => answers[i] === q.answer).length
  }

  /** темы с самым низким результатом (их может быть несколько); пусто — всё верно */
  weakest(pct: Record<string, number>): string[] {
    const min = Math.min(...Object.values(pct))
    return min >= 100 ? [] : Object.keys(pct).filter(k => pct[k] === min)
  }
}
