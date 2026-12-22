import type { TourStep } from './tourLogic'

// 온보딩(첫 둘러보기) 안내 단계. 홈에서만, 처음 온 회원에게만 보여 준다(12/21).
// 상단 대메뉴 5개를 하나씩 짚어 그 메뉴에서 할 수 있는 일을 소개한다(12/22 피드백). 세부 메뉴는 돌지 않는다.
// 선택자는 메뉴에 단 data-tour="menu-<경로>" 이고 순서·제목은 navMenus.ts 의 MENUS 와 같다(테스트가 맞춰 본다).
// 넓은 화면은 상단바(AppNav), 좁은 화면은 둘러보기가 펼쳐 둔 전체 메뉴(AppMobileMenu)의 같은 이름을 짚는다.
// 다시 보기는 설정 "계정 관리"에서 연다(TOUR_REPLAY_ROUTE). 목록에 없는 화면은 안내도 도움말 버튼도 없다.
export const PAGE_TOURS: Record<string, TourStep[]> = {
  Home: [
    {
      selector: '[data-tour="menu-experiences"]',
      title: '경험 기록',
      body: '해 본 일을 날짜·역량 태그와 함께 남기고, 1분 체크아웃으로 어땠는지도 같이 적어요. 쌓인 기록은 진행 기록에서 그래프로 봐요.',
    },
    {
      selector: '[data-tour="menu-analysis"]',
      title: '직무 분석',
      body: '내 기록으로 나와 가까운 직무와 그 근거를 봐요. 직무 목록·직무 비교·직무 희망 카드도 여기에 있어요.',
    },
    {
      selector: '[data-tour="menu-experiments"]',
      title: '실험실',
      body: '직무의 일을 짧게 해 보는 실험을 제안받아 해 보고 회고해요. 챌린지에도 참여할 수 있어요.',
    },
    {
      selector: '[data-tour="menu-postings"]',
      title: '채용 공고',
      body: '등록 공고와 공공기관 공고를 검색해요. 관심 공고의 지원 상태와 마감·면접 일정도 여기서 관리해요.',
    },
    {
      selector: '[data-tour="menu-community"]',
      title: '커뮤니티',
      body: '실험 후기·멘토 Q&A·자유 게시판·팀 모집에서 글을 읽고 써요.',
    },
  ],
}

export function stepsForPage(pageKey: string | null | undefined): TourStep[] {
  return (pageKey && PAGE_TOURS[pageKey]) || []
}
