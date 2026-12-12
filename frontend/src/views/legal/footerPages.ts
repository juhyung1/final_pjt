// 하단 링크로 가는 정적 안내 3쪽(공개, 로그인 없이 열린다). 본문은 팀원(유예린)이 따로 써서 채운다.
// 확인 필요: 아래 sections 의 본문은 자리표시자다. 법적 문구·연락처를 지어 넣지 않았다.
export interface FooterPageSection {
  heading: string
  body: string
}

export interface FooterPage {
  key: 'about' | 'terms' | 'privacy'
  path: string
  routeName: string
  label: string
  sections: FooterPageSection[]
}

const PLACEHOLDER = '[본문 작성 예정] 이 항목의 내용은 담당 팀원이 작성해 채웁니다.'

export const FOOTER_PAGES: FooterPage[] = [
  {
    key: 'about',
    path: '/about',
    routeName: 'About',
    label: '서비스 소개',
    sections: [
      { heading: '서비스 소개', body: PLACEHOLDER },
      { heading: '이런 분께 도움이 돼요', body: PLACEHOLDER },
    ],
  },
  {
    key: 'terms',
    path: '/terms',
    routeName: 'Terms',
    label: '이용약관',
    sections: [
      { heading: '목적과 적용 범위', body: PLACEHOLDER },
      { heading: '회원의 권리와 의무', body: PLACEHOLDER },
      { heading: '서비스 변경과 중단', body: PLACEHOLDER },
    ],
  },
  {
    key: 'privacy',
    path: '/privacy',
    routeName: 'Privacy',
    label: '개인정보처리방침',
    sections: [
      { heading: '수집하는 개인정보 항목', body: PLACEHOLDER },
      { heading: '이용 목적', body: PLACEHOLDER },
      { heading: '보관 기간과 삭제', body: PLACEHOLDER },
      { heading: '문의처', body: PLACEHOLDER },
    ],
  },
]
