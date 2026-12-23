import { computed, ref, watch } from 'vue'
import {
  draftAnswerText,
  MAX_QUESTIONS,
  normalizeCoverDraft,
  normalizeCoverReview,
  normalizeCoverRewrite,
  recoverReviewText,
} from '@/api/coverLetter'
import { useAiJob } from '@/composables/useAiJob'
import type {
  CoverQuestionInput,
  RawCoverDraft,
  RawCoverReview,
  RawCoverRewrite,
} from '@/types/cover'
import { coverResultQuestions, type CoverJobKind } from '../aiJobEntry'
import { mayReplaceQuestions } from '../coverQuestionSafety'

/** 문항의 기본 글자 수 제한. 알림으로 연 작업 결과에 제한이 있으면 그 값을 쓴다(서버는 100~2000자를 받는다). */
export const COVER_LIMIT = 1000

/** 문항 하나에 딸린 화면 상태. 문항의 글(questions)과 같은 순서로 둔다. */
interface Cell {
  id: number
  /** 이 문항이 쓰는 AI 작업 칸 번호 */
  slot: number
  /** 알림으로 연 결과에서 이 문항의 차례. null 이면 이 문항에서 직접 요청한 작업을 본다 */
  draftFrom: number | null
  reviewFrom: number | null
  rewriteFrom: number | null
  /** 첨삭 결과를 받은 횟수. 첨삭 단계 기록을 결과마다 새로 시작하는 데 쓴다 */
  reviewNo: number
  error: string
}

const blank = (): CoverQuestionInput => ({ question: '', limit: COVER_LIMIT, text: '' })
const createJobs = () => ({
  draftJob: useAiJob<RawCoverDraft>(),
  reviewJob: useAiJob<RawCoverReview>(),
  rewriteJob: useAiJob<RawCoverRewrite>(),
})

/**
 * 자소서 문항들(1~3개)과 문항마다의 AI 작업(12/23 사용자 결정: 문항은 하나하나 따로 본다).
 * 초안·첨삭은 문항 하나씩 요청하고 결과·안내·첨삭 단계도 그 문항에만 남는다. 한 문항이 만들어지는 동안 다른 문항을 쓸 수 있다.
 * 알림으로 연 작업(opened)은 예전에 여러 문항을 묶어 만든 결과일 수 있어 따로 두고, 문항마다 자기 차례의 답을 본다.
 */
export function useCoverQuestions() {
  const own = Array.from({ length: MAX_QUESTIONS }, createJobs)
  const opened = createJobs()
  /** 초안을 요청할 때의 문항. 기다리는 동안 바뀌었으면 늦게 온 초안으로 덮지 않는다 */
  const snapshots: (string | null)[] = own.map(() => null)

  let nextId = 1
  const createCell = (slot: number, from: number | null = null): Cell => ({
    id: nextId++,
    slot,
    draftFrom: from,
    reviewFrom: from,
    rewriteFrom: from,
    reviewNo: 0,
    error: '',
  })
  const questions = ref<CoverQuestionInput[]>([blank()])
  const cells = ref<Cell[]>([createCell(0)])
  const selected = ref(0)
  const cell = computed(() => cells.value[selected.value]!)

  function discardOwn(slot: number) {
    own[slot]!.draftJob.discard()
    own[slot]!.reviewJob.discard()
    own[slot]!.rewriteJob.discard()
    snapshots[slot] = null
  }
  /** 문항을 통째로 바꾼다(저장한 글·임시저장·알림 결과). linked 면 알림으로 연 작업을 문항 순서대로 잇는다. */
  function setQuestions(list: CoverQuestionInput[], linked = false) {
    own.forEach((_, slot) => discardOwn(slot))
    questions.value = list.length ? list.slice(0, MAX_QUESTIONS) : [blank()]
    cells.value = questions.value.map((_, i) => createCell(i, linked ? i : null))
    selected.value = 0
  }
  /** AI 작업만 버리고 문항과 글은 둔다. */
  function discardJobs() {
    opened.draftJob.discard()
    opened.reviewJob.discard()
    opened.rewriteJob.discard()
    own.forEach((_, slot) => discardOwn(slot))
    cells.value = cells.value.map((c) => createCell(c.slot))
  }

  const draftJobOf = (c: Cell) => (c.draftFrom === null ? own[c.slot]!.draftJob : opened.draftJob)
  const reviewJobOf = (c: Cell) =>
    c.reviewFrom === null ? own[c.slot]!.reviewJob : opened.reviewJob
  const rewriteJobOf = (c: Cell) =>
    c.rewriteFrom === null ? own[c.slot]!.rewriteJob : opened.rewriteJob
  const isRunning = (job: { status: { value: string } }) =>
    ['pending', 'running'].includes(job.status.value)
  const isBusy = (index: number) => {
    const c = cells.value[index]
    return c !== undefined && [draftJobOf(c), reviewJobOf(c), rewriteJobOf(c)].some(isRunning)
  }

  // --- 지금 문항 ---
  const draftJob = computed(() => draftJobOf(cell.value))
  const reviewJob = computed(() => reviewJobOf(cell.value))
  /** 보완 답변을 반영한 다시 쓰기. 첨삭 결과에 딸린 작업이라 첨삭을 비우거나 새로 받으면 함께 버린다 */
  const rewriteJob = computed(() => rewriteJobOf(cell.value))
  /** 알림으로 연 다시 쓰기는 글 칸을 바로 채우므로 여기서는 이 화면에서 요청한 것만 준다 */
  const rewriteAnswer = computed(() =>
    cell.value.rewriteFrom === null && rewriteJob.value.status.value === 'succeeded'
      ? normalizeCoverRewrite(rewriteJob.value.result.value)
      : null,
  )
  const draftAnswer = computed(() => {
    const job = draftJob.value
    if (job.status.value !== 'succeeded') return null
    return normalizeCoverDraft(job.result.value).answers[cell.value.draftFrom ?? 0] ?? null
  })
  const review = computed(() =>
    reviewJob.value.status.value === 'succeeded'
      ? normalizeCoverReview(reviewJob.value.result.value)
      : null,
  )
  const reviewAnswer = computed(() => review.value?.answers[cell.value.reviewFrom ?? 0] ?? null)
  /** 첨삭 단계 기록의 열쇠: 문항마다, 새 첨삭 결과마다 다르다. */
  const reviewKey = computed(() => `${cell.value.id}-${cell.value.reviewNo}`)

  /** 앞 글에 받은 첨삭(건수·지적 카드)은 바뀐 글에 대한 확인이 아니라서 그 문항의 첨삭만 비운다. */
  function clearReview(c: Cell) {
    c.rewriteFrom = null
    own[c.slot]!.rewriteJob.discard()
    if (c.reviewFrom !== null) c.reviewFrom = null
    else own[c.slot]!.reviewJob.discard()
  }
  function edit(patch: Partial<CoverQuestionInput>) {
    Object.assign(questions.value[selected.value]!, patch)
    if (reviewJob.value.status.value === 'succeeded') clearReview(cell.value)
  }
  const question = computed({
    get: () => questions.value[selected.value]?.question ?? '',
    set: (v: string) => edit({ question: v }),
  })
  const text = computed({
    get: () => questions.value[selected.value]?.text ?? '',
    set: (v: string) => edit({ text: v }),
  })
  const limit = computed(() => Number(questions.value[selected.value]?.limit ?? COVER_LIMIT))
  const formError = computed({
    get: () => cell.value.error,
    set: (v: string) => {
      cell.value.error = v
    },
  })

  /** 지금 문항이 직접 요청할 작업. 알림으로 연 결과에서 벗어나 자기 작업을 쓴다. */
  function ownJob(kind: CoverJobKind) {
    const c = cell.value
    c.rewriteFrom = null
    if (kind === 'rewrite') return own[c.slot]!.rewriteJob
    if (kind === 'review') {
      c.reviewFrom = null
      own[c.slot]!.rewriteJob.discard()
      return own[c.slot]!.reviewJob
    }
    c.draftFrom = null
    snapshots[c.slot] = JSON.stringify([questions.value[selected.value]])
    return own[c.slot]!.draftJob
  }

  // --- 문항마다 온 결과 ---
  own.forEach((jobs, slot) => {
    watch(jobs.draftJob.result, (result) => {
      const index = cells.value.findIndex((c) => c.slot === slot)
      const answer = result ? normalizeCoverDraft(result).answers[0] : undefined
      const c = cells.value[index]
      const input = questions.value[index]
      if (!answer || !c || !input) return
      const mayReplace = mayReplaceQuestions(snapshots[slot] ?? null, [input])
      snapshots[slot] = null
      if (!mayReplace) {
        c.error =
          '초안을 기다리는 동안 입력이 바뀌어 기존 글을 유지했어요. 새 초안은 반영하지 않았어요.'
        return
      }
      clearReview(c)
      input.text = draftAnswerText(answer)
    })
    watch(jobs.reviewJob.result, (result) => {
      const c = cells.value.find((item) => item.slot === slot)
      if (result && c) c.reviewNo++
    })
  })

  // 알림으로 연 작업이 끝나면 결과에 담긴 문항·글자 수 제한·글을 순서대로 채운다. 그 사이 쓴 글이 있으면 덮지 않는다.
  function fillOpened(list: CoverQuestionInput[]) {
    if (list.length === 0) return
    if (mayReplaceQuestions(null, questions.value)) {
      setQuestions(list, true)
      return
    }
    for (const c of cells.value) c.draftFrom = c.reviewFrom = c.rewriteFrom = null
    formError.value = '쓰고 있는 글이 있어 알림의 AI 결과를 반영하지 않았어요.'
  }
  watch(opened.draftJob.result, (result) => {
    if (!result) return
    const answers = normalizeCoverDraft(result).answers
    fillOpened(
      coverResultQuestions(result, COVER_LIMIT).map((q, i) => ({
        ...q,
        text: answers[i] ? draftAnswerText(answers[i]) : '',
      })),
    )
  })
  watch(opened.reviewJob.result, (result) => {
    if (!result) return
    const answers = normalizeCoverReview(result).answers
    fillOpened(
      coverResultQuestions(result, COVER_LIMIT).map((q, i) => ({
        ...q,
        text: recoverReviewText('', q.question, answers[i]?.question ?? '', answers[i]?.text ?? ''),
      })),
    )
  })

  // 다시 쓰기 알림은 다시 쓴 글을 입력 칸에 채운다(초안 알림과 같다).
  watch(opened.rewriteJob.result, (result) => {
    if (!result) return
    fillOpened(
      coverResultQuestions(result, COVER_LIMIT).map((q, i) => ({
        ...q,
        text: normalizeCoverRewrite(result, i)?.text ?? '',
      })),
    )
  })

  function addQuestion() {
    if (questions.value.length >= MAX_QUESTIONS) return
    const slot = own.findIndex((_, i) => !cells.value.some((c) => c.slot === i))
    questions.value.push(blank())
    cells.value.push(createCell(slot))
    selected.value = questions.value.length - 1
  }

  // 지우기 전에 묻는 일은 화면(CoverLetterView 의 BaseConfirm)이 맡는다. 다른 문항의 결과는 그대로 둔다.
  function removeQuestion(index: number) {
    const removed = cells.value[index]
    if (questions.value.length <= 1 || !removed) return
    discardOwn(removed.slot)
    questions.value.splice(index, 1)
    cells.value.splice(index, 1)
    if (selected.value > index) selected.value--
    selected.value = Math.min(selected.value, questions.value.length - 1)
  }

  return {
    questions,
    cells,
    selected,
    question,
    text,
    limit,
    formError,
    opened,
    draftJob,
    reviewJob,
    rewriteJob,
    rewriteAnswer,
    draftAnswer,
    review,
    reviewAnswer,
    reviewKey,
    isBusy,
    ownJob,
    setQuestions,
    discardJobs,
    addQuestion,
    removeQuestion,
  }
}
