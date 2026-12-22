// 실시간 공공기관 공고 mock 이 함께 쓰는 값: 지금 목록, 상세에만 있는 가짜 값, 저장한 관심 공고.
// liveScraps.js(상세·관심 저장), applications.js(지원 상태), schedules.js(면접 일정)가 읽는다. 서로를 불러오지 않게 따로 뒀다.
import { livePostings } from './postings'

/** 관심 저장 행. 저장·삭제는 liveScraps.js 가 한다. */
export const liveScraps = []

export const findLive = (id) => livePostings('').find((p) => p.id === id)

/** 상세에만 있는 값(가짜). */
export function detailOf(posting) {
  return {
    ...posting,
    qualification: `□ 학력·전공 제한 없음 (예시)
□ 정보처리 관련 자격 또는 같은 수준의 경험
  - 마감일 기준으로 판단해요
□ 임용 결격 사유가 없는 사람`,
    preference: `○ 정보처리기사 보유자 (예시)
○ 공공 정보시스템 운영 경험`,
    preferenceCondition: '장애인,취업지원대상자',
    process: `① 서류 전형
② 필기 전형
③ 면접 전형
④ 최종 합격`,
    disqualification: `○ 국가공무원법 제33조의 결격 사유에 해당하는 사람 (예시)
○ 채용 비위로 합격이 취소된 지 5년이 지나지 않은 사람`,
    education: '학력무관',
    headcount: (posting.id % 4) + 1,
    fields: ['정보통신'],
    substitute: false,
  }
}

/** 내 관심 공고 저장 행. 없으면 undefined. */
export const findLiveScrap = (owner, livePostingId) =>
  liveScraps.find((s) => s.owner === owner && s.livePostingId === livePostingId)
