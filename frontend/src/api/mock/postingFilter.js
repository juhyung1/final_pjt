// 공고 목록 mock 의 기술·필수/우대 조건. 서버 PostingService 와 같은 규칙이다(node 테스트로 확인한다).

/** 서버 PostingService.MAX_SKILLS 와 같다. */
export const MAX_SKILLS = 10
const REQUIREMENT_TYPES = ['REQUIRED', 'PREFERRED', 'ANY']

/**
 * skillId(반복 키·쉼표·한 개)와 requirementType 을 읽는다. 값이 틀리면 { error: { code, message } }.
 * 같은 id 는 하나로 세고 최대 10개다. 필수/우대(typeOnly)는 REQUIRED·PREFERRED 일 때만 있고 ANY·생략은 ''.
 */
export function parseSkillFilter(params = {}) {
  const skillIds = [
    ...new Set(
      [params.skillId ?? []]
        .flat()
        .flatMap((value) => String(value).split(','))
        .filter((value) => value.trim() !== '')
        .map(Number),
    ),
  ]
  if (skillIds.length > MAX_SKILLS) {
    return {
      error: {
        code: 'TOO_MANY_SKILLS',
        message: `skillId 는 최대 ${MAX_SKILLS}개까지 보낼 수 있어요.`,
      },
    }
  }
  const type = params.requirementType
  if (type && !REQUIREMENT_TYPES.includes(type)) {
    return {
      error: {
        code: 'INVALID_REQUIREMENT_TYPE',
        message: 'requirementType 은 REQUIRED·PREFERRED·ANY 중 하나로 주세요.',
      },
    }
  }
  // 필수/우대는 기술을 보냈을 때만 적용하고, 기술이 여러 개면 기술마다 그 기술의 요구 종류에 적용한다.
  return { skillIds, typeOnly: type === 'REQUIRED' || type === 'PREFERRED' ? type : '' }
}

/** 고른 기술을 모두 요구하는 공고인가(AND). 기술을 안 골랐으면 항상 참. */
export function hasAllSkills(requirements, skillIds, typeOnly) {
  return skillIds.every((skillId) =>
    requirements.some(
      (r) => r.skillId === skillId && (!typeOnly || r.requirementType === typeOnly),
    ),
  )
}
