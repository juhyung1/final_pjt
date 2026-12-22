import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { decideSkillTag, getSkillTags } from '@/api/skillTags'
import { toApiError } from '@/api/http'
import { useAiJob } from '@/composables/useAiJob'
import { useAuthStore } from '@/stores/auth'
import {
  aiJobIdFromQuery,
  queryWithAiJobId,
  queryWithoutAiJobId,
  shouldOpenAiJob,
} from '@/utils/aiJobQuery'
import {
  clearTextSkillJob,
  loadTextSkillJob,
  loadTextSkillResult,
  reconcileConfirmed,
  saveTextSkillJob,
  saveTextSkillResult,
  textSkillJobKey,
} from '@/utils/textSkillJobStore'
import { skillTagDecideMessage, toSkillTagView, toRestoredSkillTagView } from '../skillTagRules'
import type { CompetencyLevel } from '@/types/experience'
import type { AiSuggestion } from '../types/ai'

/** 저장 전 글로 받은 추천 결과(SKILL_TAG, experienceText). */
interface TextSkillTagResult {
  suggestions: {
    competencyId: number
    competencyName: string
    level: CompetencyLevel
    reason: string
  }[]
}

/** 저장 전 추천에 보낼 입력. 종류는 비어 있을 수 있다. */
export interface SkillDraft {
  type: string
  text: string
}

export const MIN_DRAFT_CHARS = 10
export const MAX_DRAFT_CHARS = 3000
export const DRAFT_TOO_SHORT = '한 일을 조금 더 써 주세요. 글이 너무 짧으면 추천하기 어려워요.'
export const DRAFT_TOO_LONG = '내용이 너무 길어요. 3000자 안으로 줄여 주세요.'

/**
 * S-07 "AI 역량 추천 받기"(B1, ai_job SKILL_TAG). 저장된 경험(experienceId)을 서버가 읽어 추천을 만든다.
 * 흐름: POST /ai-jobs 로 작업을 접수(useAiJob 이 2초 간격 폴링) → 성공하면 GET /experiences/{id}/skill-tags 로 추천을 읽고
 * → ✓확정·✕제외를 누르면 PATCH 로 서버에 바로 알린다(확정은 서버가 경험에 태그를 붙이고, onConfirmed 로 폼 태그에도 같이 반영한다).
 * 서버는 한 번 정한 결정을 되돌리지 못한다(409 SUGGESTION_ALREADY_DECIDED). 그래서 "되돌리기"·"확정 취소"는 없고,
 * 확정한 태그를 빼려면 태그 줄에서 빼고 폼을 저장한다(release 가 칩을 거둔다).
 * 추천을 받은 뒤 경험이 고쳐지면 서버가 stale 로 알리고 수락은 409 SUGGESTION_STALE 이라, 문구를 보여 주고 추천을 다시 읽는다.
 * 수정 화면을 열 때도 한 번 읽어서, 정하지 못한 추천이 남아 있으면 "추천 받기"를 누르지 않아도 칩으로 보여 준다(알림으로 들어온 경우).
 * 그 사이 기록이 고쳐졌으면 안내 문구와 잠긴 칩으로 보여 준다.
 * 저장 전(새 기록)에는 경험 id 가 없어서 지금 입력칸의 종류·제목·한 일(draft)을 experienceText 로 보낸다(같은 SKILL_TAG, 하루 한도 1회).
 * 이때 추천은 서버에 저장되지 않고 작업 결과로만 와서, ✓·✕ 는 화면에서만 정하고 확정한 태그는 폼에 넣어 기록을 저장할 때 붙는다.
 * 서버가 작업을 접수하면 주소에 ?aiJobId= 를 남겨서, 기다리는 중 새로고침해도 같은 작업을 GET 으로 이어서 기다린다(새 작업·한도 소모 없음).
 * 작업이 끝나면(성공·실패) 주소에서 지운다: 알림은 이 화면을 쿼리 없이 열고 결과는 저장된 추천으로 복원하기 때문이다.
 * 없는(404)·남의(403)·다른 기능의 작업이면 지우고 처음 상태로 돌아간다.
 * 네트워크 오류·5xx 처럼 잠깐 못 읽은 것이면 주소의 id 를 남긴다(작업은 서버에서 아직 돌고 있을 수 있다). 안내를 보이고,
 * "AI 역량 추천 받기"를 다시 누르면 새 작업을 만들지 않고 그 작업을 다시 읽는다. 읽는 동안은 새 요청을 막는다.
 */
export function useAiCompetencySuggestions(
  experienceId: () => number | null,
  isSelected: (competencyId: number) => boolean,
  onConfirmed: (item: AiSuggestion) => void,
  draft: () => SkillDraft = () => ({ type: '', text: '' }),
) {
  const route = useRoute()
  const router = useRouter()
  const job = useAiJob<TextSkillTagResult>()
  const auth = useAuthStore()
  // 지금 화면의 글(사용자·종류·본문)을 가르는 키.
  const currentKey = () => textSkillJobKey(draft().type, draft().text, auth.user?.id ?? null)
  // (Codex PR #655 P2) 작업을 보낸 시점의 글 키. 결과가 늦게 와도 보낸 글 기준으로 저장해, 그 사이 고친 글에 붙지 않게 한다.
  let submittedKey: string | null = null
  const items = ref<AiSuggestion[]>([])
  const isStale = ref(false)
  const isLoadingList = ref(false)
  const isDeciding = ref(false)
  const error = ref('')
  const requested = ref(false)
  // 주소의 작업을 읽는 중(GET 이 돌아오기 전). 이 동안은 상태가 idle 이라 막지 않으면 "추천 받기"가 새 작업을 만든다.
  const isOpening = ref(false)
  // 잠깐의 오류로 못 읽은 주소의 작업 id. 있으면 "추천 받기"가 새 작업 대신 이 작업을 다시 읽는다.
  let unreadSavedId: string | null = null
  let loadSeq = 0
  let openSeq = 0

  const isBusy = computed(
    () =>
      ['pending', 'running'].includes(job.status.value) || isLoadingList.value || isOpening.value,
  )
  const confirmedIds = computed(
    () => new Set(items.value.filter((i) => i.state === 'confirmed').map((i) => i.competency.id)),
  )
  const confirmedCount = computed(() => confirmedIds.value.size)
  const excludedCount = computed(() => items.value.filter((i) => i.state === 'excluded').length)

  function clear() {
    loadSeq++
    items.value = []
    isStale.value = false
    isLoadingList.value = false
    error.value = ''
    requested.value = false
  }

  async function load(jobId: number | null) {
    const id = experienceId()
    if (id === null) return
    const seq = ++loadSeq
    isLoadingList.value = true
    try {
      const view = toSkillTagView(await getSkillTags(id), isSelected, jobId)
      if (seq !== loadSeq) return
      items.value = view.items
      isStale.value = view.isStale
      requested.value = true
    } catch (e) {
      if (seq !== loadSeq) return
      error.value = toApiError(e).message
    } finally {
      if (seq === loadSeq) isLoadingList.value = false
    }
  }

  // 화면을 열 때(또는 다른 경험으로 바뀔 때) 정하지 않은 추천이 남았는지 읽는다. 실패하면 조용히 넘어가고, 추천을 받으면(clear) 결과를 버린다.
  async function restoreSuggestions() {
    const id = experienceId()
    if (id === null) return
    const seq = ++loadSeq
    try {
      const view = toRestoredSkillTagView(await getSkillTags(id), isSelected)
      if (seq !== loadSeq || !view) return
      items.value = view.items
      isStale.value = view.isStale
      requested.value = true
    } catch {
      // 안내용 조회라서 실패해도 화면 흐름은 그대로 둔다.
    }
  }

  // 작업이 끝나면 추천을 읽는다. 작업 실패·시간 초과는 job.status 와 job.error 로 화면이 보여 준다.
  // 주소의 id 는 서버가 끝났다고 알려 준 경우(finishedAt 이 있음)에만 지운다. 폴링이 통신 오류·5xx 로 멈춘 실패는
  // 작업이 서버에서 아직 돌 수 있어 남긴다(새로고침하면 같은 작업을 이어 읽는다) (Codex PR #566).
  watch(job.status, (status) => {
    // (Codex PR #655 3차 P2) 새 작업이 실패·만료하면 옛 결과(같은 글·같은 사용자)를 다시 보여 준다. 오류 문구는 job 이 보인다.
    if ((status === 'failed' || status === 'timeout') && experienceId() === null) restoreSavedResult()
    if (status === 'succeeded') {
      if (experienceId() === null) showTextResult()
      else load(job.jobId.value)
    }
    if (status === 'succeeded' || (status === 'failed' && job.finishedAt.value !== null)) {
      dropAiJobId(job.jobId.value)
      if (experienceId() === null) clearTextSkillJob(sessionStorage)
    }
  })

  // 저장 전 추천: 접수된 작업 id 를 보낸 글과 함께 남겨, 새로고침해도 같은 작업을 GET 으로 이어 기다린다(한도 재소모 없음).
  watch(
    () => [job.jobId.value, job.status.value] as const,
    ([id, status]) => {
      if (experienceId() !== null || id === null) return
      if (!['pending', 'running'].includes(status)) return
      saveTextSkillJob(sessionStorage, id, submittedKey ?? currentKey())
    },
  )

  // 새 기록 화면을 열 때(글 초안이 복원되면) 같은 글의 진행 중 작업이 남아 있으면 이어 기다린다. 없는(404·403) 작업이면 지운다.
  async function restoreTextJob() {
    if (experienceId() !== null || job.jobId.value !== null || isBusy.value) return
    // (Codex PR #655 P2) 진행 중 작업을 끝난 결과보다 먼저 본다: 같은 글을 다시 요청해 돌고 있으면 그 작업이 최신이다.
    const key = currentKey()
    const id = loadTextSkillJob(sessionStorage, key)
    if (id === null) {
      // 진행 중 작업이 없으면, 끝난 결과가 남아 있을 때 그대로 보여 준다(같은 글·같은 사용자일 때만).
      restoreSavedResult(key)
      return
    }
    submittedKey = key
    const seq = ++openSeq
    isOpening.value = true
    try {
      const opened = await job.open(id, 'SKILL_TAG', {}, (d) => d.feature === 'SKILL_TAG')
      if (seq !== openSeq) return
      if (!opened) clearTextSkillJob(sessionStorage)
    } catch (e) {
      if (seq !== openSeq) return
      const status = toApiError(e).status
      if (status === 404 || status === 403) clearTextSkillJob(sessionStorage)
      else error.value = '진행 중이던 AI 추천을 불러오지 못했어요. 새로고침하면 다시 확인해요.'
    } finally {
      if (seq === openSeq) isOpening.value = false
    }
  }

  // 저장된 결과(글 키가 같을 때만)를 화면에 올린다. 이미 화면에 결과가 있으면 건드리지 않는다.
  function restoreSavedResult(key = submittedKey ?? currentKey()) {
    if (requested.value) return
    const saved = loadTextSkillResult(sessionStorage, key)
    if (!saved) return
    items.value = reconcileConfirmed(saved, isSelected).map((i) => ({
      ...i,
      level: i.level as AiSuggestion['level'],
    }))
    isStale.value = key !== currentKey()
    requested.value = true
    submittedKey = key
  }

  // 저장 전 추천: 서버에 추천 행이 없어서 작업 결과를 칩으로 만든다. 이미 폼에 있는 역량은 빼고, id 는 역량 id 를 쓴다.
  function showTextResult() {
    const suggestions = job.result.value?.suggestions ?? []
    const resultKey = submittedKey ?? currentKey()
    items.value = suggestions
      .filter((s) => !isSelected(s.competencyId))
      .map((s) => ({
        id: s.competencyId,
        competency: { id: s.competencyId, name: s.competencyName },
        level: s.level,
        reason: s.reason,
        state: 'suggested' as const,
      }))
    isStale.value = resultKey !== currentKey()
    requested.value = true
    persistTextResult()
  }

  function persistTextResult() {
    if (experienceId() !== null) return
    saveTextSkillResult(sessionStorage, submittedKey ?? currentKey(), items.value)
  }

  // 서버가 작업을 접수하면 주소에 id 를 남긴다(기다리는 중 새로고침해도 같은 작업을 이어 간다).
  // 상태도 함께 본다: 실패 뒤 "다시 시도"는 같은 id 로 대기 상태에 다시 들어가는데, 실패 때 주소의 id 를 지웠으므로 다시 남겨야 한다.
  watch(
    () => [job.jobId.value, job.status.value] as const,
    ([id, status]) => {
      if (route.name !== 'ExperienceEdit') return
      if (!['pending', 'running'].includes(status)) return
      const next = queryWithAiJobId(route.query, id)
      if (next) router.replace({ query: next })
    },
  )

  function dropAiJobId(id: number | null) {
    if (route.name !== 'ExperienceEdit') return
    // 다른 작업의 id 가 주소에 있으면 건드리지 않는다.
    if (id !== null && aiJobIdFromQuery(route.query.aiJobId) !== String(id)) return
    if (aiJobIdFromQuery(route.query.aiJobId) === '') return
    router.replace({ query: queryWithoutAiJobId(route.query) })
  }

  // 주소의 작업을 이어 기다린다. 없거나(404·403) 이 기능의 작업이 아니면 주소에서 지운다.
  // 그 밖의 오류(네트워크·5xx)는 작업이 아직 돌고 있을 수 있어 주소를 그대로 두고, 다시 누르면 같은 작업을 다시 읽게 한다.
  async function openSaved(value: string) {
    const id = experienceId()
    if (id === null) return
    const seq = ++openSeq
    isOpening.value = true
    unreadSavedId = null
    try {
      const opened = await job.open(
        Number(value),
        'SKILL_TAG',
        { experienceId: id },
        (data) => data.feature === 'SKILL_TAG',
      )
      if (seq !== openSeq) return
      if (!opened) dropAiJobId(Number(value))
    } catch (e) {
      if (seq !== openSeq) return
      const status = toApiError(e).status
      if (status === 404 || status === 403) {
        dropAiJobId(Number(value)) // 없는·남의 작업이면 처음 상태로 둔다(버튼으로 새로 받을 수 있다)
      } else {
        unreadSavedId = value
        error.value = '진행 중이던 AI 추천을 불러오지 못했어요. 버튼을 다시 누르면 이어서 확인해요.'
      }
    } finally {
      if (seq === openSeq) isOpening.value = false
    }
  }

  // 다른 경험 화면으로 바뀌면 이전 추천은 버린다.
  watch(
    experienceId,
    () => {
      openSeq++
      isOpening.value = false
      unreadSavedId = null
      job.discard()
      clear()
      restoreSuggestions()
      const pending = aiJobIdFromQuery(route.query.aiJobId)
      if (pending !== '' && experienceId() !== null && shouldOpenAiJob(pending, job.jobId.value))
        openSaved(pending)
    },
    { immediate: true },
  )

  // (Codex PR #655 P2) 반드시 위 experienceId 초기화 watcher 뒤에 둔다: 먼저 열면 그 watcher 의 discard()·openSeq++ 가 방금 연 작업을 끊는다.
  // 글 초안은 화면이 열린 뒤 복원될 수 있어, 글이 채워질 때마다 한 번씩 확인한다(키가 같을 때만 복원된다).
  watch(
    () => currentKey(),
    () => {
      if (experienceId() === null && requested.value && submittedKey !== null)
        isStale.value = submittedKey !== currentKey()
      void restoreTextJob()
    },
    { immediate: true },
  )

  function request() {
    const id = experienceId()
    if (isBusy.value) return
    if (id === null) {
      requestFromText()
      return
    }
    clear()
    if (unreadSavedId !== null) {
      void openSaved(unreadSavedId)
      return
    }
    job.start('SKILL_TAG', { experienceId: id })
  }

  function requestFromText() {
    const { type, text } = draft()
    const trimmed = text.trim()
    // (Codex PR #655 3차 P2) 글 검사에서 막히면 화면의 옛 결과와 저장된 결과를 그대로 둔다(아무것도 보내지 않았다).
    if (trimmed.length < MIN_DRAFT_CHARS || trimmed.length > MAX_DRAFT_CHARS) {
      error.value = trimmed.length < MIN_DRAFT_CHARS ? DRAFT_TOO_SHORT : DRAFT_TOO_LONG
      return
    }
    // 화면만 비워 진행 중임을 보인다. 저장된 결과는 지우지 않는다: 새 작업이 성공해 showTextResult 가 덮어쓸 때 바뀐다.
    // 실패·한도 초과(429)·만료면 아래 watch 가 저장된 결과를 다시 보여 준다.
    clear()
    submittedKey = currentKey()
    job.start(
      'SKILL_TAG',
      type ? { experienceType: type, experienceText: trimmed } : { experienceText: trimmed },
    )
  }

  async function decide(item: AiSuggestion, state: 'confirmed' | 'excluded') {
    const id = experienceId()
    if (isStale.value || isDeciding.value || item.state !== 'suggested') return
    if (id === null) {
      // 저장 전: 서버에 알릴 추천 행이 없다. 화면에서만 정하고, 확정은 폼 태그로 넣어 저장 때 붙인다.
      item.state = state
      if (state === 'confirmed') onConfirmed(item)
      persistTextResult()
      return
    }
    isDeciding.value = true
    error.value = ''
    try {
      if (state === 'confirmed') await decideSkillTag(id, item.id, 'ACCEPTED', item.level)
      else await decideSkillTag(id, item.id, 'REJECTED')
      item.state = state
      if (state === 'confirmed') onConfirmed(item)
    } catch (e) {
      const err = toApiError(e)
      error.value = skillTagDecideMessage(err)
      // 낡았거나 이미 정한 추천이면 서버 상태를 다시 읽어 칩을 맞춘다.
      if (err.code === 'SUGGESTION_STALE' || err.code === 'SUGGESTION_ALREADY_DECIDED')
        await load(job.jobId.value)
    } finally {
      isDeciding.value = false
    }
  }

  /** 확정한 태그를 폼에서 뺐으면 칩도 거둔다. */
  function release(competencyId: number) {
    items.value = items.value.filter(
      (i) => !(i.state === 'confirmed' && i.competency.id === competencyId),
    )
    persistTextResult()
  }

  return {
    job,
    items,
    isStale,
    isBusy,
    isDeciding,
    error,
    requested,
    confirmedIds,
    confirmedCount,
    excludedCount,
    request,
    decide,
    release,
  }
}
