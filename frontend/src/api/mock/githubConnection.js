// GitHub 계정 연결(JL16b)의 mock 응답. adapter.js 가 불러 쓴다. 모두 가짜 값이고 실제 GitHub 로 가지 않는다.
// 규칙은 순수 모듈 githubConnectionStore.js 에 있다. 처음 상태: 연결 안 됨. S-33 에서 "GitHub 연결"을 누르면 모의 계정(mock-user)으로 연결된다.
import { createGithubConnectionStore } from './githubConnectionStore'

const store = createGithubConnectionStore()

/**
 * 맞는 요청이 없으면 null. 맞으면 { status, data }.
 * @param {{ method: string, url: string, user: {id: number}|null }} req
 */
export function handleGithubConnectionRequest({ method, url, user }) {
  return store.handle({ method, url, userId: user?.id ?? null })
}
