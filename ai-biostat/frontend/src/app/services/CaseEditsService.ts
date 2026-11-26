import type { HttpClient } from '@/core/http/HttpClient'
import type { CaseRegistry } from '@/cases/CaseRegistry'
import type { AllCaseEdits } from '@/domain/cases/CaseEdits'
import type { CustomCaseSpec } from '@/domain/cases/CustomCase'

/** Правки текстов кейсов и кейсы из конструктора загружаются при входе и попадают в реестр. */
export class CaseEditsService {
  constructor(private http: HttpClient, private registry: CaseRegistry) {}

  async load(): Promise<void> {
    try { this.registry.setEdits(await this.http.get<AllCaseEdits>('/api/cases/edits')) }
    catch { /* без правок — исходные тексты кейсов */ }
    // кейсы из конструктора (студентам сервер отдаёт только опубликованные)
    try { this.registry.setCustom(await this.http.get<CustomCaseSpec[]>('/api/cases/custom')) }
    catch { /* без новых кейсов */ }
  }
}
