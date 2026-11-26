import type { HttpClient } from '@/core/http/HttpClient'
import type { CustomCaseSpec, CustomText } from '@/domain/cases/CustomCase'
import type { Lang } from './types'

/** Конструктор кейсов (v0.23.0): чтение — всем вошедшим (студентам только опубликованные), запись — главному. */
export class CustomCasesApi {
  constructor(private http: HttpClient) {}

  list() { return this.http.get<CustomCaseSpec[]>('/api/cases/custom') }
  create(spec: CustomCaseSpec) { return this.http.post<{ id: string }>('/api/teacher/custom-cases', { spec }) }
  save(id: string, spec: CustomCaseSpec) { return this.http.put<{ ok: boolean }>(`/api/teacher/custom-cases/${encodeURIComponent(id)}`, { spec }) }
  remove(id: string) { return this.http.delete<{ ok: boolean }>(`/api/teacher/custom-cases/${encodeURIComponent(id)}`) }
  /** ИИ-перевод текстов кейса (черновик — потом можно поправить) */
  translate(source: Lang, target: Lang, texts: Partial<CustomText>) {
    return this.http.post<{ texts: Partial<CustomText> }>('/api/teacher/custom-cases/translate', { source, target, texts })
  }
}
