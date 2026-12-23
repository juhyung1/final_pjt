// 경험 기록의 GitHub 근거 링크(JL16a)의 mock 응답. adapter.js 가 불러 쓴다. 모두 가짜 값이다.
// 규칙(404·409·400 과 응답 모양)은 순수 모듈 githubLinkStore.js 에 있고, 여기서는 경험 mock 의 기록과 이어 준다.
//
// 처음 상태: 링크가 없다. S-08 경험 상세의 "GitHub 근거" 카드에서 https://github.com/owner/repo 나 .../pull/12 를 붙여 볼 수 있다.
// 경험 mock 의 기록은 로그인한 사람의 것이라 모두 내 경험이고, 없는 번호(경험 mock 에 없는 id)는 404 다. 새로고침하면 사라진다.
import { peekExperienceData } from './experiences'
import { experienceTitle } from '@/utils/experienceTitle'
import { createGithubLinkStore } from './githubLinkStore'

const store = createGithubLinkStore({
  ownsExperience: (experienceId) =>
    peekExperienceData().experiences.some((experience) => experience.id === experienceId),
  titleOf: (experienceId) => {
    const found = peekExperienceData().experiences.find((item) => item.id === experienceId)
    return found ? experienceTitle(found) : ''
  },
})

/**
 * 맞는 요청이 없으면 null. 맞으면 { status, data }.
 * @param {{ method: string, url: string, body: object, user: {id: number}|null }} req
 */
export function handleGithubLinkRequest({ method, url, body, user }) {
  return store.handle({ method, url, body, userId: user?.id ?? null })
}
