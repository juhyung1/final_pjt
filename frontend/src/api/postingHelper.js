// S-20 공고 상세의 순수 규칙(요구 역량 묶기, AI 공고 도우미 결과 정리). http 를 불러오지 않아 노드 테스트로 확인한다.

/**
 * 요구 역량을 필수·우대·구분 없음 세 묶음으로 나눈다 (S-20 본문 2열 배치). 묶음 안 순서는 받은 순서를 지킨다.
 * 알 수 없는 type 은 구분 없음으로 본다.
 */
export function splitRequirements(requirements = []) {
  const groups = { required: [], preferred: [], unspecified: [] }
  for (const req of requirements) {
    if (req.requirementType === 'REQUIRED') groups.required.push(req)
    else if (req.requirementType === 'PREFERRED') groups.preferred.push(req)
    else groups.unspecified.push(req)
  }
  return groups
}

/**
 * AI 공고 도우미(POSTING_HELPER, posting-helper-v1) 결과를 화면 모양으로 바꾼다. 모양 가정은 여기에 모은다.
 * 근거(요구·경험)는 { id, name } 이다. 이름은 서버가 입력에서 채운 값이다.
 */
export function normalizePostingHelper(result) {
  const refs = (list) =>
    (Array.isArray(list) ? list : [])
      .filter((r) => r && r.id != null)
      .map((r) => ({ id: r.id, name: String(r.name ?? '') }))
  return {
    summary: typeof result?.summary === 'string' ? result.summary : '',
    hasExperience: result?.hasExperience !== false,
    gaps: (Array.isArray(result?.gaps) ? result.gaps : []).map((g) => ({
      competencyId: g.competencyId,
      competencyName: g.competencyName ?? '',
      requirementType: g.requirementType ?? 'UNSPECIFIED',
      sentence: typeof g.sentence === 'string' && g.sentence ? g.sentence : '',
    })),
    questions: (Array.isArray(result?.questions) ? result.questions : [])
      .filter((q) => typeof q?.question === 'string' && q.question)
      .map((q) => {
        const experiences = refs(q.experiences)
        return {
          question: q.question,
          requirements: refs(q.requirements),
          experiences,
          // 연결된 경험이 없으면 힌트도 보이지 않는다 (서버도 뺀다)
          answerHint: experiences.length && typeof q.answerHint === 'string' ? q.answerHint : '',
        }
      }),
  }
}
