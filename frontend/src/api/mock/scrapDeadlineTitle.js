// 관심 저장이 만드는 마감 일정의 제목. 서버 ScrapDeadlineTitle 과 같은 규칙이다.
// 공고명에 회사 이름이 이미 있으면(법인 표기는 빼고 견준다) 회사를 앞에 붙이지 않는다.
const LEGAL_FORM = /\([가-힣]{1,2}\)|[㈜㈔]|주식회사|유한회사|재단법인|사단법인/g

function mentions(postingTitle, company) {
  const name = company.replace(LEGAL_FORM, ' ').trim()
  if (!name) return false
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'iu').test(postingTitle)
}

export function scrapDeadlineTitle(company, postingTitle) {
  const base = mentions(postingTitle, company) ? postingTitle.trim() : `${company} ${postingTitle}`
  return base.slice(0, 95) + ' 마감'
}
