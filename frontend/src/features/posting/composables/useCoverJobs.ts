import { computed, onBeforeUnmount, reactive, ref, watch, type Ref } from 'vue'
import {
  coverErrorMessage,
  draftAnswerText,
  emptyQuestion,
  FEATURES,
  MAX_QUESTIONS,
  normalizeCoverDraft,
  normalizeCoverReview,
  questionsFromDraft,
  requestKey,
  toRequestQuestions,
  usedRequirements,
  validateQuestions,
} from '@/api/coverLetter'
import { useAiJob } from '@/composables/useAiJob'
import type {
  CoverDraftAnswer,
  CoverQuestionInput,
  RawCoverDraft,
  RawCoverReview,
} from '@/types/cover'

// 평가용 공고·요구 없음·경험 없음은 다시 시도해도 같아서 안내만 보인다. 나머지는 AiStatus 의 다시 시도를 쓴다.
const BLOCKING_CODES = [
  'EVAL_POSTING_LOCKED',
  'POSTING_REQUIREMENTS_EMPTY',
  'COVER_EXPERIENCE_EMPTY',
]

/**
 * S-35 초안(C1)·첨삭(C2) 요청. 결과는 서버(ai_job)에만 남고, 내가 고친 글은 저장하지 않는다(복사해서 쓴다).
 * 같은 입력이면 서버가 이전 결과를 다시 보여 준다. 요청 한 번이 하루 AI 한도를 쓰므로 버튼을 눌렀을 때만 요청한다.
 * 문항·글자 수 제한은 두 탭이 같이 쓰고, 첨삭할 글(text)은 첨삭 탭만 쓴다.
 */
export function useCoverJobs(
  postingId: Ref<string>,
  isReview: Ref<boolean>,
  selectTab: (name: 'draft' | 'review') => void,
) {
  const questions = reactive<CoverQuestionInput[]>([emptyQuestion()])
  const formError = ref('')

  function addQuestion() {
    if (questions.length < MAX_QUESTIONS) questions.push(emptyQuestion())
  }
  function removeQuestion(i: number) {
    if (questions.length > 1) questions.splice(i, 1)
  }

  const draftJob = useAiJob<RawCoverDraft>()
  const reviewJob = useAiJob<RawCoverReview>()
  const job = computed(() => (isReview.value ? reviewJob : draftJob))
  const isBusy = computed(() => ['pending', 'running'].includes(job.value.status.value))

  watch(postingId, () => {
    draftJob.cancel()
    reviewJob.cancel()
  })

  function submit(fresh = false) {
    formError.value = validateQuestions(questions, isReview.value)
    if (formError.value) return
    const body = toRequestQuestions(questions, isReview.value)
    const feature = isReview.value ? FEATURES.review : FEATURES.draft
    // 같은 입력이면 같은 키라 서버가 이전 결과를 돌려준다. "다시 만들기"만 새 키로 한도를 쓴다.
    job.value.start(
      feature,
      { postingId: Number(postingId.value), questions: body },
      {
        idempotencyKey: requestKey(feature, postingId.value, body, fresh ? String(Date.now()) : ''),
      },
    )
  }

  const blocking = computed(() => {
    const err = job.value.error.value
    return job.value.status.value === 'failed' && err && BLOCKING_CODES.includes(err.code)
      ? coverErrorMessage(err)
      : ''
  })
  const statusError = computed(() => {
    const err = job.value.error.value
    return err ? { ...err, message: coverErrorMessage(err) } : null
  })

  const draft = computed(() =>
    draftJob.status.value === 'succeeded' ? normalizeCoverDraft(draftJob.result.value) : null,
  )
  const review = computed(() =>
    reviewJob.status.value === 'succeeded' ? normalizeCoverReview(reviewJob.result.value) : null,
  )
  const draftRequirements = computed(() => (draft.value ? usedRequirements(draft.value) : []))

  // --- 복사·옮기기 ---
  // copied: 복사한 답변 번호, -1 은 없음, -2 는 클립보드를 못 쓰는 환경(아래 글을 직접 골라 복사하게 안내한다)
  const copied = ref(-1)
  let copyTimer: ReturnType<typeof setTimeout> | undefined
  async function copyAnswer(answer: CoverDraftAnswer, i: number) {
    clearTimeout(copyTimer)
    try {
      await navigator.clipboard.writeText(draftAnswerText(answer))
      copied.value = i
    } catch {
      copied.value = -2
    }
    copyTimer = setTimeout(() => (copied.value = -1), 4000)
  }
  onBeforeUnmount(() => clearTimeout(copyTimer))

  // 만든 초안을 첨삭 탭으로 옮긴다. 빈 문항을 빼고 생성했으므로 입력 칸 순서가 아니라
  // 답변에 담긴 문항·글자 수·글을 한 묶음으로 바꿔 넣는다(빈 1번에 2번 답이 들어가지 않게).
  function moveToReview() {
    if (!draft.value) return
    questions.splice(0, questions.length, ...questionsFromDraft(draft.value))
    selectTab('review')
  }

  return {
    questions,
    formError,
    job,
    isBusy,
    blocking,
    statusError,
    draft,
    review,
    draftRequirements,
    copied,
    addQuestion,
    removeQuestion,
    submit,
    copyAnswer,
    moveToReview,
  }
}
