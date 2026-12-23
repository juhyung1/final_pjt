// JL16a 경험 기록의 GitHub 근거 링크 API (S-08 "GitHub 근거" 카드). OAuth 연결은 없고 사용자가 주소를 붙여 넣는다.
// 경로·응답은 API 명세 v1.3 2.16절과 백엔드 GithubLinkController 를 따른다. 규칙(주소 검사·문구·한도)은 githubLinkRules.ts 에 있다.
import http from './http'
import { groupGithubLinks, normalizeGithubLink } from './githubLinkRules'
import type {
  GithubLink,
  GithubLinkGroup,
  RawGithubLink,
  RawGithubLinkList,
  RawMyGithubLink,
} from '@/types/github'

export * from './githubLinkRules'
export * from './githubLinkFlows'

/** GET /experiences/{id}/github-links — 붙인 순서. 남의 기록·없는 기록은 404 EXPERIENCE_NOT_FOUND. */
export async function listGithubLinks(experienceId: number | string): Promise<GithubLink[]> {
  const { data } = await http.get<RawGithubLinkList>(`/experiences/${experienceId}/github-links`)
  return (data.items ?? []).map(normalizeGithubLink)
}

/** GET /github-links — 내 모든 경험의 링크를 최근 순으로. 같은 주소는 한 줄로 묶는다. */
export async function listMyGithubLinks(): Promise<GithubLinkGroup[]> {
  const { data } = await http.get<{ items?: RawMyGithubLink[] | null }>('/github-links')
  return groupGithubLinks(data.items ?? [])
}

/** POST /experiences/{id}/github-links — 규칙 밖 400 INVALID_GITHUB_URL, 중복 409 ALREADY_LINKED, 10개 409 LINK_LIMIT. */
export async function addGithubLink(
  experienceId: number | string,
  url: string,
): Promise<GithubLink> {
  const { data } = await http.post<RawGithubLink>(`/experiences/${experienceId}/github-links`, {
    url,
  })
  return normalizeGithubLink(data)
}

/** DELETE /github-links/{id} — 204. 남의 것·없는 것은 404 GITHUB_LINK_NOT_FOUND. */
export async function removeGithubLink(id: number): Promise<void> {
  await http.delete(`/github-links/${id}`)
}
