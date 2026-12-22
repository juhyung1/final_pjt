// 공고 상세 "상세 요강" 원문(body)을 줄 단위로 읽어 소제목·목록·문단으로 나눈다. Vue 에 의존하지 않는다.
// 원문 글자는 바꾸지 않고 순서도 지킨다. 화면에서 빠지는 것은 목록 기호(→ 목록 점)와 줄 앞뒤 공백·빈 줄뿐이다.
// 각 조각은 원문의 연속한 부분이라 start(원문 안 위치)로 굵게 할 구간을 그대로 옮겨 쓸 수 있다.
// 어느 쪽인지 애매한 줄은 문단으로 둔다.

export interface DutyText {
  start: number
  text: string
}

export type DutyBlock =
  | ({ type: 'heading' } & DutyText)
  | ({ type: 'paragraph' } & DutyText)
  | { type: 'list'; items: DutyText[] }

/** 줄 맨 앞의 목록 기호. "-"·"*"·"–" 는 뒤에 공백이 있을 때만 기호로 본다("-10도" 같은 글을 자르지 않게). */
const LIST_MARKER = /^(?:[-*–]\s+|[ㆍ•·‣◦∙・]\s*)/
/** 구역을 나누는 데만 쓰는 막대 기호. 끝 모양과 상관없이 소제목이다("| 이런 분이면 더 좋아요.") */
const SECTION_MARK = /^[▮■▌⎥|]/
/** 소제목 앞에 붙이기도 하고 문장 앞에 붙이기도 하는 기호·그림 문자 */
const HEADING_MARK = /^(?:[□▣◆◇▶]|\p{Extended_Pictographic})/u
/** 통째로 괄호로 감싼 줄("[데이터 플랫폼]") */
const BRACKET_LINE = /^(?:\[[^\][]+\]|【[^【】]+】|<[^<>]+>)$/
/** 마침표·쉼표나 조사로 끝나면 이어지는 문장으로 본다("🍀 씨어스는") */
const UNFINISHED_END = /[.,은는을를]$/
const PHRASE_HEADING = /이런 (?:분|경험|일)|소개해요$|^합류하[면게] /
const MAX_HEADING_LENGTH = 40

/** 공고에 자주 나오는 소제목(공백 없이, 영문은 소문자) */
const TITLES = new Set(
  [
    '주요업무 담당업무 업무내용 모집부문및상세내용 자격요건 자격조건 지원자격 필수요건 필수사항',
    '우대사항 우대조건 보유역량및필수요건 필요역량/경험 선호역량/경험 직무관련경험 ai활용경험',
    '기술스택 사용기술 기술환경 업무에서다루는기술과환경 회사소개 회사정보 팀소개 조직소개',
    '직무소개 포지션소개 팀더알아보기 함께일할팀을만나보세요 채용하고싶은사람 풀게될문제',
    "채용절차 전형절차 근무조건 근무환경 복리후생 혜택및복지 whoweare whatyou'lldo",
    'whatyou’lldo requiredskills preferredskills 어떤기회가있나요?',
  ]
    .join(' ')
    .split(' '),
)

function isHeading(line: string): boolean {
  if (line.length > MAX_HEADING_LENGTH) return false
  if (BRACKET_LINE.test(line) || SECTION_MARK.test(line)) return true
  const title = line
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .replace(/[:：]$/, '')
    .replace(/[\s\u200b\ufeff]/g, '')
    .toLowerCase()
  if (TITLES.has(title) || PHRASE_HEADING.test(line)) return true
  return HEADING_MARK.test(line) && !UNFINISHED_END.test(line)
}

export function parseDutyBody(body: string): DutyBlock[] {
  const blocks: DutyBlock[] = []
  // 빈 줄 없이 이어지는 문단 줄은 한 문단으로 둔다(줄바꿈은 whitespace-pre-line 이 보인다)
  let paragraph: ({ type: 'paragraph' } & DutyText) | null = null
  let offset = 0
  for (const raw of body.split('\n')) {
    const lineStart = offset + (raw.length - raw.trimStart().length)
    offset += raw.length + 1
    const line = raw.trim()
    if (!line) {
      paragraph = null
      continue
    }
    const marker = LIST_MARKER.exec(line)?.[0]
    if (marker && marker.length < line.length) {
      paragraph = null
      const item = { start: lineStart + marker.length, text: line.slice(marker.length) }
      const last = blocks[blocks.length - 1]
      // 목록 항목 사이의 빈 줄은 같은 목록으로 잇는다
      if (last?.type === 'list') last.items.push(item)
      else blocks.push({ type: 'list', items: [item] })
    } else if (isHeading(line)) {
      paragraph = null
      blocks.push({ type: 'heading', start: lineStart, text: line })
    } else if (paragraph) {
      paragraph.text = body.slice(paragraph.start, lineStart + line.length)
    } else {
      paragraph = { type: 'paragraph', start: lineStart, text: line }
      blocks.push(paragraph)
    }
  }
  return blocks
}
