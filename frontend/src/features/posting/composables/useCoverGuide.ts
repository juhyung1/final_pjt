import { computed, reactive } from 'vue'
import { followUps } from '../coverReviewFlow.ts'
import type { useCoverReviewFlow } from './useCoverReviewFlow'
import type { useCoverWorkspace } from './useCoverWorkspace'

/**
 * 글의 구조 진단과 보완 답변. 답은 첨삭 결과(reviewKey)마다 따로 둬서 문항을 오가거나 글 보기를 바꿔도 남는다.
 * 다시 쓴 글은 사용자가 "이 글로 바꾸기"를 눌러야 글에 들어간다.
 */
export function useCoverGuide(
  work: ReturnType<typeof useCoverWorkspace>,
  flow: ReturnType<typeof useCoverReviewFlow>,
) {
  const saved = reactive<Record<string, Record<string, string>>>({})
  /** 바꾼 글. 지금 글이 이것이면 진단은 바꾸기 전 글의 것이라 보이지 않는다(되돌리면 다시 보인다) */
  const accepted = reactive<Record<string, string>>({})
  const checks = computed(() => work.reviewAnswer.value?.checks ?? [])
  const answers = computed(() => saved[work.reviewKey.value] ?? {})
  /** 질문이 있는(모자란) 항목. 이 순서대로 하나씩 묻는다 */
  const lacking = computed(() => checks.value.filter((c) => c.status !== 'GOOD'))
  const opened = reactive<Record<string, string>>({})
  /** 지금 묻는 항목. 고르지 않았으면 첫 질문 */
  const current = computed(
    () =>
      lacking.value.find((c) => c.key === opened[work.reviewKey.value]) ?? lacking.value[0] ?? null,
  )
  const filled = computed(() => followUps(checks.value, answers.value))

  function setAnswer(key: string, value: string) {
    saved[work.reviewKey.value] = { ...answers.value, [key]: value }
  }
  function accept() {
    const rewritten = work.rewriteAnswer.value
    if (!rewritten) return
    flow.replaceAll('다시 쓴 글', rewritten.text)
    accepted[work.reviewKey.value] = rewritten.text
    work.rewriteJob.value.discard()
  }

  return {
    checks,
    lacking,
    current,
    /** 지금 질문의 번호(1부터). 질문이 없으면 0 */
    position: computed(() => (current.value ? lacking.value.indexOf(current.value) + 1 : 0)),
    open: (key: string) => {
      opened[work.reviewKey.value] = key
    },
    isReplaced: computed(() => accepted[work.reviewKey.value] === work.text.value),
    reviewAgain: () => work.requestReview(),
    questionType: computed(() => work.reviewAnswer.value?.questionType ?? ''),
    material: computed(() => work.reviewAnswer.value?.material ?? null),
    answers,
    filled,
    setAnswer,
    rewritten: work.rewriteAnswer,
    isRewriting: computed(() =>
      ['pending', 'running'].includes(work.rewriteJob.value.status.value),
    ),
    rewrite: () => work.requestRewrite(filled.value),
    accept,
    dismiss: () => work.rewriteJob.value.discard(),
  }
}
