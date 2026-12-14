// 하단 링크로 가는 정적 안내 3쪽(공개, 로그인 없이 열린다). 서비스 소개·이용약관 본문은 팀원(유예린)이 따로 써서 채운다.
// 개인정보처리방침은 코드로 확인한 사실만 적었다(근거: docs/inji0212/changes/2026-12-12-푸터-정적-페이지와-수집-항목.md). 법적 문구·연락처를 지어 넣지 않았고 문의처는 CONTACT_EMAIL 이 정해질 때까지 자리표시자다.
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

export const CONTACT_LABEL = '문의하기'
// TODO(확인 필요): 팀 메일 주소(유예린이 Gmail 생성 예정, 주소는 팀 채팅에 공유됨). 주소를 지어 넣지 않는다.
// 빈 문자열이면 푸터 '문의하기'는 링크 없는 글자로, 방침 '문의처'는 자리표시자로 보인다. 주소를 넣으면 mailto: 링크와 안내 문장으로 바뀐다.
export const CONTACT_EMAIL = ''

const CONTACT_BODY = CONTACT_EMAIL
  ? `서비스와 개인정보에 관한 문의는 ${CONTACT_EMAIL} 로 보내 주세요.`
  : PLACEHOLDER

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
        body: 'AI 기능을 쓰면 SSAFY GMS를 거쳐 생성형 AI에 필요한 글만 보냅니다. 이름, 닉네임, 로그인 ID, 비밀번호는 보내지 않습니다. 직무 분석에는 경험·체크인의 제목과 이유, 실험 제안에는 프로필의 학습 단계·프로젝트 이름, 자소서와 공고 도우미에는 입력한 문항·붙여넣은 글과 내 경험 내용이 포함됩니다. 직접 쓴 글은 걸러 내지 않고 그대로 전달되므로, 이름·전화번호·이메일 같은 연락처는 쓰지 마세요.',
      },
      {
        heading: '쿠키와 접속 기록',
        body: '로그인을 유지하려고 세션 쿠키(JSESSIONID)를, 요청 위조를 막으려고 XSRF-TOKEN 쿠키를 씁니다. 광고나 추적용 쿠키는 쓰지 않습니다. 작성 중인 글 초안과 최근 검색어는 내 브라우저에만 저장되고 서버로 보내지 않습니다. 서비스는 접속 IP 주소를 따로 저장하지 않습니다.',
      },
      {
        heading: '보관 기간과 삭제',
        body: '회원 탈퇴를 하면 프로필, 관심 직무, 경험·체크인, 분석·AI 결과, 실험·회고, 스크랩·지원·일정, 공유 링크, GitHub 연결, 받은 알림, 챌린지 참여 기록을 삭제하고, 비밀번호와 이름은 비우고 닉네임은 탈퇴 표시로 바꿉니다. 탈퇴한 아이디로는 다시 가입할 수 없습니다(로그인 ID가 탈퇴 후에도 남습니다). 탈퇴 뒤에도 쓴 커뮤니티 글과 댓글, 다른 사람의 경험에 남긴 팀 피드백, 만든 팀은 남고 작성자는 "탈퇴한 회원"으로 표시됩니다. 남기고 싶지 않은 글·댓글은 탈퇴 전에 먼저 지워 주세요. 알림은 만든 지 90일이 지나면 지우고, 공유 링크는 고른 기간(1·7·30일)이 지나면 열리지 않습니다.',
      },
      {
        heading: '로그·백업 보관',
        body: '서버(컨테이너) 로그는 서비스마다 파일당 10MB, 최대 3개까지만 보관하고 넘으면 오래된 것부터 지웁니다. 배포 전과 매일 새벽에 데이터베이스를 백업하며 서버에는 종류마다 최근 7개만 보관합니다. 탈퇴한 회원의 데이터도 백업이 밀려나 지워질 때까지는 백업에 남습니다.',
      },
      {
        heading: '문의처',
        body: CONTACT_BODY,
      },
    ],
  },
]
