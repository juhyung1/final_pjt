// JL16b GitHub 계정 연결 API (S-33 `/github`). 모두 회원 전용이다.
// 경로·응답은 API 명세 v1.3 2.17절과 백엔드 GithubConnectionController 를 따른다. 규칙(문구·쿼리 읽기·이동 판단)은 githubConnectionRules.ts,
// 겹친 요청 규칙은 githubConnectionFlows.ts 에 있다. 토큰은 서버에도 저장하지 않으므로 이 화면이 다루는 것은 로그인 이름뿐이다.
// 승인 뒤 GitHub 가 부르는 GET /github/callback 은 브라우저 이동이라 이 파일에 호출이 없다(서버가 /github?result=… 로 보낸다).
import http from './http'
import { normalizeConnection } from './githubConnectionRules'
import type { GithubConnection, GithubStartResponse, RawGithubConnection } from '@/types/github'

export * from './githubConnectionRules'
export * from './githubConnectionFlows'

/** GET /github/connection — { configured, connected, login?, connectedAt? }. 키가 없어도 오류가 아니라 configured=false 다. */
export async function getGithubConnection(): Promise<GithubConnection> {
  const { data } = await http.get<RawGithubConnection>('/github/connection')
  return normalizeConnection(data)
}

/** POST /github/connection/start — 승인 화면 주소 문자열. 키 없음 503 GITHUB_NOT_CONFIGURED, 이미 연결됨 409 GITHUB_ALREADY_CONNECTED. */
export async function startGithubConnection(): Promise<string> {
  const { data } = await http.post<GithubStartResponse>('/github/connection/start')
  return data.authorizeUrl
}

/** DELETE /github/connection — 204. 연결이 없어도 204 다. 붙여 둔 GitHub 링크는 남는다. */
export async function disconnectGithub(): Promise<void> {
  await http.delete('/github/connection')
}
