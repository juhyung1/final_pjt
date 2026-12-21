import type { TourStep } from './tourLogic'

// 화면(라우트 이름)별 안내 단계. 선택자는 화면 요소에 단 data-tour 속성이다.
// 12/21 결정: 온보딩은 홈 화면에만 둔다. 다른 화면의 안내는 뺐고, 다시 보기는 마이페이지 "계정" 카드에서 연다(TOUR_REPLAY_ROUTE).
// 목록에 없는 화면은 안내도 도움말 버튼도 없다.
export const PAGE_TOURS: Record<string, TourStep[]> = {
  Home: [
    {
      selector: '[data-tour="home-analysis"]',
      title: '내 직무 분석',
      body: '쌓인 기록으로 나와 가까운 직무를 보여 줘요. 경험 기록하기로 한 일을 남기고, 자세히 보기에서 근거와 직무 비교로 이어져요.',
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
}

export function stepsForPage(pageKey: string | null | undefined): TourStep[] {
  return (pageKey && PAGE_TOURS[pageKey]) || []
}
