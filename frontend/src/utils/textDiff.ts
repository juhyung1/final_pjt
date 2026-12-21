// 두 글의 바뀐 부분을 단어(공백 덩어리 포함) 단위로 비교한다. 화면 전·후 비교(자소서 첨삭 2단계)에서 바뀐 곳에 색을 칠할 때 쓴다.
export interface DiffSegment {
  text: string
  changed: boolean
}

export interface TextDiff {
  /** 고치기 전 글을 조각으로 나눈 것. changed 는 고친 글에 없는(지워지거나 바뀐) 부분 */
  before: DiffSegment[]
  /** 고친 글을 조각으로 나눈 것. changed 는 새로 생기거나 바뀐 부분 */
  after: DiffSegment[]
}

// 단어 수가 너무 많으면 O(n*m) 표가 커져서 앞뒤 공통 부분을 뗀 나머지가 이 값을 넘을 때는 통째로 바뀐 것으로 본다.
const MAX_CELLS = 4_000_000

function tokenize(text: string): string[] {
  return text.match(/\s+|\S+/g) ?? []
}

function push(list: DiffSegment[], text: string, changed: boolean) {
  if (!text) return
  const last = list[list.length - 1]
  if (last && last.changed === changed) last.text += text
  else list.push({ text, changed })
}

export function diffText(before: string, after: string): TextDiff {
  const a = tokenize(before)
  const b = tokenize(after)
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  let endA = a.length
  let endB = b.length
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--
    endB--
  }
  const midA = a.slice(start, endA)
  const midB = b.slice(start, endB)
  const result: TextDiff = { before: [], after: [] }
  push(result.before, a.slice(0, start).join(''), false)
  push(result.after, b.slice(0, start).join(''), false)

  if (midA.length * midB.length > MAX_CELLS || midA.length === 0 || midB.length === 0) {
    push(result.before, midA.join(''), true)
    push(result.after, midB.join(''), true)
  } else {
    // 가장 긴 공통 부분열(LCS) 표를 뒤에서부터 채워 앞에서부터 따라간다.
    const width = midB.length + 1
    const table = new Uint32Array((midA.length + 1) * width)
    for (let i = midA.length - 1; i >= 0; i--) {
      for (let j = midB.length - 1; j >= 0; j--) {
        table[i * width + j] =
          midA[i] === midB[j]
            ? table[(i + 1) * width + j + 1]! + 1
            : Math.max(table[(i + 1) * width + j]!, table[i * width + j + 1]!)
      }
    }
    let i = 0
    let j = 0
    while (i < midA.length && j < midB.length) {
      if (midA[i] === midB[j]) {
        push(result.before, midA[i]!, false)
        push(result.after, midB[j]!, false)
        i++
        j++
      } else if (table[(i + 1) * width + j]! >= table[i * width + j + 1]!) {
        push(result.before, midA[i]!, true)
        i++
      } else {
        push(result.after, midB[j]!, true)
        j++
      }
    }
    push(result.before, midA.slice(i).join(''), true)
    push(result.after, midB.slice(j).join(''), true)
  }

  push(result.before, a.slice(endA).join(''), false)
  push(result.after, b.slice(endB).join(''), false)
  return result
}

/** 바뀐 곳이 하나라도 있는지. 공백만 달라진 경우도 바뀐 것으로 본다. */
export function hasChange(before: string, after: string): boolean {
  return before !== after
}
