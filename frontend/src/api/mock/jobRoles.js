// 직무 4종(JL02)의 mock 응답. adapter.js 가 불러 쓴다. 모두 가짜 값이다.
// 핵심 역량 id 는 경험 mock 의 역량 사전(experiences.js)과 같다.
// 기준선의 "내 기록 있음 / 미확인"은 지금 경험 mock 에 있는 기록의 역량 태그로 계산한다.
import { recordedCompetencyIds } from './experiences'

const CAREERNET_SYNCED_AT = '2026-11-20T03:00:00'
const NCS_BASE_DATE = '2026-10-31'
const POSTING_BASE_DATE = '2026-11-15'
const CAREERNET_BASE_DATE = '2026-11-20'

const names = {
  1: 'REST API 설계',
  2: 'SQL 작성',
  3: '요구사항 분석',
  4: '화면 구현',
  5: '테스트 설계',
  6: '데이터 시각화',
  7: '버전 관리',
  8: '문서 작성',
  9: '협업·의사소통',
  10: '문제 해결',
}

const sourcesOf = (ncsSource) => [
  { name: ncsSource, baseDate: NCS_BASE_DATE },
  { name: '공공데이터 구인표준직무기술서', baseDate: POSTING_BASE_DATE },
  { name: '커리어넷 직업정보', baseDate: CAREERNET_BASE_DATE },
]

// baselineItems 의 competencyId 가 null 이면 사전에 묶인 역량이 없는 항목이라 늘 "미확인"이다.
const jobRoles = [
  {
    id: 1,
    name: '백엔드 개발자',
    summary: '서버에서 데이터를 처리하고 API를 만들어 화면과 서비스를 뒷받침해요.',
    description:
      '서비스의 서버 쪽 기능을 설계하고 구현해요.\n요청을 받아 데이터베이스에서 값을 읽고 쓰며, 화면이 가져다 쓸 API를 만들고 오류와 성능을 살펴요.',
    coreCompetencyIds: [1, 2, 7, 5, 10],
    exampleTasks: [
      '게시글 목록 조회 API 설계하고 구현하기',
      '조인이 많은 쿼리의 실행 계획을 보고 느린 이유 찾기',
      'API 입력 검증과 오류 응답 형식 정하기',
      '단위 테스트로 주문 계산 규칙 확인하기',
    ],
    careernet: {
      jobName: '서버·네트워크 개발자',
      summary:
        '서버 프로그램을 설계하고 개발해요. 데이터베이스와 네트워크를 이해하고, 서비스가 안정적으로 돌아가도록 운영과 개선을 맡아요.',
    },
    baselineType: 'POSTING',
    baselineSource: '공공데이터 구인표준직무기술서',
    baselineBaseDate: POSTING_BASE_DATE,
    baselineItems: [
      { id: 101, name: 'API 설계와 구현', competencyId: 1 },
      { id: 102, name: '관계형 데이터베이스 질의 작성', competencyId: 2 },
      { id: 103, name: '소스 코드 버전 관리', competencyId: 7 },
      { id: 104, name: '테스트 코드 작성', competencyId: 5 },
      { id: 105, name: '오류 원인 분석과 해결', competencyId: 10 },
      { id: 106, name: '서버 배포와 운영 환경 구성', competencyId: null },
    ],
    ncsSource: 'NCS 응용 SW 엔지니어링 (서버 프로그램 구현)',
  },
  {
    id: 2,
    name: '프론트엔드 개발자',
    summary: '사용자가 보는 화면을 만들고 서버와 연결해 서비스를 쓰기 쉽게 해요.',
    description:
      '웹 화면을 구현하고 서버 API와 연결해요.\n디자인을 화면으로 옮기고, 입력·오류·로딩 상태와 모바일 화면까지 챙겨서 사용자가 막히지 않게 해요.',
    coreCompetencyIds: [4, 1, 7, 9, 10],
    exampleTasks: [
      '와이어프레임을 보고 로그인·회원가입 화면 구현하기',
      '목록 화면에 검색과 페이지 이동 붙이기',
      '서버 오류 응답을 화면 문구로 보여 주기',
      '모바일 화면에서 깨지는 배치 고치기',
    ],
    careernet: {
      jobName: '웹 개발자',
      summary:
        '웹사이트와 웹 서비스를 개발해요. 화면 구성과 동작을 구현하고, 다양한 기기와 브라우저에서 잘 보이도록 다듬어요.',
    },
    baselineType: 'POSTING',
    baselineSource: '공공데이터 구인표준직무기술서',
    baselineBaseDate: POSTING_BASE_DATE,
    baselineItems: [
      { id: 201, name: '화면 구현', competencyId: 4 },
      { id: 202, name: 'API 연동', competencyId: 1 },
      { id: 203, name: '소스 코드 버전 관리', competencyId: 7 },
      { id: 204, name: '팀원·디자이너와 협업', competencyId: 9 },
      { id: 205, name: '화면 오류 원인 분석과 해결', competencyId: 10 },
      { id: 206, name: '웹 접근성 점검', competencyId: null },
    ],
    ncsSource: 'NCS 응용 SW 엔지니어링 (UI 구현)',
  },
  {
    id: 3,
    name: '데이터 분석가',
    summary: '데이터를 모아 살펴보고 차트와 결과로 풀어서 판단을 도와요.',
    description:
      '데이터를 모으고 정리해 의미 있는 패턴을 찾아요.\n질문을 정하고, 쿼리로 데이터를 뽑아 차트와 보고서로 전달해요.',
    coreCompetencyIds: [2, 6, 3, 8, 10],
    exampleTasks: [
      '공개 데이터를 내려받아 월별 추이 차트 만들기',
      'SQL로 사용자 가입 경로별 인원 집계하기',
      '분석 결과를 한 장짜리 보고서로 정리하기',
      '이상한 값을 찾아 원인 확인하기',
    ],
    careernet: {
      jobName: '데이터 분석가',
      summary:
        '다양한 데이터를 수집하고 분석해 조직의 의사결정에 필요한 정보를 만들어요. 통계와 시각화 도구를 폭넓게 써요.',
    },
    baselineType: 'NCS',
    baselineSource: 'NCS 빅데이터 분석',
    baselineBaseDate: NCS_BASE_DATE,
    baselineItems: [
      { id: 301, name: '분석 요구사항 정의', competencyId: 3 },
      { id: 302, name: '데이터 질의와 추출', competencyId: 2 },
      { id: 303, name: '데이터 시각화', competencyId: 6 },
      { id: 304, name: '분석 결과 문서화', competencyId: 8 },
      { id: 305, name: '통계 모델 적용', competencyId: null },
    ],
    ncsSource: 'NCS 빅데이터 분석',
  },
  {
    id: 4,
    name: 'QA 엔지니어',
    summary: '서비스가 의도대로 동작하는지 확인하고 문제를 미리 찾아내요.',
    description:
      '서비스가 요구사항대로 동작하는지 확인해요.\n테스트 케이스를 설계해 실행하고, 발견한 문제를 재현 방법과 함께 정리해 개발자와 함께 고쳐 가요.',
    coreCompetencyIds: [5, 3, 8, 9, 7],
    exampleTasks: [
      '요구사항 문서를 보고 테스트 케이스 표 만들기',
      '로그인 화면의 경계값 입력 점검하기',
      '발견한 오류를 재현 순서와 함께 이슈로 정리하기',
      '수정된 기능이 다른 기능을 깨뜨리지 않는지 다시 확인하기',
    ],
    careernet: {
      jobName: '소프트웨어 품질관리자',
      summary:
        '소프트웨어가 품질 기준을 만족하는지 시험하고 평가해요. 결함을 찾아 보고하고 개선이 이뤄졌는지 확인해요.',
    },
    baselineType: 'NCS',
    baselineSource: 'NCS 응용 SW 엔지니어링 (테스트 수행)',
    baselineBaseDate: NCS_BASE_DATE,
    baselineItems: [
      { id: 401, name: '요구사항 이해', competencyId: 3 },
      { id: 402, name: '테스트 케이스 설계', competencyId: 5 },
      { id: 403, name: '결함 보고서 작성', competencyId: 8 },
      { id: 404, name: '개발팀과 결함 협의', competencyId: 9 },
      { id: 405, name: '테스트 자동화 도구 사용', competencyId: null },
    ],
    ncsSource: 'NCS 응용 SW 엔지니어링 (테스트 수행)',
  },
]

function error(status, code, message) {
  return { status, data: { code, message, fieldErrors: [], requestId: 'mock' } }
}

const notFound = () => error(404, 'JOB_ROLE_NOT_FOUND', '직무를 찾을 수 없어요.')

// 응답 모양은 백엔드 DTO(JobRoleSummaryResponse·JobRoleDetailResponse·BaselineResponse)와 같다.
function competencies(role) {
  return role.coreCompetencyIds.map((id) => ({
    id,
    displayName: names[id],
    ncsCode: null,
    ncsUnitName: null,
    dictionaryVersion: 'v1',
  }))
}

// 목록 카드는 짧은 요약을 description 으로 준다. 핵심 역량은 이름만 준다.
function listItem(role) {
  return {
    id: role.id,
    name: role.name,
    baselineType: role.baselineType,
    description: role.summary,
    coreCompetencies: role.coreCompetencyIds.map((id) => names[id]),
  }
}

function detail(role) {
  return {
    id: role.id,
    name: role.name,
    baselineType: role.baselineType,
    description: role.description,
    competencies: competencies(role),
    exampleTasks: role.exampleTasks,
    careerNet: { ...role.careernet, syncedAt: CAREERNET_SYNCED_AT },
    sources: sourcesOf(role.ncsSource),
  }
}

function baseline(role) {
  const recorded = recordedCompetencyIds()
  return {
    jobRoleId: role.id,
    baselineType: role.baselineType,
    items: role.baselineItems.map((item) => ({
      id: item.id,
      occupationName: role.name,
      unitName: null,
      elementName: item.name,
      baselineType: role.baselineType,
      source: role.baselineSource,
      baseDate: role.baselineBaseDate,
      status:
        item.competencyId !== null && recorded.has(item.competencyId) ? 'MY_RECORD' : 'UNCONFIRMED',
    })),
  }
}

function page(content) {
  return { content, page: 0, size: content.length, totalElements: content.length }
}

/**
 * 맞는 요청이 없으면 null. 맞으면 { status, data }.
 * 목록·상세는 공개, 기준선만 회원 전용이다.
 * @param {{ method: string, url: string, params?: object, loggedIn: boolean }} req
 */
export function handleJobRoleRequest({ method, url, params = {}, loggedIn }) {
  const match = url.match(/^\/job-roles(?:\/(\d+)(\/baseline)?)?$/)
  if (!match || method !== 'get') return null
  const [, idText, isBaseline] = match

  if (idText === undefined) {
    const keyword = String(params.keyword ?? '')
      .trim()
      .toLowerCase()
    const rows = jobRoles.filter(
      (r) =>
        !keyword ||
        [r.name, r.summary, ...r.coreCompetencyIds.map((id) => names[id])].some((text) =>
          text.toLowerCase().includes(keyword),
        ),
    )
    return { status: 200, data: page(rows.map(listItem)) }
  }

  if (isBaseline && !loggedIn) return error(401, 'UNAUTHORIZED', '로그인이 필요해요.')
  const role = jobRoles.find((r) => r.id === Number(idText))
  if (!role) return notFound()
  return { status: 200, data: isBaseline ? baseline(role) : detail(role) }
}
