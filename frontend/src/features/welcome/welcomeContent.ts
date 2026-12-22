// 새 랜딩 문구. 서비스에 실제로 있는 기능만 적는다(핵심 흐름은 README의 7단계, 도구는 앱 라우트 기준).

export interface Chapter {
  no: string
  key: 'record' | 'checkin' | 'matrix' | 'brief' | 'proposal' | 'retro' | 'compare'
  title: string
  line: string
  note: string
}

export const CHAPTERS: Chapter[] = [
  {
    no: '01',
    key: 'record',
    title: '기록',
    line: '한 일을 그날 바로 적어 둡니다.',
    note: '수업 과제, 실습, 프로젝트. 무엇을 했고 얼마나 스스로 했는지만 남기면 됩니다.',
  },
  {
    no: '02',
    key: 'checkin',
    title: '체크아웃',
    line: '핵심 질문은 두 가지입니다.',
    note: '얼마나 몰입했는지, 다시 하고 싶은지. 1분이면 끝나는 기록이 근거의 절반이 됩니다.',
  },
  {
    no: '03',
    key: 'matrix',
    title: '분석',
    line: '직무를 네 칸 위에 놓습니다.',
    note: '해 본 정도와 다시 하고 싶은 정도로 위치를 정합니다. 근거가 모자라면 점수를 만들지 않고 ‘미확인’으로 둡니다.',
  },
  {
    no: '04',
    key: 'brief',
    title: '브리핑',
    line: '점수는 서버가 계산하고, AI는 풀어서 설명합니다.',
    note: '같은 입력이면 같은 점수가 나옵니다. AI는 결과의 이유를 읽기 쉽게 정리할 뿐 점수를 바꾸지 않습니다.',
  },
  {
    no: '05',
    key: 'proposal',
    title: '실험',
    line: '다음에 해 볼 작은 과제를 제안합니다.',
    note: '40분에서 몇 시간 안에 끝낼 수 있는 크기로, 지금 하는 수업과 프로젝트 안에서 해 봅니다.',
  },
  {
    no: '06',
    key: 'retro',
    title: '회고',
    line: '해 보고 나서, 어땠는지 적습니다.',
    note: '막막하면 코칭 질문이 도와줍니다. 느낌이 아니라 한 일과 결과로 남깁니다.',
  },
  {
    no: '07',
    key: 'compare',
    title: '비교',
    line: '달라진 판단을 나란히 봅니다.',
    note: '실험 전과 후를 다시 분석해서, 근거가 쌓이며 위치가 어떻게 움직였는지 확인합니다.',
  },
]

export interface Tool {
  no: string
  name: string
  line: string
  route: string
}

export const TOOLS: Tool[] = [
  { no: 'A', name: '채용 공고 분석', line: '공고를 붙여 넣으면 요구 역량을 뽑아 줍니다.', route: '/postings' },
  { no: 'B', name: '직무 갭 분석', line: '직무가 요구하는 것과 내가 쌓은 것의 차이를 봅니다.', route: '/jobs/:id/gap' },
  { no: 'C', name: '자기소개서', line: '공고에 맞춰 문항별 초안을 쓰고 첨삭을 받습니다.', route: '/postings/:id/cover-letter' },
  { no: 'D', name: '챌린지', line: '진행 중인 직무 실험에 다른 사람과 함께 도전합니다.', route: '/experiments/challenges' },
  { no: 'E', name: '커뮤니티', line: '해 본 실험과 고민을 글로 나눕니다.', route: '/community' },
  { no: 'F', name: '일정 · 지원 현황', line: '마감과 면접, 공고별 지원 상태를 한곳에서 봅니다.', route: '/schedules' },
  { no: 'G', name: '멘토 공유', line: '읽기 전용 링크로 분석 결과를 멘토에게 보냅니다.', route: '/shares' },
  { no: 'H', name: 'GitHub 연결', line: '경험에 붙인 링크를 한곳에서 확인합니다.', route: '/github' },
  { no: 'I', name: '직무 카드', line: '분석 결과를 카드 한 장으로 정리합니다.', route: '/cards' },
]

export const ROLES = ['백엔드', '프론트엔드', '데이터 엔지니어링', 'QA'] as const
