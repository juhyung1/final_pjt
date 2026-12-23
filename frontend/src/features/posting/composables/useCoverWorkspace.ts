import { computed, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { useRoute } from 'vue-router'
import { listExperiences } from '@/api/experiences'
import { toApiError } from '@/api/http'
import {
  coverErrorMessage,
  FEATURES,
  requestKey,
  toRequestQuestions,
  validateExperienceChoice,
  validateQuestions,
} from '@/api/coverLetter'
import type { useAiJob } from '@/composables/useAiJob'
import { useDraft } from '@/composables/useDraft'
import { useAuthStore } from '@/stores/auth'
import { coverKeySalt } from '@/utils/aiRequestKey'
import { draftKey } from '@/utils/draft'
import { requirementTerms } from '@/utils/highlightTerms'
import { experienceTitle } from '@/utils/experienceTitle'
import { COVER_LIMIT, useCoverQuestions } from './useCoverQuestions'
import { useSavedCover } from './useSavedCover'
import {
  coverDraftAction,
  coverJobKind,
  coverTryOrder,
  shouldResetCoverInputs,
  type CoverJobKind,
} from '../aiJobEntry'
import type { HelperRef } from '@/types/posting'
import type { CoverFollowUp, CoverQuestionInput } from '@/types/cover'

const BLOCKING_CODES = [
  'EVAL_POSTING_LOCKED',
  'POSTING_REQUIREMENTS_EMPTY',
  'COVER_EXPERIENCE_EMPTY',
]
const EXPERIENCE_CHOICES = 30

/**
 * S-35 자기소개서 작업 화면의 상태. 문항마다의 글·AI 작업은 useCoverQuestions 가 맡는다. 왼쪽은 글 한 장(문항·내 글), 오른쪽은 쓰는 동안 사용할 경험, 첨삭을 받으면 첨삭 카드.
 * 초안(C1)·첨삭(C2) 요청은 버튼을 눌렀을 때만 보낸다(요청 한 번이 하루 AI 한도를 쓴다). 내가 고친 글은 "저장"을 누르면 서버에 남는다(useSavedCover, 12/23).
 * 알림에서 ?aiJobId= 로 들어오면 그 작업을 읽어 초안(COVER_DRAFT)은 글에, 첨삭(COVER_REVIEW)은 형광펜과 카드로, 다시 쓰기(COVER_REWRITE)는 다시 쓴 글을 글 자리에 보여 준다.
 * 작업이 없거나(404) 이 공고의 자소서 작업이 아니면 빈 작업 공간 그대로 둔다. 서버 결과에 있는 문항만 입력 칸에 채운다.
 * 사용할 경험은 화면 선택이다. 일부를 뺐을 때만 요청에 experienceIds 를 실어 보내고 서버가 아직 모르면 무시한다(백엔드 추가 필요).
 */
export function useCoverWorkspace(
  postingId: Ref<string>,
  aiJobId: Ref<string> = ref(''),
  onOpened: (kind: CoverJobKind) => void = () => {},
) {
  const route = useRoute()
  const work = useCoverQuestions()
  const { questions, selected, text, limit, formError, setQuestions } = work
  const choices = ref<HelperRef[]>([])
  const excluded = ref<number[]>([])
  const copied = ref<'' | 'done' | 'failed'>('')

  // 쓰던 문항·글·뺀 경험은 sessionStorage 에 임시저장한다(useDraft). 공고별로 따로 두고, 알림으로 연 작업(aiJobId)이 있으면 쓰지 않는다.
  // 처음 값은 서버에 저장한 글이다(없으면 빈 문항). "저장"에 성공하면 임시저장을 지우고 저장한 글이 새 처음 값이 된다.
  const auth = useAuthStore()
  let serverUpdatedAt: number | undefined
  // question·limit·text 는 문항이 하나이던 때 임시저장한 값에만 있다.
  const draftState = useDraft<{
    question?: string
    limit?: number
    text?: string
    excluded: number[]
    questions?: CoverQuestionInput[]
  }>({
    key: () =>
      auth.user === null || aiJobId.value !== ''
        ? null
        : draftKey('cover', auth.user.id, postingId.value),
    source: () => ({
      excluded: [...excluded.value],
      questions: questions.value.map((q) => ({ ...q })),
    }),
    serverUpdatedAt: () => serverUpdatedAt,
    apply: (value) => {
      const list = value.questions?.length
        ? value.questions
        : [
            {
              question: value.question ?? '',
              limit: value.limit ?? COVER_LIMIT,
              text: value.text ?? '',
            },
          ]
      setQuestions(list)
      excluded.value = [...value.excluded]
    },
    guard: false,
  })

  const saved = useSavedCover({
    postingId: () => postingId.value,
    value: () => ({ questions: questions.value, excluded: excluded.value }),
    // 값의 순서는 source 와 같아야 한다(글자로 비교한다).
    onSaved: ({ questions: list, excluded: ids }) =>
      draftState.rebase({ excluded: ids, questions: list }),
  })
  // 저장한 글을 채우기 전에는 입력 칸을 보이지 않는다(먼저 쓴 글이 늦게 온 저장본에 덮이지 않게).
  const ready = ref(false)
  let enterSeq = 0
  /** 화면에 들어오거나 공고·알림 작업이 바뀌면: 저장한 글을 채우고 임시저장을 시작한다. AI 결과를 연 화면은 저장한 글을 채우지 않는다. */
  async function enter() {
    const seq = ++enterSeq
    serverUpdatedAt = undefined
    if (aiJobId.value !== '') {
      saved.reset()
      ready.value = true
      return
    }
    ready.value = false
    const cover = await saved.load()
    if (seq !== enterSeq) return
    if (cover) {
      setQuestions(cover.questions.map((q) => ({ ...q })))
      excluded.value = [...cover.excluded]
      saved.markClean()
      const updated = Date.parse(cover.updatedAt)
      serverUpdatedAt = Number.isNaN(updated) ? undefined : updated
    }
    draftState.start()
    ready.value = true
  }
  onBeforeUnmount(() => enterSeq++)

  // 알림이 가리킨 작업을 읽는다. 탭이 가리키는 쪽부터 시도하고, 종류가 다르면 다른 쪽으로 읽는다.
  let openSeq = 0
  async function openNotified() {
    const id = aiJobId.value
    if (!id) return
    const seq = ++openSeq
    const target = Number(postingId.value)
    try {
      for (const kind of coverTryOrder(route.query.tab)) {
        const job = work.opened[`${kind}Job`]
        const feature = FEATURES[kind]
        const seen: { kind: CoverJobKind | null } = { kind: null }
        const opened = await job.open(Number(id), feature, { postingId: target }, (data) => {
          seen.kind = coverJobKind(data, target)
          return seen.kind === kind
        })
        if (seq !== openSeq) return
        if (opened) {
          onOpened(kind)
          return
        }
        if (seen.kind === null) return // 다른 feature 이거나 다른 공고의 작업
      }
    } catch (e) {
      if (seq !== openSeq) return
      if (toApiError(e).status !== 404) formError.value = '알림의 AI 결과를 불러오지 못했어요.'
    }
  }

  onMounted(async () => {
    if (aiJobId.value !== '') setQuestions([], true)
    void enter()
    openNotified()
    try {
      const page = await listExperiences({ page: 0, size: EXPERIENCE_CHOICES })
      choices.value = page.content.map((e) => ({ id: e.id, name: experienceTitle(e) }))
    } catch {
      // 경험 목록을 못 받아도 초안은 만들 수 있다(서버가 내 경험 전체를 쓴다). 목록만 비어 있다.
    }
  })

  watch(postingId, () => {
    // 글을 비우기 전에 앞 공고의 임시저장을 마무리하고 멈춘다(start() 는 예약된 저장을 버리고 키만 바꾼다)
    draftState.stop()
    openSeq++
    work.discardJobs()
    setQuestions([], aiJobId.value !== '')
    void enter()
  })
  // 같은 화면에서 다른 알림을 눌러 작업이 바뀌면 이전 작업의 결과와 입력(문항·내 글)을 비운 뒤 새 작업을 읽는다.
  // 알림 결과는 문항이 비었을 때만 채우므로 먼저 비워 두지 않으면 새 결과가 반영되지 않는다.
  // 알림 쿼리가 사라지면(일반 진입) 작업 결과를 비우고 저장한 글을 연다. 저장한 글이 없으면 같은 공고라서 입력은 둔다.
  watch(aiJobId, (next, previous) => {
    // useDraft 는 키를 start() 때만 정해 두므로 알림 결과로 입력이 바뀌기 전에 일반 임시저장을 마무리하고 멈춘다.
    // 알림이 사라지면 키를 다시 정해 일반 임시저장을 이어 간다.
    const action = coverDraftAction(previous, next)
    if (action === 'stop') draftState.stop()
    openSeq++
    work.discardJobs()
    if (shouldResetCoverInputs(previous, next)) {
      setQuestions([], true)
      copied.value = ''
    }
    void enter()
    openNotified()
  })

  const draft = work.draftAnswer
  const hasUngrounded = computed(() => draft.value?.paragraphs.some((p) => !p.grounded) ?? false)
  // 경험 기록에 없는데 초안에 쓴 공고 기술 이름(문단 순서, 중복 없이). 근거 안내 문구 옆에 보인다.
  const unsupportedSkills = computed(() => [
    ...new Set(draft.value?.paragraphs.flatMap((p) => p.unsupportedSkills) ?? []),
  ])
  // 굵게 할 이름: AI 가 문단에 연결한 요구 역량과 첨삭이 짚은 빠진 역량(화면이 이미 가진 값만 쓴다).
  const resultTerms = computed(() =>
    requirementTerms([
      ...(draft.value?.paragraphs.flatMap((p) => p.requirements) ?? []),
      ...(work.review.value?.missing ?? []),
    ]),
  )
  const claims = computed(() => work.reviewAnswer.value?.claims ?? [])
  const suggestions = computed(() => work.reviewAnswer.value?.suggestions ?? [])
  const missing = computed(() => work.review.value?.missing ?? [])
  const isReviewed = computed(() => work.reviewJob.value.status.value === 'succeeded')

  // 첨삭 카드에서 글을 고칠 때 쓴다(useCoverReviewFlow). text 와 달리 첨삭 결과를 지우지 않아 제안을 이어서 적용할 수 있다.
  function setTextKeepReview(value: string) {
    const input = questions.value[selected.value]
    if (input) input.text = value
    formError.value = ''
  }

  function toggleExperience(id: number) {
    excluded.value = excluded.value.includes(id)
      ? excluded.value.filter((x) => x !== id)
      : [...excluded.value, id]
  }

  // 지금 보고 있는 문항 하나만 요청한다. 다른 문항이 비어 있어도 막지 않는다(12/23).
  function start(review: boolean, fresh: boolean) {
    const index = selected.value
    const input = questions.value.slice(index, index + 1)
    if (!work.question.value.trim()) {
      formError.value = `문항 ${index + 1}의 질문을 입력해 주세요.`
      return
    }
    const kept = choices.value.map((c) => c.id).filter((id) => !excluded.value.includes(id))
    formError.value = (
      validateQuestions(input, review) ||
      validateExperienceChoice(choices.value.length, kept.length, review)
    ).replace(/^1번 문항/, `${index + 1}번 문항`)
    if (formError.value) return
    if (
      !review &&
      text.value.trim() &&
      !window.confirm('초안을 만들면 이 문항에 작성한 글이 새 초안으로 바뀝니다. 계속할까요?')
    )
      return
    const body = toRequestQuestions(input, review)
    const feature = review ? FEATURES.review : FEATURES.draft
    const picked = excluded.value.length ? { experienceIds: kept } : {}
    const salt = coverKeySalt(excluded.value, fresh, Date.now())
    work
      .ownJob(review ? 'review' : 'draft')
      .start(
        feature,
        { postingId: Number(postingId.value), questions: body, ...picked },
        { idempotencyKey: requestKey(feature, postingId.value, body, salt) },
      )
  }

  /** 보완 질문에 답한 내용을 넣어 지금 문항의 글을 다시 써 달라고 한다. 글은 바꾸지 않고 결과만 받는다. */
  function requestRewrite(answers: CoverFollowUp[]) {
    formError.value = validateQuestions([questions.value[selected.value]!], true)
    if (formError.value || answers.length === 0) return
    const body = toRequestQuestions([questions.value[selected.value]!], true).map((q) => ({
      ...q,
      answers,
    }))
    const kept = choices.value.map((c) => c.id).filter((id) => !excluded.value.includes(id))
    const picked = excluded.value.length ? { experienceIds: kept } : {}
    // 같은 답으로 다시 눌러도 새 글을 받을 수 있게 매번 새 키로 요청한다.
    const salt = coverKeySalt(excluded.value, true, Date.now())
    work
      .ownJob('rewrite')
      .start(
        FEATURES.rewrite,
        { postingId: Number(postingId.value), questions: body, ...picked },
        { idempotencyKey: requestKey(FEATURES.rewrite, postingId.value, body, salt) },
      )
  }

  type CoverJob = ReturnType<typeof useAiJob>
  function blockingOf(job: Pick<CoverJob, 'status' | 'error'>): string {
    const err = job.error.value
    return job.status.value === 'failed' && err && BLOCKING_CODES.includes(err.code)
      ? coverErrorMessage(err)
      : ''
  }
  const statusError = (job: Pick<CoverJob, 'error'>) =>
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
    questions,
    cells: work.cells,
    selected,
    addQuestion: work.addQuestion,
    removeQuestion: work.removeQuestion,
    question: work.question,
    limit,
    text,
    formError,
    choices,
    excluded,
    copied,
    draftRestored: draftState.restored,
    discardDraft: draftState.discard,
    draftSavedAt: draftState.lastSavedAt,
    draftJob: work.draftJob,
    reviewJob: work.reviewJob,
    rewriteJob: work.rewriteJob,
    rewriteAnswer: work.rewriteAnswer,
    requestRewrite,
    reviewKey: work.reviewKey,
    reviewAnswer: work.reviewAnswer,
    isBusy: work.isBusy,
    draft,
    claims,
    suggestions,
    missing,
    isReviewed,
    saved,
    ready,
    setTextKeepReview,
    resultTerms,
    hasUngrounded,
    unsupportedSkills,
    toggleExperience,
    requestDraft: (fresh = false) => start(false, fresh),
    requestReview: (fresh = false) => start(true, fresh),
    blockingOf,
    statusError,
    copy,
  }
}
