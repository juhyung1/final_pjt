// 공고(JL03·JL04)의 mock 응답: 등록 공고 검색·상세, 실시간 공공기관 공고, 기술 검색, 스크랩 저장.
// adapter.js 가 불러 쓴다. 등록 공고 40건의 회사·제목·직무·경력·원문 주소는 시드(data/seed/postings_v1/postings_meta.csv)와 같다.
// 요구 역량·인용 문장·일부 마감일·실시간 공고는 화면 확인용 가짜 값이다(요구 역량은 시드에 없다).
// 데이터는 메모리에만 있어서 새로고침하면 처음 상태로 돌아간다.
import { daysLeft, todayText, validateScrap } from '../postings'
import { hasAllSkills, parseSkillFilter } from './postingFilter'

const ROLE_NAMES = {
  1: '백엔드 개발자',
  2: '프론트엔드 개발자',
  3: '데이터 분석가',
  4: 'QA 엔지니어',
}

// [id, 회사, 제목, 직무 id, 경력, 원문 주소, 마감일]
// 마감일은 시드 값이다. 시드에 없는 공고(null) 중 일부는 목록 확인용으로 아래 EXPIRES_OVERRIDE 에서 바꾼다.
const SEED = [
  [
    1,
    '토스',
    'Server Developer (Product)',
    1,
    'EXPERIENCED',
    'https://toss.im/career/job-detail?job_id=4071141003',
    null,
  ],
  [
    2,
    '토스',
    'Node.js Developer',
    1,
    'ANY',
    'https://toss.im/career/job-detail?job_id=7734083003',
    null,
  ],
  [
    3,
    '당근',
    'Software Engineer, Backend (채용전환형 인턴) - 나의당근',
    1,
    'NEWCOMER',
    'https://careers.daangn.com/jobs/role/8201152003/',
    '2026-12-06',
  ],
  [
    4,
    '당근',
    'Software Engineer, Backend - 서비스 코어 (Identity Service)',
    1,
    'EXPERIENCED',
    'https://careers.daangn.com/jobs/role/5046759003/',
    null,
  ],
  [
    5,
    '당근',
    'Software Engineer, Backend - 광고',
    1,
    'EXPERIENCED',
    'https://careers.daangn.com/jobs/role/6640363003/',
    null,
  ],
  [
    6,
    '네이버웹툰',
    '[2027 상반기 채용연계형 인턴십] 네이버웹툰 백엔드 서버 개발',
    1,
    'NEWCOMER',
    'https://recruit.navercorp.com/rcrt/view.do?annoId=30005648',
    '2026-12-06',
  ],
  [
    7,
    'LINE Pay Plus',
    'LINE Pay Server Engineer',
    1,
    'EXPERIENCED',
    'https://careers.linecorp.com/ko/jobs/3099',
    null,
  ],
  [
    8,
    'LINE Pay (Thailand) Korea Office',
    'Backend Software Engineer',
    1,
    'EXPERIENCED',
    'https://careers.linecorp.com/ko/jobs/2430',
    null,
  ],
  [
    9,
    '컬리',
    '커머스 백엔드 개발자 (상품/주문/회원/파트너)',
    1,
    'EXPERIENCED',
    'https://kurly.career.greetinghr.com/ko/o/170984',
    null,
  ],
  [
    10,
    '컬리',
    '풀필먼트 백엔드 개발자',
    1,
    'EXPERIENCED',
    'https://kurly.career.greetinghr.com/ko/o/168026',
    null,
  ],
  [
    11,
    '토스',
    'Frontend Developer',
    2,
    'ANY',
    'https://toss.im/career/job-detail?job_id=4071101003',
    null,
  ],
  [
    12,
    '토스',
    'Frontend Platform Engineer',
    2,
    'ANY',
    'https://toss.im/career/job-detail?job_id=7545902003',
    null,
  ],
  [
    13,
    '당근페이',
    'Software Engineer, Frontend - 당근페이',
    2,
    'EXPERIENCED',
    'https://careers.daangn.com/jobs/role/5919465003/',
    null,
  ],
  [
    14,
    '당근',
    'Software Engineer, Frontend - 로컬 잡스',
    2,
    'EXPERIENCED',
    'https://careers.daangn.com/jobs/role/6081125003/',
    null,
  ],
  [
    15,
    '당근',
    'Software Engineer, Frontend - Cross Product Growth (Engagement Part)',
    2,
    'EXPERIENCED',
    'https://careers.daangn.com/jobs/role/7668837003/',
    null,
  ],
  [
    16,
    '당근',
    'Software Engineer, Frontend - 로컬 잡스 (레슨/과외 팀)',
    2,
    'EXPERIENCED',
    'https://careers.daangn.com/jobs/role/7774455003/',
    null,
  ],
  [
    17,
    '컬리',
    '커머스 주니어 프론트엔드 개발자',
    2,
    'EXPERIENCED',
    'https://kurly.career.greetinghr.com/ko/o/216526',
    null,
  ],
  [
    18,
    '컬리',
    '풀필먼트 주니어 프론트엔드 개발자',
    2,
    'EXPERIENCED',
    'https://kurly.career.greetinghr.com/ko/o/215234',
    null,
  ],
  [
    19,
    '컬리',
    '핀테크 프론트엔드 개발자 (결제)',
    2,
    'EXPERIENCED',
    'https://kurly.career.greetinghr.com/ko/o/213543',
    null,
  ],
  [
    20,
    '컬리',
    '커머스 시니어 프론트엔드 개발자',
    2,
    'EXPERIENCED',
    'https://kurly.career.greetinghr.com/ko/o/216524',
    null,
  ],
  [
    21,
    '토스',
    'Data Engineer (Platform)',
    3,
    'EXPERIENCED',
    'https://toss.im/career/job-detail?job_id=4695176003',
    null,
  ],
  [
    22,
    '토스',
    'Data Analytics Engineer (Product)',
    3,
    'ANY',
    'https://toss.im/career/job-detail?job_id=5960616003',
    null,
  ],
  [
    23,
    '토스뱅크',
    'Kafka Engineer',
    3,
    'ANY',
    'https://toss.im/career/job-detail?job_id=8210340003',
    null,
  ],
  [
    24,
    '토스',
    'DBA',
    3,
    'EXPERIENCED',
    'https://toss.im/career/job-detail?job_id=4071131003',
    null,
  ],
  [
    25,
    '당근',
    'Data Analytics Engineer - 데이터 가치화',
    3,
    'ANY',
    'https://careers.daangn.com/jobs/role/7507320003/',
    null,
  ],
  [
    26,
    '당근',
    'Software Engineer, Data - 데이터 가치화',
    3,
    'ANY',
    'https://careers.daangn.com/jobs/role/4300801003/',
    null,
  ],
  [
    27,
    '우아한형제들',
    '데이터엔지니어링(데이터서비스 AI)',
    3,
    'EXPERIENCED',
    'https://career.woowahan.com/recruitment/R2609008/detail',
    null,
  ],
  [
    28,
    '우아한형제들',
    '데이터베이스엔지니어링',
    3,
    'EXPERIENCED',
    'https://career.woowahan.com/recruitment/R2611010/detail',
    null,
  ],
  [
    29,
    'LINE Plus',
    'LINE Messaging Anti-Abuse Data Engineer',
    3,
    'EXPERIENCED',
    'https://careers.linecorp.com/ko/jobs/3121',
    null,
  ],
  [
    30,
    '카카오',
    'Data Analytics Engineer (경력)',
    3,
    'EXPERIENCED',
    'https://careers.kakao.com/jobs/P-14276',
    null,
  ],
  [
    31,
    '토스',
    'QA Manager (Product)',
    4,
    'EXPERIENCED',
    'https://toss.im/career/job-detail?job_id=6303138003',
    null,
  ],
  [
    32,
    '토스',
    'QA Specialist',
    4,
    'ANY',
    'https://toss.im/career/job-detail?job_id=4083694003',
    null,
  ],
  [
    33,
    '토스증권',
    'QA Tester',
    4,
    'ANY',
    'https://toss.im/career/job-detail?job_id=8200161003',
    null,
  ],
  [
    34,
    '토스뱅크',
    'QA 어시스턴트',
    4,
    'ANY',
    'https://toss.im/career/job-detail?job_id=8216892003',
    null,
  ],
  [
    35,
    '토스플레이스',
    'Device Software Quality Engineer (Android)',
    4,
    'EXPERIENCED',
    'https://toss.im/career/job-detail?job_id=6544397003',
    null,
  ],
  [
    36,
    '당근',
    'Test Automation Engineer',
    4,
    'ANY',
    'https://careers.daangn.com/jobs/role/6285317003/',
    null,
  ],
  [
    37,
    '우아한형제들',
    'QA Engineer(Test)',
    4,
    'EXPERIENCED',
    'https://career.woowahan.com/recruitment/R2605009/detail',
    null,
  ],
  [
    38,
    '우아한형제들',
    'QA Engineer(자동화 및 품질 전략)',
    4,
    'EXPERIENCED',
    'https://career.woowahan.com/recruitment/R2603042/detail',
    null,
  ],
  [
    39,
    'LINE Plus',
    'Senior Platform Server QA Engineer',
    4,
    'EXPERIENCED',
    'https://careers.linecorp.com/ko/jobs/3165',
    null,
  ],
  [
    40,
    '컬리',
    'QA 엔지니어 (커머스/물류)',
    4,
    'EXPERIENCED',
    'https://kurly.career.greetinghr.com/ko/o/245870',
    null,
  ],
]

// 마감 표시·"마감 공고 포함" 필터를 확인하려고 시드에 없는 마감일을 몇 건 채웠다(가짜 값).
const EXPIRES_OVERRIDE = {
  8: '2026-12-20',
  10: '2026-11-28',
  12: '2026-12-09',
  17: '2026-11-20',
  24: '2026-12-02',
}

// 기술 사전(가짜). 직무마다 쓰는 기술 묶음을 따로 둔다.
const SKILLS = [
  { id: 1, name: 'Java', aliases: ['자바'] },
  { id: 2, name: 'Spring Boot', aliases: ['스프링', 'spring'] },
  { id: 3, name: 'SQL', aliases: ['에스큐엘'] },
  { id: 4, name: 'REST API', aliases: ['rest', 'api'] },
  { id: 5, name: 'Docker', aliases: ['도커'] },
  { id: 6, name: 'Git', aliases: ['깃'] },
  { id: 7, name: 'Kafka', aliases: ['카프카'] },
  { id: 8, name: 'React', aliases: ['리액트'] },
  { id: 9, name: 'TypeScript', aliases: ['ts', '타입스크립트'] },
  { id: 10, name: 'JavaScript', aliases: ['js', '자바스크립트'] },
  { id: 11, name: 'HTML/CSS', aliases: ['html', 'css'] },
  { id: 12, name: 'Vue.js', aliases: ['vue', '뷰'] },
  { id: 13, name: '웹 접근성', aliases: ['a11y'] },
  { id: 14, name: 'Python', aliases: ['파이썬'] },
  { id: 15, name: 'Spark', aliases: ['스파크'] },
  { id: 16, name: '데이터 시각화', aliases: ['시각화', 'chart'] },
  { id: 17, name: 'Airflow', aliases: ['에어플로'] },
  { id: 18, name: '통계', aliases: ['stat'] },
  { id: 19, name: '테스트 케이스 설계', aliases: ['테스트 설계'] },
  { id: 20, name: '자동화 테스트', aliases: ['automation'] },
  { id: 21, name: 'Selenium', aliases: ['셀레니움'] },
  { id: 22, name: 'Jira', aliases: ['지라'] },
  { id: 23, name: 'API 테스트', aliases: ['postman'] },
]
const SKILL_NAME = Object.fromEntries(SKILLS.map((s) => [s.id, s.name]))

const ROLE_SKILLS = {
  1: [1, 2, 3, 4, 5, 6, 7],
  2: [8, 9, 10, 11, 12, 13, 6],
  3: [3, 14, 15, 16, 17, 18, 7],
  4: [19, 20, 21, 3, 22, 23, 4],
}

// 내 기록에 근거가 있다고 치는 기술(가짜). 추천순 일치율과 "내 공백 역량" 필터에 쓴다.
const MY_SKILL_IDS = new Set([1, 3, 4, 6, 10, 11])
// 추천순에서 먼저 보여 줄 "관심 직무"(4분면 점수가 높다고 치는 직무, 가짜)
const INTEREST_ROLE_IDS = new Set([1, 2])

// 요구 역량(가짜): 공고 id 로 정해지는 기술 4개. 7의 배수 공고는 아직 검수 중이라 승인된 요구 역량이 없다.
function requirementsOf(row) {
  const [id, , , roleId] = row
  if (id % 7 === 0) return []
  const pool = ROLE_SKILLS[roleId]
  const types = ['REQUIRED', 'REQUIRED', 'PREFERRED', id % 5 === 0 ? 'UNSPECIFIED' : 'PREFERRED']
  return types.map((requirementType, i) => {
    const skillId = pool[(id + i) % pool.length]
    const name = SKILL_NAME[skillId]
    const quote =
      requirementType === 'PREFERRED'
        ? `(가짜 예시 문장) ${name} 사용 경험이 있으면 우대합니다.`
        : `(가짜 예시 문장) ${name}을(를) 다룰 수 있는 분을 찾습니다.`
    // 백엔드는 역량(competencyId·competencyName)도 준다. mock 은 역량 사전이 따로 없어 기술 id·이름을 그대로 쓴다.
    return {
      id: id * 10 + i,
      skillId,
      skillName: name,
      competencyId: skillId,
      competencyName: name,
      requirementType,
      quote,
    }
  })
}

const postings = SEED.map((row) => {
  const [id, company, title, jobRoleId, careerCondition, sourceUrl, expires] = row
  return {
    id,
    company,
    title,
    jobRoleId,
    careerCondition,
    sourceUrl,
    publishedAt: null,
    expiresAt: EXPIRES_OVERRIDE[id] ?? expires,
    requirements: requirementsOf(row),
  }
})

function matchRateOf(posting) {
  // 백엔드처럼 요구 역량이 없는 공고는 null 이다.
  if (posting.requirements.length === 0) return null
  const hit = posting.requirements.filter((r) => MY_SKILL_IDS.has(r.skillId)).length
  return Math.round((hit / posting.requirements.length) * 100) / 100
}

const hasGap = (posting) => posting.requirements.some((r) => !MY_SKILL_IDS.has(r.skillId))
const isExpired = (posting, today) => {
  const left = daysLeft(posting.expiresAt, today)
  return left !== null && left < 0
}
// 스크랩 응답: 백엔드처럼 서버(여기서는 mock) 날짜로 계산한 expired 를 붙인다. owner 는 mock 내부 값이라 뺀다.
const scrapView = ({ owner: _owner, ...scrap }) => ({
  ...scrap,
  expired: isExpired(scrap, todayText()),
})

function view(posting, { withBody = false, withMatch = false, today, scrappedIds } = {}) {
  return {
    id: posting.id,
    title: posting.title,
    company: posting.company,
    jobRoleId: posting.jobRoleId,
    jobRoleName: ROLE_NAMES[posting.jobRoleId],
    careerCondition: posting.careerCondition,
    sourceUrl: posting.sourceUrl,
    publishedAt: posting.publishedAt,
    expiresAt: posting.expiresAt,
    expired: isExpired(posting, today),
    // 공고 본문은 상세에만 온다(백엔드 PR #33). 가짜 문장이다.
    ...(withBody
      ? {
          body: `(가짜 공고 본문) ${posting.company}에서 ${posting.title} 포지션을 모집합니다.
주요 업무와 자격 요건은 원문을 확인해 주세요.`,
        }
      : {}),
    // 인용 문장(quote)은 목록·상세 모두 온다(백엔드 RequirementItem).
    requirements: posting.requirements,
    ...(withMatch ? { matchRate: matchRateOf(posting) } : {}),
    // 백엔드처럼 지금 보는 회원이 관심 공고로 저장했는지. 비회원은 늘 false.
    scrapped: scrappedIds ? scrappedIds.has(posting.id) : false,
    // 상세만: 저장한 관심 공고의 id(DELETE /scraps/{id} 로 취소). scrappedIds 는 공고 id → 관심 공고 id 맵이다.
    ...(withBody ? { scrapId: scrappedIds?.get(posting.id) ?? null } : {}),
  }
}

function error(status, code, message, fieldErrors = []) {
  return { status, data: { code, message, fieldErrors, requestId: 'mock' } }
}

// --- 실시간 공공기관 공고(가짜). 마감일은 오늘 기준으로 만든다. ---
function addDays(base, days) {
  const [y, m, d] = base.split('-').map(Number)
  const date = new Date(y, m - 1, d + days)
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

// [제목, 기관, 신입·경력, 고용형태, 지역, 마감까지 남은 날(null 이면 상시)]
const LIVE_SEED = [
  ['정보시스템 개발 담당자 채용 (예시)', '예시공공기관 A', '신입', ['정규직'], ['서울'], 3],
  ['데이터 분석 담당 체험형 인턴 (예시)', '예시공공기관 B', '신입', ['체험형 인턴'], ['대전'], 5],
  [
    '클라우드 운영 담당 (예시)',
    '예시공공기관 C',
    '신입+경력',
    ['정규직', '무기계약직'],
    ['세종', '서울'],
    7,
  ],
  ['정보보안 전문 인력 (예시)', '예시공공기관 D', '경력', ['정규직'], ['서울'], 9],
  ['웹 서비스 개발 및 유지보수 (예시)', '예시공공기관 E', '신입', ['정규직'], ['부산'], 10],
  ['개발자 공개 채용 (예시)', '예시공공기관 A', '신입+경력', ['정규직'], ['서울', '충남'], 12],
  ['시스템 운영 담당 (예시)', '예시공공기관 F', '경력', ['무기계약직'], ['광주'], 14],
  ['데이터 거버넌스 담당 (예시)', '예시공공기관 G', '신입', ['정규직'], ['대구'], 15],
  ['정보화 사업 관리 (예시)', '예시공공기관 H', '신입+경력', ['정규직'], ['서울'], 18],
  ['보안 관제 요원 (예시)', '예시공공기관 D', '경력', ['정규직'], ['서울'], 21],
  ['개발 직군 청년인턴 (예시)', '예시공공기관 I', '신입', ['청년인턴'], ['울산'], 25],
  ['클라우드 전환 사업 개발자 (예시)', '예시공공기관 C', '경력', ['정규직'], ['세종'], 28],
  ['상시 인재풀 등록: 개발 (예시)', '예시공공기관 J', '신입+경력', ['정규직'], ['서울'], null],
]

function livePostings(keyword) {
  const today = todayText()
  const text = String(keyword ?? '')
    .trim()
    .toLowerCase()
  const rows = LIVE_SEED.map(([title, institution, recruitType, hireTypes, regions, left], i) => ({
    id: 900001 + i,
    title,
    institution,
    hireTypes,
    recruitType,
    regions,
    startDate: addDays(today, -7),
    endDate: left === null ? null : addDays(today, left),
    sourceUrl: `https://example.com/mock-public-posting/${900001 + i}`,
  }))
  return rows.filter((r) => !text || `${r.title} ${r.institution}`.toLowerCase().includes(text))
}

function nowText() {
  const now = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return `${todayText(now)}T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
}

// --- 스크랩(저장한 공고). S-21 이 붙으면 목록·수정·삭제도 여기에 둔다. ---
const scraps = []
let nextScrapId = 1

// 실시간 공공기관 공고 mock(liveScraps.js)이 함께 쓴다.
export { livePostings, nowText }
/** 내 등록 공고 관심 목록, 최근 저장이 먼저(합친 관심 목록이 쓴다). */
export const savedScrapViews = (owner) =>
  scraps
    .filter((s) => s.owner === owner)
    .reverse()
    .map(scrapView)

/**
 * 맞는 요청이 없으면 null. 맞으면 { status, data }.
 * 목록·상세·실시간·기술 검색(/skills)은 공개다. 추천순(sort=recommended)·내 공백 역량(gapOnly)·스크랩은 회원 전용이다.
 * @param {{ method: string, url: string, params?: object, body: object, loggedIn: boolean }} req
 */
export function handlePostingRequest({ method, url, params = {}, body, loggedIn, userId }) {
  const postingMatch = url.match(/^\/postings(?:\/(live|\d+))?$/)
  const isSkills = url === '/skills'
  const scrapMatch = url.match(/^\/scraps(?:\/(\d+))?$/)
  const isScraps = !!scrapMatch
  if (!postingMatch && !isSkills && !isScraps) return null

  if (isScraps) {
    if (!loggedIn) return error(401, 'UNAUTHORIZED', '로그인이 필요해요.')
    const owner = userId ?? 'mock-user'
    if (method === 'get' && !scrapMatch[1]) {
      const page = Number(params.page ?? 0),
        size = Number(params.size ?? 20)
      if (!Number.isInteger(page) || page < 0 || !Number.isInteger(size) || size < 1 || size > 50)
        return error(400, 'INVALID_PAGE', '페이지를 확인해 주세요.')
      const rows = scraps.filter((s) => s.owner === owner).reverse()
      return {
        status: 200,
        data: {
          content: rows.slice(page * size, (page + 1) * size).map(scrapView),
          page,
          size,
          totalElements: rows.length,
        },
      }
    }
    if (scrapMatch[1] && ['patch', 'delete'].includes(method)) {
      const index = scraps.findIndex((s) => s.id === Number(scrapMatch[1]) && s.owner === owner)
      if (index < 0) return error(404, 'SCRAP_NOT_FOUND', '관심 공고를 찾을 수 없어요.')
      if (method === 'delete') {
        scraps.splice(index, 1)
        return { status: 204, data: null }
      }
      const errors = validateScrap(body)
      if (errors.length)
        return error(400, 'VALIDATION_ERROR', '입력한 내용을 확인해 주세요.', errors)
      scraps[index].reason = body.reason.trim()
      scraps[index].note = body.note?.trim() || null
      return { status: 200, data: scrapView(scraps[index]) }
    }
    if (method !== 'post' || scrapMatch[1]) return null
    const errors = validateScrap({ reason: body.reason, note: body.note })
    if (errors.length) {
      return error(400, 'VALIDATION_ERROR', '입력한 내용을 확인해 주세요.', errors)
    }
    const posting = postings.find((p) => p.id === Number(body.postingId))
    if (!posting) return error(404, 'POSTING_NOT_FOUND', '공고를 찾을 수 없어요.')
    if (scraps.some((s) => s.owner === owner && s.postingId === posting.id)) {
      return error(409, 'SCRAP_ALREADY_EXISTS', '이미 저장한 공고예요.')
    }
    const scrap = {
      id: nextScrapId++,
      postingId: posting.id,
      owner,
      title: posting.title,
      company: posting.company,
      expiresAt: posting.expiresAt,
      reason: body.reason.trim(),
      note: body.note?.trim() || null,
      savedAt: nowText(),
    }
    scraps.push(scrap)
    return { status: 201, data: scrapView(scrap) }
  }

  if (method !== 'get') return null

  if (isSkills) {
    const keyword = String(params.keyword ?? '')
      .trim()
      .toLowerCase()
    const rows = SKILLS.filter(
      (s) =>
        !keyword ||
        s.name.toLowerCase().includes(keyword) ||
        s.aliases.some((a) => a.toLowerCase().includes(keyword)),
    )
    // 백엔드는 이름순 최대 50개를 페이지 응답으로 준다. 비회원도 쓸 수 있다.
    const content = rows
      .map(({ id, name }) => ({ id, name, competencyId: id, competencyName: name }))
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, 50)
    return {
      status: 200,
      data: { content, page: 0, size: content.length, totalElements: content.length },
    }
  }

  const [, segment] = postingMatch
  const viewer = loggedIn ? (userId ?? 'mock-user') : null
  const scrappedIds = new Map(
    scraps.filter((s) => s.owner === viewer).map((s) => [s.postingId, s.id]),
  )

  if (segment === 'live') {
    const content = livePostings(params.keyword)
    return { status: 200, data: { content, fetchedAt: nowText(), stale: false } }
  }

  if (segment) {
    const posting = postings.find((p) => p.id === Number(segment))
    return posting
      ? { status: 200, data: view(posting, { withBody: true, scrappedIds }) }
      : error(404, 'POSTING_NOT_FOUND', '공고를 찾을 수 없어요.')
  }

  // 등록 공고 목록
  const sort = params.sort || 'deadline'
  if (!['deadline', 'latest', 'recommended'].includes(sort)) {
    return error(400, 'VALIDATION_ERROR', '정렬 값을 확인해 주세요.')
  }
  const gapOnly = params.gapOnly === true || params.gapOnly === 'true'
  if ((sort === 'recommended' || gapOnly) && !loggedIn) {
    return error(401, 'UNAUTHORIZED', '로그인이 필요해요.')
  }
  const today = todayText()
  const includeExpired = params.includeExpired === true || params.includeExpired === 'true'
  // 상시 채용 = 마감일 없음(expiresAt null). 서버와 같이 마감 제외 조건과 따로 AND 로 적용한다.
  const alwaysOpen = params.alwaysOpen === true || params.alwaysOpen === 'true'
  const keyword = String(params.keyword ?? '')
    .trim()
    .toLowerCase()
  // 기술·필수/우대 조건은 서버와 같은 규칙이다(postingFilter.js).
  const skillFilter = parseSkillFilter(params)
  if (skillFilter.error) return error(400, skillFilter.error.code, skillFilter.error.message)
  const { skillIds, typesOnly } = skillFilter
  const competencyId = params.competencyId ? Number(params.competencyId) : null

  const rows = postings
    .filter((p) => includeExpired || !isExpired(p, today))
    .filter((p) => !alwaysOpen || !p.expiresAt)
    .filter((p) => !params.jobRoleId || p.jobRoleId === Number(params.jobRoleId))
    .filter((p) => !keyword || `${p.title} ${p.company}`.toLowerCase().includes(keyword))
    // 신입을 고르면 경력 무관 공고도, 경력을 고르면 경력 무관 공고도 함께 보여 준다(확인 필요).
    .filter(
      (p) =>
        !params.career ||
        params.career === 'ANY' ||
        p.careerCondition === 'ANY' ||
        p.careerCondition === params.career,
    )
    // 고른 기술을 모두 요구하는 공고만(서버와 같은 AND).
    .filter((p) => hasAllSkills(p.requirements, skillIds, typesOnly))
    // 역량 필터: 요구 역량이 그 역량이면 통과한다. mock 은 역량 id 가 기술 id 와 같아 요구 항목의 competencyId 만 본다.
    .filter(
      (p) => competencyId === null || p.requirements.some((r) => r.competencyId === competencyId),
    )
    .filter((p) => !gapOnly || hasGap(p))

  const byDeadline = (a, b) => {
    if (a.expiresAt === b.expiresAt) return a.id - b.id
    if (a.expiresAt === null) return 1
    if (b.expiresAt === null) return -1
    return a.expiresAt.localeCompare(b.expiresAt)
  }
  if (sort === 'deadline') rows.sort(byDeadline)
  else if (sort === 'latest') rows.sort((a, b) => b.id - a.id)
  else {
    rows.sort(
      (a, b) =>
        Number(INTEREST_ROLE_IDS.has(b.jobRoleId)) - Number(INTEREST_ROLE_IDS.has(a.jobRoleId)) ||
        // 백엔드처럼 일치율이 없는(null) 공고는 0% 공고보다 뒤에 둔다.
        (matchRateOf(b) ?? -1) - (matchRateOf(a) ?? -1) ||
        byDeadline(a, b),
    )
  }

  const page = Math.max(0, Number(params.page) || 0)
  const size = Math.max(1, Number(params.size) || 10)
  return {
    status: 200,
    data: {
      content: rows
        .slice(page * size, page * size + size)
        .map((p) => view(p, { withMatch: sort === 'recommended', scrappedIds })),
      page,
      size,
      totalElements: rows.length,
    },
  }
}

// --- 경험 공백 분석(GET /postings/gap?jobRoleId=, S-22). 회원 전용 ---
// 모두 가짜 값이다. 위 가짜 공고의 요구 기술을 "역량"처럼 세어 만든다(실제 API 는 기술을 역량으로 바꿔 센다).
// 근거 판단은 MY_SKILL_IDS, 내 기록 id 는 mock/experiences.js 의 기록 1~5 중에서 기술마다 고정으로 정했다.
// 직무 4(QA)는 "확정된 요구 역량이 있는 공고가 없는" 상태(postingCount 0)를 확인하려고 일부러 비워 둔다.
const GAP_EMPTY_ROLE_ID = 4
const MOCK_EXPERIENCE_IDS = { 1: [5, 2], 3: [2], 4: [4, 1, 3], 6: [3], 10: [4], 11: [4, 5] }

const gapRatio = (count, total) => Math.round((count / total) * 1000) / 10

function buildGap(jobRoleId) {
  const rows =
    GAP_EMPTY_ROLE_ID === jobRoleId ? [] : postings.filter((p) => p.jobRoleId === jobRoleId)
  // 요구 역량이 있는 공고만 센다(마감 공고 포함). 7의 배수 공고는 요구 역량이 비어 빠진다.
  const counted = rows.filter((p) => p.requirements.length > 0)
  const bySkill = new Map()
  for (const posting of counted) {
    for (const req of posting.requirements) {
      const entry = bySkill.get(req.skillId) ?? { posting: new Set(), required: new Set() }
      entry.posting.add(posting.id)
      if (req.requirementType === 'REQUIRED') entry.required.add(posting.id)
      bySkill.set(req.skillId, entry)
    }
  }
  const items = [...bySkill].map(([skillId, entry]) => ({
    skillId,
    competencyId: skillId,
    competencyName: SKILL_NAME[skillId],
    postingCount: entry.posting.size,
    requiredPostingCount: entry.required.size,
    ratio: gapRatio(entry.posting.size, counted.length),
    experienceIds: MY_SKILL_IDS.has(skillId) ? (MOCK_EXPERIENCE_IDS[skillId] ?? []) : [],
  }))
  // 백엔드처럼 요구 공고 수 → 필수 공고 수 많은 순, 같으면 id 순
  items.sort(
    (a, b) =>
      b.postingCount - a.postingCount ||
      b.requiredPostingCount - a.requiredPostingCount ||
      a.competencyId - b.competencyId,
  )
  const strip = ({ skillId: _skillId, ...rest }) => rest
  return {
    jobRoleId,
    jobRoleName: ROLE_NAMES[jobRoleId],
    postingCount: counted.length,
    hasExperience: true,
    gaps: items.filter((i) => !MY_SKILL_IDS.has(i.skillId)).map(strip),
    evidenced: items.filter((i) => MY_SKILL_IDS.has(i.skillId)).map(strip),
  }
}

/**
 * 맞는 요청이 없으면 null. 맞으면 { status, data }.
 * 비회원 401, jobRoleId 가 없거나 숫자가 아니면 400, 직무 1~4 가 아니면 404(JOB_ROLE_NOT_FOUND).
 * @param {{ method: string, url: string, params?: object, loggedIn: boolean }} req
 */
export function handleGapRequest({ method, url, params = {}, loggedIn }) {
  if (method !== 'get' || url !== '/postings/gap') return null
  if (!loggedIn) return error(401, 'UNAUTHORIZED', '로그인이 필요해요.')
  if (!/^\d+$/.test(String(params.jobRoleId ?? ''))) {
    return error(400, 'VALIDATION_ERROR', '직무 번호를 확인해 주세요.')
  }
  const jobRoleId = Number(params.jobRoleId)
  if (!ROLE_NAMES[jobRoleId]) {
    return error(404, 'JOB_ROLE_NOT_FOUND', '직무를 찾을 수 없어요.')
  }
  return { status: 200, data: buildGap(jobRoleId) }
}

// --- AI 공고 도우미(POST /ai-jobs, feature=POSTING_HELPER, S-20) ---
// 백엔드(PostingHelperPrompt·PostingHelperValidator)와 같은 모양의 가짜 결과를 만든다.
// 공백 역량은 서버가 정한 값이다: 이 공고의 요구 역량 중 MY_SKILL_IDS 에 없는 것(필수 → 우대 순, 최대 3개).
const HELPER_EXPERIENCES = {
  1: '회원 API 만들기',
  2: '주문 조회 쿼리 튜닝',
  3: '배포 자동화 스크립트',
  4: '화면 컴포넌트 정리',
  5: '팀 프로젝트 서버 개발',
}
const TYPE_RANK = { REQUIRED: 0, PREFERRED: 1, UNSPECIFIED: 2 }

/** 요청을 받을 수 없으면 { status, data } 오류, 되면 null. 없는 공고 404, 요구 역량이 없으면 409. */
export function checkHelperPosting(postingId) {
  const posting = postings.find((p) => p.id === Number(postingId))
  if (!posting) return error(404, 'POSTING_NOT_FOUND', '공고를 찾을 수 없어요.')
  if (posting.requirements.length === 0) {
    return error(
      409,
      'POSTING_REQUIREMENTS_EMPTY',
      '요구 역량을 검수하는 중인 공고라 AI 도우미를 쓸 수 없어요.',
    )
  }
  return null
}

/** AI 공고 도우미의 가짜 결과. */
export function postingHelperResult(postingId) {
  const posting = postings.find((p) => p.id === Number(postingId))
  const reqs = posting?.requirements ?? []
  const gaps = reqs
    .filter((r) => !MY_SKILL_IDS.has(r.skillId))
    .sort(
      (a, b) =>
        TYPE_RANK[a.requirementType] - TYPE_RANK[b.requirementType] ||
        a.competencyId - b.competencyId,
    )
    .slice(0, 3)
    .map((r) => ({
      competencyId: r.competencyId,
      competencyName: r.competencyName,
      requirementType: r.requirementType,
      sentence: `(가짜 예시) ${r.competencyName}을(를) 작은 과제로 먼저 써 보면 좋아요.`,
    }))
  const questions = reqs.slice(0, 3).map((r) => {
    const experienceId = MY_SKILL_IDS.has(r.skillId)
      ? (MOCK_EXPERIENCE_IDS[r.skillId] ?? [])[0]
      : undefined
    return {
      question: `(가짜 예시) ${r.skillName}을(를) 써 본 경험을 말해 주세요.`,
      requirements: [{ id: r.id, name: r.skillName }],
      experiences: experienceId
        ? [{ id: experienceId, name: HELPER_EXPERIENCES[experienceId] }]
        : [],
      answerHint: experienceId
        ? `(가짜 예시) "${HELPER_EXPERIENCES[experienceId]}" 경험으로 답해 보세요.`
        : null,
    }
  })
  return {
    postingId: Number(postingId),
    summary: `(가짜 예시) ${posting?.company ?? ''}에서 ${posting?.title ?? ''} 일을 맡을 사람을 찾는 공고예요.`,
    questions,
    gaps,
    hasExperience: true,
    promptVersion: 'posting-helper-v1',
  }
}

/** S-35 자소서 mock(coverLetter.js)이 같은 공고·경험 가짜 데이터를 쓰도록 내보낸다. */
export function coverMockData() {
  return { postings, MY_SKILL_IDS, MOCK_EXPERIENCE_IDS, HELPER_EXPERIENCES, TYPE_RANK, error }
}
