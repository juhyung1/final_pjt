import type { TourStep } from './tourLogic'

// 온보딩(첫 둘러보기) 안내 단계. 홈에서만, 처음 온 회원에게만 보여 준다(12/21).
// 큰 메뉴 영역(직무 분석, 기록·체크인, 실험실, 일정, 채용 공고)만 한 줄씩 소개하고 세부 메뉴는 다루지 않는다.
// 선택자는 홈 카드에 단 data-tour 속성이고, 카드가 화면에 보이는 순서(왼쪽 → 오른쪽, 위 → 아래)를 따른다.
// 다른 화면의 안내(경험·분석·실험·공고 등)는 12/21에 없앴다(홈에서만 안내한다).
// 다시 보기는 마이페이지 "계정" 카드에서 연다(TOUR_REPLAY_ROUTE). 목록에 없는 화면은 안내도 도움말 버튼도 없다.
export const PAGE_TOURS: Record<string, TourStep[]> = {
  Home: [
    {
      selector: '[data-tour="home-checkin"]',
      title: '기록·체크인',
      body: '한 일을 기록하고 1분 체크인으로 느낀 점을 남겨요. 일주일 흐름이 여기에 쌓이고, 꾸준히 남길수록 분석이 정확해져요.',
    },
    {
      selector: '[data-tour="home-analysis"]',
      title: '직무 분석',
      body: '쌓인 기록으로 나와 가까운 직무를 그래프로 보여 줘요. 자세히 보기에서 근거와 직무 비교로 이어져요.',
    },
    {
      selector: '[data-tour="home-progress"]',
      title: '실험실',
      body: '궁금한 직무의 일을 짧게 해 보는 실험이에요. 진행 중인 실험이 여기에 보여요.',
    },
    {
      selector: '[data-tour="home-schedule"]',
      title: '내 일정',
      body: '지원 마감과 면접 같은 일정을 모아 봐요. 관심 공고를 저장하면 마감일이 일정에 들어와요.',
    },
    {
      selector: '[data-tour="home-postings"]',
      title: '채용 공고',
      body: '저장한 관심 공고를 모아 봐요. 공고 둘러보기에서 직무에 맞는 공고를 찾고, 자기소개서 쓰기로 이어져요.',
    },
  ],
}

export function stepsForPage(pageKey: string | null | undefined): TourStep[] {
  return (pageKey && PAGE_TOURS[pageKey]) || []
}
