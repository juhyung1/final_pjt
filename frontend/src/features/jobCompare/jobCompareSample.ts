// 비회원에게 보여 주는 직무 비교 읽기 전용 샘플(QA 결정 D-5). 서버 호출과 하루 한도 사용 없이 이 고정 데이터만 쓴다.
//
// 출처: data/eval/job_compare_review/review-sheet.md 의 "데이터 엔지니어링·QA" 쌍(작업 48)과 review-sheet-WT-08.xlsx.
// - 검토: 이인지, 2026-12-11. 모델 gpt-4o-mini, prompt_version job-compare-v1. 균형 판정 "균형", 시연 후보 "1순위".
// - 문장과 근거 원문은 검토 시트 값을 그대로 옮겼다(글은 고치지 않았다). 직무 이름은 DB 시드의 표시 이름이다.
// - 검토표에 없는 값: 신입 기준선(서버가 붙이는 칸이라 검토 대상에서 뺐다)과 uncertainties. 기준선은 비워 두고 화면에서 카드를 숨긴다.
// - 직무 비교는 사용자 개인 기록을 입력으로 쓰지 않아 개인 정보가 없다. 작업 ID(48)는 로컬 DB 값이라 넣지 않았다.
// - 문장별 검토 결과 7개 중 지원됨 5, 부분 2(QA 필요한 역량, QA 공고가 요구하는 것)다. 결과를 다듬지 않고 그대로 두었다.
// - id 는 normalizeJobCompare 가 직무 두 개를 읽는 데 필요해서 적었을 뿐 화면에는 나오지 않는다. 직무 링크는 만들지 않는다.
import { normalizeJobCompare } from '../../api/jobCompare.ts'
import type { JobCompare, RawJobCompare } from '../../types/jobCompare.ts'

/** 샘플 출처 한 줄(화면 안내에 쓴다). */
export const GUEST_SAMPLE_ORIGIN =
  'AI가 만든 실제 결과를 사람이 검토한 예시예요. 문장 속 근거 칩은 눌러서 원문을 볼 수 있어요.'

export const GUEST_COMPARE_SAMPLE_RAW: RawJobCompare = {
  jobRoles: [
    { key: 'a', id: 3, name: '데이터 엔지니어링' },
    { key: 'b', id: 4, name: 'QA' },
  ],
  summary:
    '데이터 엔지니어링은 데이터 파이프라인과 품질 관리를 담당하며, QA는 소프트웨어 테스트와 품질 확인을 수행합니다.',
  items: [
    {
      aspect: 'WORK',
      a: {
        text: '데이터를 수집하고 저장하며 처리하는 시스템을 구축하고 관리합니다.',
        evidenceIds: ['NCS-13', 'NCS-14', 'NCS-15'],
      },
      b: {
        text: '소프트웨어의 테스트를 계획하고 실행하여 품질을 보증합니다.',
        evidenceIds: ['NCS-19', 'NCS-20', 'NCS-21'],
      },
    },
    {
      aspect: 'COMPETENCY',
      a: {
        text: 'SQL과 빅데이터 처리 시스템 개발 능력이 필요합니다.',
        evidenceIds: ['NCS-4', 'NCS-15', 'BASE-20'],
      },
      b: {
        text: '테스트 계획과 자동화 도구 활용 능력이 요구됩니다.',
        evidenceIds: ['NCS-24', 'NCS-25', 'BASE-26'],
      },
    },
    {
      aspect: 'POSTING',
      a: {
        text: 'AWS와 Terraform을 활용한 데이터 인프라 구축 능력이 필요합니다.',
        evidenceIds: ['REQ-120', 'REQ-121', 'REQ-137'],
      },
      b: {
        text: 'Python과 Java를 포함한 프로그래밍 언어에 능숙해야 합니다.',
        evidenceIds: ['REQ-204', 'REQ-205', 'REQ-217'],
      },
    },
  ],
  uncertainties: [],
  baseline: null,
  evidence: {
    'NCS-13': {
      type: 'NCS',
      title: '빅데이터 수집시스템 개발',
      text: '빅데이터 수집시스템 개발이란 활용목적에 적합한 데이터를 수집하기 위하여 빅데이터 수집시스템 구성, 내·외부 데이터 수집모듈 개발, 데이터 변환모듈 개발 및 수집 데이터 검증모듈을 개발하는 능력이다.',
    },
    'NCS-14': {
      type: 'NCS',
      title: '빅데이터 저장시스템 개발',
      text: '빅데이터 저장시스템 개발이란 수집 변환된 데이터를 조직의 활용 목적에 적합하도록 데이터 유형과 분석 목적을 고려하여 저장구조를 설계하고 고가용성을 제공하는 저장시스템을 개발할 수 있는 능력이다.',
    },
    'NCS-15': {
      type: 'NCS',
      title: '빅데이터 처리시스템 개발',
      text: '빅데이터 처리시스템 개발이란 저장된 데이터를 처리목적에 따라 크기, 종류, 저장 구조를 고려하여 처리 및 가공하기 위한 분산처리, 실시간처리, 이벤트처리 모듈을 개발하는 능력이다.',
    },
    'NCS-19': {
      type: 'NCS',
      title: '테스트 계획',
      text: '테스트 계획이란 테스트 목적을 달성하기 위하여 테스트 환경 분석, 테스트 전략 수립 , 테스트 계획 수립, 테스트 방법을 선정하고 수행하는 능력이다.',
    },
    'NCS-20': {
      type: 'NCS',
      title: 'IT테스트 설계',
      text: 'IT테스트 설계란 테스트 수행을 위해서 테스트 단계 및 설계 표준을 정의하고 테스트 설계 방법을 작성하는 능력이다.',
    },
    'NCS-21': {
      type: 'NCS',
      title: 'IT테스트 케이스 설계',
      text: 'IT테스트 케이스 설계란 테스트를 수행하기 위하여 다양한 테스트 케이스 설계기법을 활용하여 테스트 케이스를 작성하는 능력이다.',
    },
    'NCS-4': {
      type: 'NCS',
      title: 'SQL활용',
      text: 'SQL활용이란 관계형 데이터베이스에서 SQL을 사용하여 목적에 적합한 데이터를 정의하고, 조작하며, 제어하는 능력이다.',
    },
    'BASE-20': {
      type: 'BASE',
      title: '빅데이터 처리시스템 개발',
      text: '빅데이터 처리시스템 설계하기, 빅데이터 처리시스템 구성하기, 분산처리 수행모듈 개발하기, 실시간 수행모듈 개발하기, 이벤트처리 수행모듈 개발하기',
    },
    'NCS-24': {
      type: 'NCS',
      title: '테스트 자동화',
      text: '테스트 자동화란 효율적인 테스트 수행을 지원하기 위하여 자동화 도구 정의, 자동화 도구 실행, 자동화 도구 결과를 평가하는 능력이다.',
    },
    'NCS-25': {
      type: 'NCS',
      title: 'IT테스트 결과 관리',
      text: 'IT테스트 결과 관리란 테스트 수행 결과에 대한 진척을 관리하고 결함을 관리하는 능력이다.',
    },
    // 검토표에 원문이 없던 기준선 항목. 같은 이름의 NCS-24 칩과 합쳐져 화면에는 하나만 나온다.
    'BASE-26': { type: 'BASE', title: '테스트 자동화', text: '' },
    'REQ-120': {
      type: 'REQ',
      title: 'AWS',
      text: '호주·유럽을 비롯한 여러 리전의 글로벌 데이터 플랫폼을 AWS 멀티계정 환경에서 인프라부터 파이프라인까지 end-to-end로 설계하고 운영해요.',
    },
    'REQ-121': {
      type: 'REQ',
      title: 'Terraform',
      text: '신규 국가 런칭 시 Terraform 기반 IaC로 EKS·Kafka·네트워크 등 데이터 인프라를 구축하며 ArgoCD·Vault 기반 GitOps 스택을 새 리전에 빠르게 복제해요.',
    },
    'REQ-137': {
      type: 'REQ',
      title: 'SQL',
      text: 'SQL 활용 능력은 높아야 하며 효율적이고 가독성을 고려한 정돈된 형태로 작성이 가능해야 해요.',
    },
    'REQ-204': { type: 'REQ', title: 'Python', text: 'Language: Python, Java, JavaScript' },
    'REQ-205': { type: 'REQ', title: 'Java', text: 'Language: Python, Java, JavaScript' },
    'REQ-217': {
      type: 'REQ',
      title: 'Jenkins',
      text: 'Jenkins, GitHub Actions 등 CI/CD 기반 테스트 자동화 경험이 있으신 분',
    },
  },
}

/** 화면이 그리는 샘플. 읽지 못하면 null(그러면 샘플 구역을 그리지 않는다). */
export function guestCompareSample(): JobCompare | null {
  return normalizeJobCompare(GUEST_COMPARE_SAMPLE_RAW)
}
