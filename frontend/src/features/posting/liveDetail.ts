// 실시간 공공기관 공고 상세의 글·정보 칸 만들기. 외부에서 받은 글은 HTML 로 넣지 않고 글자로만 보여 준다(화면은 pre-wrap).
// node 테스트가 직접 읽으므로 타입 import 만 쓴다.
import type { LivePostingDetail } from '@/types/posting'

export interface LiveTextSection {
  title: string
  text: string
}

export interface LiveFact {
  label: string
  value: string
}

/** 줄바꿈은 살리고, 줄 끝 공백과 세 줄 이상 비는 곳만 줄인다. */
export function tidyText(value: string): string {
  return value
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** 내용이 있는 칸만. 우대 조건(가산점 대상 등 짧은 값)은 우대 사항 아래에 붙인다. */
export function liveTextSections(posting: LivePostingDetail): LiveTextSection[] {
  const preference = [
    tidyText(posting.preference),
    posting.preferenceCondition && `우대 조건: ${tidyText(posting.preferenceCondition)}`,
  ]
    .filter(Boolean)
    .join('\n\n')
  return [
    { title: '지원 자격', text: tidyText(posting.qualification) },
    { title: '우대 사항', text: preference },
    { title: '전형 절차', text: tidyText(posting.process) },
    { title: '결격 사유', text: tidyText(posting.disqualification) },
  ].filter((section) => section.text)
}

/** 접수 기간. 마감일이 없으면 상시 채용이다. */
export function livePeriodText(startDate: string | null, endDate: string | null): string {
  if (!endDate) return startDate ? `${startDate}부터 상시 채용` : '상시 채용'
  return startDate ? `${startDate} ~ ${endDate}` : `${endDate} 마감`
}

/** 값이 있는 정보 칸만. */
export function liveFacts(posting: LivePostingDetail): LiveFact[] {
  return [
    { label: '기관', value: posting.institution },
    { label: '접수 기간', value: livePeriodText(posting.startDate, posting.endDate) },
    { label: '고용 형태', value: posting.hireTypes.join(', ') },
    { label: '채용 구분', value: posting.recruitType },
    { label: '근무 지역', value: posting.regions.join(', ') },
    { label: '학력', value: posting.education },
    { label: '채용 인원', value: posting.headcount === null ? '' : `${posting.headcount}명` },
    { label: '분야', value: posting.fields.join(', ') },
    { label: '대체인력', value: posting.substitute ? '대체인력 채용이에요' : '' },
  ].filter((fact) => fact.value)
}
