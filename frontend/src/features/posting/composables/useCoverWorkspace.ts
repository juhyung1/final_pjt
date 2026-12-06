import { computed, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { listExperiences } from '@/api/experiences'
import {
  coverErrorMessage,
  draftAnswerText,
  FEATURES,
  normalizeCoverDraft,
  normalizeCoverReview,
  requestKey,
  toRequestQuestions,
  validateQuestions,
} from '@/api/coverLetter'
import { useAiJob } from '@/composables/useAiJob'
import { experienceTitle } from '@/utils/experienceTitle'
import type { HelperRef } from '@/types/posting'
import type { RawCoverDraft, RawCoverReview } from '@/types/cover'

/** Figma S-32 는 문항 하나·글자 수 1000자로 고정이다(서버는 문항 1~3개·100~2000자를 받는다). */
export const COVER_LIMIT = 1000
const BLOCKING_CODES = [
  'EVAL_POSTING_LOCKED',
  'POSTING_REQUIREMENTS_EMPTY',
  'COVER_EXPERIENCE_EMPTY',
]
const EXPERIENCE_CHOICES = 30

/**
 * S-32 자기소개서 작업 화면의 상태(문항 하나). 왼쪽 입력(문항·사용할 경험) → 가운데 초안/내 글(편집 가능) → 오른쪽 첨삭.
 * 초안(C1)·첨삭(C2) 요청은 버튼을 눌렀을 때만 보낸다(요청 한 번이 하루 AI 한도를 쓴다). 내가 고친 글은 저장하지 않는다(복사해서 쓴다).
 * 사용할 경험은 화면 선택이다. 일부를 뺐을 때만 요청에 experienceIds 를 실어 보내고 서버가 아직 모르면 무시한다(백엔드 추가 필요).
 */
export function useCoverWorkspace(postingId: Ref<string>) {
  const question = ref('')
  const text = ref('')
  const formError = ref('')
  const choices = ref<HelperRef[]>([])
  const excluded = ref<number[]>([])
  const copied = ref<'' | 'done' | 'failed'>('')

  const draftJob = useAiJob<RawCoverDraft>()
  const reviewJob = useAiJob<RawCoverReview>()
  const draftBusy = computed(() => ['pending', 'running'].includes(draftJob.status.value))
  const reviewBusy = computed(() => ['pending', 'running'].includes(reviewJob.status.value))

  onMounted(async () => {
    try {
      const page = await listExperiences({ page: 0, size: EXPERIENCE_CHOICES })
      choices.value = page.content.map((e) => ({ id: e.id, name: experienceTitle(e) }))
    } catch {
      // 경험 목록을 못 받아도 초안은 만들 수 있다(서버가 내 경험 전체를 쓴다). 칩만 비어 있다.
    }
  })

  watch(postingId, () => {
    draftJob.cancel()
    reviewJob.cancel()
    text.value = ''
  })

  const draft = computed(() =>
    draftJob.status.value === 'succeeded' ? normalizeCoverDraft(draftJob.result.value) : null,
  )
  const review = computed(() =>
    reviewJob.status.value === 'succeeded' ? normalizeCoverReview(reviewJob.result.value) : null,
  )
  // 초안이 새로 오면 가운데 글을 그 글로 바꾼다(내가 고치고 있던 글은 새 초안으로 덮인다).
  watch(draft, (value) => {
    const answer = value?.answers[0]
    if (answer) text.value = draftAnswerText(answer)
  })
  const hasUngrounded = computed(
    () => draft.value?.answers[0]?.paragraphs.some((p) => !p.grounded) ?? false,
  )
  const claims = computed(() => review.value?.answers[0]?.claims ?? [])

  function toggleExperience(id: number) {
    excluded.value = excluded.value.includes(id)
      ? excluded.value.filter((x) => x !== id)
      : [...excluded.value, id]
  }

  function start(review: boolean, fresh: boolean) {
    const questions = [
      { question: question.value, limit: COVER_LIMIT, text: review ? text.value : '' },
    ]
    formError.value = validateQuestions(questions, review)
    if (formError.value) return
    const body = toRequestQuestions(questions, review)
    const feature = review ? FEATURES.review : FEATURES.draft
    const job = review ? reviewJob : draftJob
    const picked = excluded.value.length
      ? {
          experienceIds: choices.value
            .map((c) => c.id)
            .filter((id) => !excluded.value.includes(id)),
        }
      : {}
    const salt = `${excluded.value.join('.')}${fresh ? `-${Date.now()}` : ''}`
    job.start(
      feature,
      { postingId: Number(postingId.value), questions: body, ...picked },
      { idempotencyKey: requestKey(feature, postingId.value, body, salt) },
    )
  }

  function blockingOf(job: typeof draftJob | typeof reviewJob): string {
    const err = job.error.value
    return job.status.value === 'failed' && err && BLOCKING_CODES.includes(err.code)
      ? coverErrorMessage(err)
      : ''
  }
  const statusError = (job: typeof draftJob | typeof reviewJob) =>
    job.error.value ? { ...job.error.value, message: coverErrorMessage(job.error.value) } : null

  let copyTimer: ReturnType<typeof setTimeout> | undefined
  async function copy() {
    clearTimeout(copyTimer)
    try {
      await navigator.clipboard.writeText(text.value)
      copied.value = 'done'
    } catch {
      copied.value = 'failed'
    }
    copyTimer = setTimeout(() => (copied.value = ''), 4000)
  }
  onBeforeUnmount(() => clearTimeout(copyTimer))

  return {
    question,
    text,
    formError,
    choices,
    excluded,
    copied,
    draftJob,
    reviewJob,
    draftBusy,
    reviewBusy,
    draft,
    claims,
    hasUngrounded,
    toggleExperience,
    requestDraft: (fresh = false) => start(false, fresh),
    requestReview: (fresh = false) => start(true, fresh),
    blockingOf,
    statusError,
    copy,
  }
}
