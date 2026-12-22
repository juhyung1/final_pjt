// 멘토 공유(JL15)의 mock 응답. adapter.js 가 불러 쓴다. 모두 가짜 값이다.
// 규칙(404·409·410, 응답 모양)은 순수 모듈 shareStore.js 가 서버처럼 돌려주고, 여기서는 분석 mock·경험 mock 과 가짜 사용자를 이어 준다.
//
// 처음 상태: 공유가 없다. 직무 분석(S-10)에서 분석을 만든 뒤 "멘토에게 공유"로 링크를 만들고, 복사한 링크(/shared/토큰)를 열어 볼 수 있다.
// 멘토 화면의 오류 상태는 가짜 링크로 바로 볼 수 있다: /shared/ + 'expired' 뒤를 x 로 43자까지 채운 값(만료 410),
// 'revoked' 로 시작하는 값(회수 404), 'unavailable' 로 시작하는 값(근거 삭제 410). shareStore.js 의 DEMO_TOKENS 를 본다.
// 공개 조회(GET /shared/{token})는 로그인 없이도 응답한다.
import { handleAnalysisRequest } from './analyses'
import { peekExperienceData } from './experiences'
import { createShareStore } from './shareStore'

const users = {
  1: { nickname: '테스트운영자' },
  2: { nickname: '테스트사용자' },
}

function askAnalysis(url) {
  const result = handleAnalysisRequest({ method: 'get', url, params: {}, body: {}, loggedIn: true })
  return result && result.status === 200 ? result.data : null
}

// 분석 mock 은 사용자를 가르지 않는다(로그인한 사람의 분석 하나뿐이다).
const lookupAnalysis = (analysisId) => (analysisId ? askAnalysis(`/analyses/${analysisId}`) : null)

// 근거 경험: 그 직무 근거 가운데 경험만, 경험별로 한 번씩. 체크아웃·결과물 링크는 가져오지 않는다.
function lookupExperiences(analysis, jobRoleId) {
  const evidence = askAnalysis(`/analyses/${analysis.id}/roles/${jobRoleId}/evidence`)
  const { experiences } = peekExperienceData()
  const seen = new Set()
  const result = []
  for (const item of evidence?.evidences ?? []) {
    if (item.sourceType !== 'EXPERIENCE' || seen.has(item.experienceId)) continue
    seen.add(item.experienceId)
    const experience = experiences.find((e) => e.id === item.experienceId)
    if (!experience) continue
    result.push({
      doneDate: experience.doneDate,
      type: experience.type,
      task: experience.task,
      competencies: item.competencies.map((t) => ({ name: t.displayName, level: t.level })),
    })
  }
  return result
}

const store = createShareStore({ lookupAnalysis, lookupExperiences, users })

/**
 * 맞는 요청이 없으면 null. 맞으면 { status, data }.
 * @param {{ method: string, url: string, params?: object, body: object, user: {id: number}|null }} req
 */
export function handleShareRequest({ method, url, params, body, user }) {
  return store.handle({ method, url, params, body, userId: user?.id ?? null })
}
