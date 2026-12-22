// 마이페이지 "기록 백업"의 내려받기 파일(CSV)을 만드는 순수 함수. 엑셀에서 바로 열린다.
import type { Experience } from '@/types/experience'
import type { Experiment } from '@/types/experiment'

const HEADER = [
  '구분',
  '날짜',
  '종류·상태',
  '제목·할 일',
  '한 일·결과',
  '역량',
  '직무',
  '기대 결과물',
  '성공 기준',
  '어려웠던 점',
  '링크',
]

// 쉼표·줄바꿈·따옴표를 감싸고, = + - @ 로 시작하는 글이 엑셀에서 수식으로 실행되지 않게 앞에 ' 를 붙인다.
function cell(value: string | null | undefined): string {
  const text = value ?? ''
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return `"${safe.replaceAll('"', '""')}"`
}

interface Labels {
  type: (value: Experience['type']) => string
  status: (value: string) => string
}

export function buildBackupCsv(
  experiences: Experience[],
  experiments: Experiment[],
  labels: Labels,
): string {
  const rows = [
    ...experiences.map((e) => [
      '경험',
      e.endDate ? `${e.doneDate} ~ ${e.endDate}` : e.doneDate,
      labels.type(e.type),
      e.title,
      e.task,
      e.competencies.map((tag) => tag.name).join(', '),
      '',
      '',
      '',
      '',
      e.outputLink,
    ]),
    ...experiments.map((e) => [
      '실험',
      e.retrospective?.createdAt?.slice(0, 10),
      labels.status(e.status),
      e.task,
      e.retrospective?.actual,
      '',
      e.jobRoleName,
      e.expectedOutput,
      e.criterion,
      e.retrospective?.difficulty,
      e.retrospective?.outputLinks.join(' '),
    ]),
  ]
  return [HEADER, ...rows].map((row) => row.map(cell).join(',')).join('\r\n')
}
