// 홈 API (JL12): GET /home. 경로는 API 명세 초안 v1.3 2.9절을 따른다. 응답 모양과 필드 이름 규칙은 homeRules.ts 에 있다.
import http from './http'
import { normalizeHome } from './homeRules'
import type { Home, RawHome } from '@/types/home'

export * from './homeRules'

/** JL12 GET /home — 홈 화면에 필요한 값을 한 번에 받는다. 회원 전용. */
export async function getHome(): Promise<Home> {
  const { data } = await http.get<RawHome>('/home')
  return normalizeHome(data)
}
