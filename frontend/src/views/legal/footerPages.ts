// 하단 링크로 가는 정적 안내 3쪽(공개, 로그인 없이 열린다). 서비스 소개·이용약관 본문은 팀원(유예린)이 따로 써서 채운다.
// 개인정보처리방침은 코드로 확인한 사실만 적었다(근거: docs/inji0212/changes/2026-12-12-푸터-정적-페이지와-수집-항목.md). 법적 문구·연락처를 지어 넣지 않았고 문의처는 자리표시자다.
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
      {
        heading: '수집하는 개인정보 항목',
        body: '가입할 때 로그인 ID, 비밀번호(암호화한 값만 저장), 이름, 닉네임을 받습니다. 서비스를 쓰면서 직접 입력한 프로필, 관심 직무, 경험 기록, 체크인, 실험·회고, 공고 스크랩·지원 상태와 메모, 일정, 커뮤니티 글·댓글, 팀 피드백, 챌린지 참여와 인증 기록을 저장합니다. GitHub 계정을 연결하면 GitHub 계정 번호와 아이디, 근거로 올린 링크를 저장하고 접근 토큰은 저장하지 않습니다. AI 기능을 쓰면 요청과 결과, 사용한 토큰 수를 저장합니다.',
      },
      {
        heading: '이용 목적',
        body: '로그인과 본인 확인, 입력한 기록으로 하는 직무 분석·추천·AI 제안, 커뮤니티·팀·공유 링크·챌린지·알림 기능을 제공하는 데 씁니다.',
      },
      {
        heading: '외부 AI에 전달되는 정보',
        body: 'AI 기능을 쓰면 SSAFY GMS를 거쳐 생성형 AI에 필요한 글만 보냅니다. 이름, 닉네임, 로그인 ID, 비밀번호는 보내지 않습니다. 직무 분석에는 경험·체크인의 제목과 이유, 실험 제안에는 프로필의 학습 단계·프로젝트 이름, 자소서와 공고 도우미에는 입력한 문항·붙여넣은 글과 내 경험 내용이 포함됩니다. 직접 쓴 글은 걸러 내지 않고 그대로 전달되므로, 이름이나 연락처 같은 개인 정보는 쓰지 않는 것이 좋습니다.',
      },
      {
        heading: '쿠키와 접속 기록',
        body: '로그인을 유지하려고 세션 쿠키(JSESSIONID)를, 요청 위조를 막으려고 XSRF-TOKEN 쿠키를 씁니다. 광고나 추적용 쿠키는 쓰지 않습니다. 작성 중인 글 초안과 최근 검색어는 내 브라우저에만 저장되고 서버로 보내지 않습니다. 서비스는 접속 IP 주소를 따로 저장하지 않습니다.',
      },
      {
        heading: '보관 기간과 삭제',
        body: '회원 탈퇴를 하면 프로필, 관심 직무, 경험·체크인, 분석·AI 결과, 실험·회고, 스크랩·지원·일정, 공유 링크, GitHub 연결, 받은 알림, 챌린지 참여 기록을 삭제하고, 비밀번호와 이름은 비우고 닉네임은 "탈퇴한 사용자"로 바꿉니다. 로그인 ID는 탈퇴 후에도 남아 같은 아이디로 다시 가입할 수 없습니다. 쓴 커뮤니티 글과 댓글, 다른 사람의 경험에 남긴 팀 피드백, 만든 팀은 삭제되지 않고 작성자가 "탈퇴한 사용자"로 표시됩니다. 알림은 만든 지 90일이 지나면 지우고, 공유 링크는 고른 기간(1·7·30일)이 지나면 열리지 않습니다.',
      },
      {
        heading: '문의처',
        body: PLACEHOLDER,
      },
    ],
  },
]
