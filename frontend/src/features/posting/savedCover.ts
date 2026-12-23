import type { RouteLocationRaw } from 'vue-router'
import type { SavedCoverItem, SavedCoverStatus, SavedCoverValue } from '@/types/savedCover'
import type { StatusLook } from '@/utils/statusMark'

// 내 자소서 목록·저장의 순수 규칙. 요청과 화면 상태는 useSavedCover·useSavedCoverList 가 맡는다.

const STATUS: Record<SavedCoverStatus, StatusLook & { label: string }> = {
  WRITING: { mark: 'active', label: '작성 중' },
  FINISHED: { mark: 'done', label: '최종본' },
  AI_ONLY: { mark: 'todo', label: 'AI 초안' },
}

const AI_LABELS: Record<string, string> = {
  COVER_REVIEW: 'AI 첨삭',
  COVER_REWRITE: 'AI 다시 쓰기',
}

export function savedCoverLook(item: SavedCoverItem): StatusLook & { label: string } {
  const look = STATUS[item.status]
  const label = item.status === 'AI_ONLY' ? AI_LABELS[item.aiFeature ?? ''] : undefined
  return label ? { ...look, label } : look
}

/** 목록에서 여는 주소. 저장한 글이 없으면 AI 결과(aiJobId)를 연다. */
export function savedCoverRoute(item: SavedCoverItem): RouteLocationRaw {
  const query: Record<string, string> = {}
  if (item.status === 'AI_ONLY' && item.aiJobId !== null) {
    query.aiJobId = String(item.aiJobId)
    if (item.aiFeature === 'COVER_REVIEW') query.tab = 'review'
    if (item.aiFeature === 'COVER_REWRITE') query.tab = 'rewrite'
  }
  return { name: 'CoverLetter', params: { id: String(item.postingId) }, query }
}

/** 카드의 진행 글. AI 결과만 있으면 아직 저장하지 않았다고 알린다. */
export function savedCoverProgress(item: SavedCoverItem): string {
  if (item.status === 'AI_ONLY') return '아직 저장하지 않은 AI 결과예요'
  return `문항 ${item.questionCount}개 중 ${item.writtenCount}개 작성`
}

/** 저장할 내용이 있는지. 빈 문항만 있으면 서버도 받지 않는다(400 COVER_LETTER_EMPTY). */
export function hasCoverContent(value: SavedCoverValue): boolean {
  return value.questions.some((q) => q.question.trim() !== '' || q.text.trim() !== '')
}

/** 최종본으로 저장할지. 마무리는 문항마다 하므로 다른 문항이 비어 있으면 아직 작성 중이다. */
export function isCoverComplete(value: SavedCoverValue): boolean {
  return value.questions.every((q) => q.question.trim() !== '' && q.text.trim() !== '')
}
