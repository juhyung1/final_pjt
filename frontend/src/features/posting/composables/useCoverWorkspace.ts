import { computed, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { useRoute } from 'vue-router'
import { listExperiences } from '@/api/experiences'
import { toApiError } from '@/api/http'
import {
  coverErrorMessage,
  draftAnswerText,
  MAX_QUESTIONS,
  FEATURES,
  normalizeCoverDraft,
  normalizeCoverReview,
  recoverReviewText,
  requestKey,
  toRequestQuestions,
  validateExperienceChoice,
  validateQuestions,
} from '@/api/coverLetter'
import { useAiJob } from '@/composables/useAiJob'
import { useDraft } from '@/composables/useDraft'
import { useAuthStore } from '@/stores/auth'
import { coverKeySalt } from '@/utils/aiRequestKey'
import { draftKey } from '@/utils/draft'
import { requirementTerms } from '@/utils/highlightTerms'
import { experienceTitle } from '@/utils/experienceTitle'
import { mayReplaceQuestions } from '../coverQuestionSafety'
import { useSavedCover } from './useSavedCover'
import {
  coverDraftAction,
  coverJobKind,
  coverResultLimit,
  coverResultQuestion,
  coverResultQuestions,
  coverTryOrder,
  shouldResetCoverInputs,
  type CoverJobKind,
} from '../aiJobEntry'
import type { HelperRef } from '@/types/posting'
import type { CoverQuestionInput, RawCoverDraft, RawCoverReview } from '@/types/cover'

/** S-35(Figma 프레임 이름은 S-32)는 문항 하나·글자 수 1000자가 기본이다. 알림으로 연 작업 결과에 제한이 있으면 그 값을 쓴다(서버는 문항 1~3개·100~2000자를 받는다). */
export const COVER_LIMIT = 1000
const BLOCKING_CODES = [
  'EVAL_POSTING_LOCKED',
  'POSTING_REQUIREMENTS_EMPTY',
  'COVER_EXPERIENCE_EMPTY',
]
const EXPERIENCE_CHOICES = 30

/**
 * S-35 자기소개서 작업 화면의 상태(문항 하나). 왼쪽 입력(문항·사용할 경험) → 가운데 초안/내 글(편집 가능) → 오른쪽 첨삭.
 * 초안(C1)·첨삭(C2) 요청은 버튼을 눌렀을 때만 보낸다(요청 한 번이 하루 AI 한도를 쓴다). 내가 고친 글은 "저장"을 누르면 서버에 남는다(useSavedCover, 12/23).
 * 알림에서 ?aiJobId= 로 들어오면 그 작업을 읽어 초안(COVER_DRAFT)은 초안 칸에, 첨삭(COVER_REVIEW)은 첨삭 칸에 보여 준다.
 * 작업이 없거나(404) 이 공고의 자소서 작업이 아니면 빈 작업 공간 그대로 둔다. 서버 결과에 있는 문항만 입력 칸에 채운다.
 * 사용할 경험은 화면 선택이다. 일부를 뺐을 때만 요청에 experienceIds 를 실어 보내고 서버가 아직 모르면 무시한다(백엔드 추가 필요).
 */
export function useCoverWorkspace(
  postingId: Ref<string>,
  aiJobId: Ref<string> = ref(''),
  onOpened: (kind: CoverJobKind) => void = () => {},
) {
  const route = useRoute()
  const questions = ref<CoverQuestionInput[]>([{ question: '', limit: COVER_LIMIT, text: '' }])
  const selected = ref(0)
  const question = computed({
    get: () => questions.value[selected.value]?.question ?? '',
    set: (v: string) => {
      questions.value[selected.value]!.question = v
      if (reviewJob.status.value === 'succeeded') reviewJob.discard()
    },
  })
  const limit = computed({
    get: () => Number(questions.value[selected.value]?.limit ?? COVER_LIMIT),
    set: (v: number) => {
      questions.value[selected.value]!.limit = v
    },
  })
  const text = computed({
    get: () => questions.value[selected.value]?.text ?? '',
    set: (v: string) => {
      questions.value[selected.value]!.text = v
      if (reviewJob.status.value === 'succeeded') reviewJob.discard()
    },
  })
  const formError = ref('')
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
      questions.value = value.questions?.length
        ? value.questions.slice(0, MAX_QUESTIONS)
        : [
            {
              question: value.question ?? '',
              limit: value.limit ?? COVER_LIMIT,
              text: value.text ?? '',
            },
          ]
      selected.value = 0
      excluded.value = [...value.excluded]
    },
    guard: false,
  })

  const saved = useSavedCover({
    postingId: () => postingId.value,
    value: () => ({ questions: questions.value, excluded: excluded.value }),
    onSaved: ({ questions: list, excluded: ids }) => {
      draftState.markSubmitted()
      draftState.start({ excluded: ids, questions: list })
    },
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
      questions.value = cover.questions.map((q) => ({ ...q }))
      selected.value = 0
      excluded.value = [...cover.excluded]
      saved.markClean()
      const updated = Date.parse(cover.updatedAt)
      serverUpdatedAt = Number.isNaN(updated) ? undefined : updated
    }
    draftState.start()
    ready.value = true
  }
  onBeforeUnmount(() => enterSeq++)

  const draftJob = useAiJob<RawCoverDraft>()
  const reviewJob = useAiJob<RawCoverReview>()
  const draftBusy = computed(() => ['pending', 'running'].includes(draftJob.status.value))
  const reviewBusy = computed(() => ['pending', 'running'].includes(reviewJob.status.value))
  let draftInputSnapshot: string | null = null

  // 알림이 가리킨 작업을 읽는다. 탭이 가리키는 쪽부터 시도하고, 종류가 다르면 다른 쪽으로 읽는다.
  let openSeq = 0
  async function openNotified() {
    const id = aiJobId.value
    if (!id) return
    const seq = ++openSeq
    const target = Number(postingId.value)
    try {
      for (const kind of coverTryOrder(route.query.tab)) {
        const job = kind === 'review' ? reviewJob : draftJob
        const feature = kind === 'review' ? FEATURES.review : FEATURES.draft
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
    void enter()
    openNotified()
    try {
      const page = await listExperiences({ page: 0, size: EXPERIENCE_CHOICES })
      choices.value = page.content.map((e) => ({ id: e.id, name: experienceTitle(e) }))
    } catch {
      // 경험 목록을 못 받아도 초안은 만들 수 있다(서버가 내 경험 전체를 쓴다). 칩만 비어 있다.
    }
  })

  watch(postingId, () => {
    // 글을 비우기 전에 앞 공고의 임시저장을 마무리하고 멈춘다(start() 는 예약된 저장을 버리고 키만 바꾼다)
    draftState.stop()
    openSeq++
    draftJob.discard()
    reviewJob.discard()
    draftInputSnapshot = null
    questions.value = [{ question: '', limit: COVER_LIMIT, text: '' }]
    selected.value = 0
    void enter()
  })
  // 같은 화면에서 다른 알림을 눌러 작업이 바뀌면 이전 작업의 결과와 입력(문항·내 글)을 비운 뒤 새 작업을 읽는다.
  // 결과 watcher 는 문항이 비었을 때만 채우므로 먼저 비워 두지 않으면 새 결과가 이전 문항 아래 붙는다.
  // 알림 쿼리가 사라지면(일반 진입) 작업 결과를 비우고 저장한 글을 연다. 저장한 글이 없으면 같은 공고라서 입력은 둔다.
  watch(aiJobId, (next, previous) => {
    // useDraft 는 키를 start() 때만 정해 두므로 알림 결과로 입력이 바뀌기 전에 일반 임시저장을 마무리하고 멈춘다.
    // 알림이 사라지면 키를 다시 정해 일반 임시저장을 이어 간다.
    const action = coverDraftAction(previous, next)
    if (action === 'stop') draftState.stop()
    openSeq++
    draftJob.discard()
    reviewJob.discard()
    draftInputSnapshot = null
    if (shouldResetCoverInputs(previous, next)) {
      questions.value = [{ question: '', limit: COVER_LIMIT, text: '' }]
      selected.value = 0
      formError.value = ''
      copied.value = ''
    }
    void enter()
    openNotified()
  })

  const draft = computed(() =>
    draftJob.status.value === 'succeeded' ? normalizeCoverDraft(draftJob.result.value) : null,
  )
  const review = computed(() =>
    reviewJob.status.value === 'succeeded' ? normalizeCoverReview(reviewJob.result.value) : null,
  )
  // 초안이 새로 오면 가운데 글을 그 글로 바꾼다(내가 고치고 있던 글은 새 초안으로 덮인다).
  // 앞 글에 받은 첨삭(건수·지적 카드)은 새 글에 대한 확인이 아니므로 함께 비운다.
  watch(draft, (value) => {
    if (value?.answers.length) {
      if (!mayReplaceQuestions(draftInputSnapshot, questions.value)) {
        formError.value =
          '초안을 기다리는 동안 입력이 바뀌어 기존 글을 유지했어요. 새 초안은 반영하지 않았어요.'
        draftInputSnapshot = null
        return
      }
      draftInputSnapshot = null
      reviewJob.discard()
      questions.value = value.answers.map((answer) => ({
        question: answer.question,
        limit: answer.limit || COVER_LIMIT,
        text: draftAnswerText(answer),
      }))
      selected.value = 0
    }
  })
  // 알림으로 연 작업이 끝나면 결과에 담긴 문항과 글자 수 제한을 입력 칸에 채운다(결과에 제한이 없으면 기본값).
  // 직접 요청할 때는 문항이 이미 있어서 건드리지 않는다.
  watch(
    () => draftJob.result.value ?? reviewJob.result.value,
    (result) => {
      // 결과가 비워질 때(문항 바꿈·다시 받기)는 쓰던 글을 건드리지 않는다.
      if (!result) return
      if (questions.value.some((q) => q.question.trim())) return
      const answers = coverResultQuestions(result, COVER_LIMIT)
      questions.value = answers.length
        ? answers
        : [
            {
              question: coverResultQuestion(result),
              limit: coverResultLimit(result) ?? COVER_LIMIT,
              text: '',
            },
          ]
      selected.value = 0
    },
  )
  const hasUngrounded = computed(
    () => draft.value?.answers[selected.value]?.paragraphs.some((p) => !p.grounded) ?? false,
  )
  // 경험 기록에 없는데 초안에 쓴 공고 기술 이름(문단 순서, 중복 없이). 근거 안내 문구 옆에 보인다.
  const unsupportedSkills = computed(() => [
    ...new Set(
      draft.value?.answers[selected.value]?.paragraphs.flatMap((p) => p.unsupportedSkills) ?? [],
    ),
  ])
  // 굵게 할 이름: AI 가 문단에 연결한 요구 역량과 첨삭이 짚은 빠진 역량(화면이 이미 가진 값만 쓴다).
  const resultTerms = computed(() =>
    requirementTerms([
      ...(draft.value?.answers.flatMap((a) => a.paragraphs.flatMap((p) => p.requirements)) ?? []),
      ...(review.value?.missing ?? []),
    ]),
  )
  const claims = computed(() => review.value?.answers[selected.value]?.claims ?? [])
  const suggestions = computed(() => review.value?.answers[selected.value]?.suggestions ?? [])

  function addQuestion() {
    if (questions.value.length >= MAX_QUESTIONS) return
    reviewJob.discard()
    questions.value.push({ question: '', limit: COVER_LIMIT, text: '' })
    selected.value = questions.value.length - 1
  }

  // 지우기 전에 묻는 일은 화면(CoverLetterView 의 BaseConfirm)이 맡는다.
  function removeQuestion(index: number) {
    if (questions.value.length <= 1 || !questions.value[index]) return
    questions.value.splice(index, 1)
    if (selected.value > index) selected.value--
    selected.value = Math.min(selected.value, questions.value.length - 1)
    draftJob.discard()
    reviewJob.discard()
  }

  watch(review, (value) => {
    if (!aiJobId.value || !value) return
    // text setter는 결과를 지우므로(편집 무효화) 알림으로 연 결과가 사라지지 않게 입력 칸에 직접 넣는다.
    // 문항마다 저장된 원문을 같은 순서의 입력 칸에 복원한다.
    value.answers.forEach((answer, i) => {
      const input = questions.value[i]
      if (!input) return
      input.text = recoverReviewText(input.text, input.question, answer.question, answer.text)
    })
  })

  // 첨삭 3단계 흐름이 글을 고칠 때 쓴다. text setter 와 달리 첨삭 결과를 지우지 않아 제안을 이어서 적용할 수 있다.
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

  function start(review: boolean, fresh: boolean) {
    const input = questions.value
    // 여러 문항 중 질문이 빈 문항을 찾아 그 번호를 알려 주고 그 문항 탭으로 옮긴다(엉뚱한 문항의 안내가 뜨지 않게).
    const emptyAt = input.findIndex((q) => !q.question.trim())
    if (emptyAt >= 0) {
      selected.value = emptyAt
      formError.value = `문항 ${emptyAt + 1}의 질문을 입력하거나 그 문항을 삭제해 주세요.`
      return
    }
    const kept = choices.value.map((c) => c.id).filter((id) => !excluded.value.includes(id))
    formError.value =
      validateQuestions(input, review) ||
      validateExperienceChoice(choices.value.length, kept.length, review)
    if (formError.value) {
      // "N번 문항…" 안내는 그 문항 탭으로 옮겨 입력칸에서 바로 고치게 한다.
      const at = /^(\d+)번 문항/.exec(formError.value)
      if (at) selected.value = Math.min(Number(at[1]) - 1, questions.value.length - 1)
      return
    }
    if (
      !review &&
      input.some((q) => q.text.trim()) &&
      !window.confirm('초안을 만들면 모든 문항의 작성한 글이 새 초안으로 바뀝니다. 계속할까요?')
    )
      return
    const body = toRequestQuestions(input, review)
    const feature = review ? FEATURES.review : FEATURES.draft
    const job = review ? reviewJob : draftJob
    const picked = excluded.value.length ? { experienceIds: kept } : {}
    const salt = coverKeySalt(excluded.value, fresh, Date.now())
    if (!review) draftInputSnapshot = JSON.stringify(questions.value)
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
    questions,
    selected,
    addQuestion,
    removeQuestion,
    question,
    limit,
    text,
    formError,
    choices,
    excluded,
    copied,
    draftRestored: draftState.restored,
    discardDraft: draftState.discard,
    draftSavedAt: draftState.lastSavedAt,
    draftJob,
    reviewJob,
    draftBusy,
    reviewBusy,
    draft,
    claims,
    suggestions,
    review,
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
