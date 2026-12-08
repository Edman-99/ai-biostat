import type { HttpClient } from '@/core/http/HttpClient'
import type { User } from './types'

export class AuthApi {
  constructor(private http: HttpClient) {}

  login(code: string, password: string) { return this.http.post<User>('/api/login', { code, password }) }
  logout() { return this.http.post<{ ok: boolean }>('/api/logout') }
  consent(agree: boolean, version: string) { return this.http.post<{ ok: boolean }>('/api/consent', { agree, version }) }
  me() { return this.http.get<User>('/api/me') }
  changePassword(old_password: string, new_password: string) {
    return this.http.put<{ ok: boolean }>('/api/password', { old_password, new_password })
  }
}
