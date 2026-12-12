import type { TourStep } from './tourLogic'

// 화면(라우트 이름)별 안내 단계. 선택자는 화면 요소에 단 data-tour 속성이다.
// 커뮤니티 화면은 일부러 넣지 않았다(목록에 없는 화면은 안내도 도움말 버튼도 없다).
export const PAGE_TOURS: Record<string, TourStep[]> = {
  Home: [
    {
      selector: '[data-tour="home-actions"]',
      title: '오늘 할 일은 여기서 시작해요',
      body: '경험 기록하기로 한 일을 남기고, 체크인 시작으로 지금 마음을 짧게 남겨요.',
    },
    {
      selector: '[data-tour="home-analysis"]',
      title: '내 직무 분석',
      body: '쌓인 기록으로 나와 가까운 직무를 보여 줘요. 자세히 보기에서 근거와 직무 비교로 이어져요.',
    },
    {
      selector: '[data-tour="home-checkin"]',
      title: '1분 체크인',
      body: '일주일 동안의 체크인 흐름을 볼 수 있어요. 꾸준히 남기면 분석에 몰입도가 반영돼요.',
    },
    {
      selector: '[data-tour="home-progress"]',
      title: '진행 중인 실험',
      body: '궁금한 직무의 일을 짧게 해 보는 실험의 진행 상황이에요.',
    },
    {
      selector: '[data-tour="home-shortcuts"]',
      title: '바로가기',
      body: '경험 기록, 직무 분석, 실험실, 채용 공고, 내 일정으로 한 번에 이동해요.',
    },
  ],
  ExperienceList: [
    {
      selector: '[data-tour="page-actions"]',
      title: '기록 작성',
      body: '+ 기록 작성으로 새 경험을 남겨요.',
    },
    {
      selector: '[data-tour="experience-filter"]',
      title: '기간·종류·역량으로 찾기',
      body: '조건을 고르면 목록이 걸러져요. 선택한 조건은 아래 칩으로 보여요.',
    },
    {
      selector: '[data-tour="experience-list"]',
      title: '내 기록 목록',
      body: '최신 날짜 순이에요. 기록을 눌러 상세·체크인으로 들어가요.',
    },
  ],
  Analysis: [
    {
      selector: '[data-tour="page-header"]',
      title: '직무 분석',
      body: '직무별로 해 본 정도와 다시 하고 싶은 정도를 함께 보여 줘요.',
    },
    {
      selector: '[data-tour="analysis-period"]',
      title: '분석 기간',
      body: '기간을 고르고 분석하기를 누르면 그 기간의 기록으로 분석해요.',
    },
  ],
  ExperimentList: [
    {
      selector: '[data-tour="experiment-actions"]',
      title: '실험 만들기',
      body: '직접 작성하거나, AI가 제안한 실험을 받아 시작해요.',
    },
    {
      selector: '[data-tour="experiment-status"]',
      title: '상태별로 보기',
      body: '계획·진행·완료·중단 상태별로 내 실험을 나눠 볼 수 있어요.',
    },
  ],
  PostingList: [
    {
      selector: '[data-tour="posting-kind"]',
      title: '공고 종류',
      body: '등록 공고와 공공기관 실시간 공고 중에서 골라요.',
    },
    {
      selector: '[data-tour="posting-search"]',
      title: '검색과 필터',
      body: '검색어와 필터로 공고를 좁혀요. 마음에 드는 공고는 관심으로 저장할 수 있어요.',
    },
  ],
  ScrapList: [
    {
      selector: '[data-tour="page-header"]',
      title: '관심 공고와 지원 현황',
      body: '저장한 공고와 지원 상태를 모아 봐요.',
    },
    {
      selector: '[data-tour="scrap-tabs"]',
      title: '탭으로 전환',
      body: '관심 공고와 지원 현황을 탭으로 오가요.',
    },
  ],
  Schedules: [
    {
      selector: '[data-tour="page-actions"]',
      title: '일정 추가',
      body: '면접·마감 같은 일정을 직접 추가해요.',
    },
    {
      selector: '[data-tour="schedule-view"]',
      title: '보기 방식',
      body: '목록과 달력 중 편한 방식으로 마감과 지원 상태를 봐요.',
    },
  ],
  JobList: [
    {
      selector: '[data-tour="job-search"]',
      title: '직무 검색',
      body: '직무 이름이나 역량으로 찾아요.',
    },
    {
      selector: '[data-tour="job-compare"]',
      title: '직무 비교',
      body: '직무를 고르면 이 막대에서 나란히 비교할 수 있어요.',
    },
  ],
}

export function stepsForPage(pageKey: string | null | undefined): TourStep[] {
  return (pageKey && PAGE_TOURS[pageKey]) || []
}
