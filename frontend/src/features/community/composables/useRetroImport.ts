import { computed, ref, watch, type Ref } from 'vue'
import { useRoute } from 'vue-router'
import { getExperiment } from '@/api/experiments'
import { toApiError } from '@/api/http'
import {
  BODY_MAX,
  RETRO_PARTS,
  appendToBody,
  buildRetroText,
  retroParts,
  suggestTitle,
} from '@/api/posts'
import type { PostForm, PostFormErrors, RetroPartKey } from '@/types/community'
import type { Experiment } from '@/types/experiment'

/**
 * "회고에서 불러오기"(JL14): 글에 연결한 실험의 회고 중 공개할 칸을 미리 보고 골라 본문 끝에 붙인다.
 * 결과물 링크는 옮기지 않는다. form·errors 는 글쓰기 화면의 것을 받아 본문·제목·직무를 채운다.
 */
export function useRetroImport(form: Ref<PostForm>, errors: Ref<PostFormErrors>) {
  const route = useRoute()

  const importOpen = ref(false)
  const importLoading = ref(false)
  const importError = ref('')
  const importExperiment = ref<Experiment | null>(null)
  const importPicks = ref<RetroPartKey[]>([])
  const importParts = computed(() => retroParts(importExperiment.value))
  const importChoices = computed(() => RETRO_PARTS.filter((p) => importParts.value[p.key]))
  const importPreview = computed(() => buildRetroText(importExperiment.value, importPicks.value))

  // 창을 닫거나 다시 열거나, 주소·연결 실험이 바뀌면 importSeq 를 올려 받던 응답을 버린다.
  // (실험 A 를 불러오다 취소하고 B 로 다시 열었을 때, 늦게 온 A 회고가 B 미리보기를 덮지 않게)
  let importSeq = 0
  watch(importOpen, (open) => {
    if (!open) importSeq++
  })
  watch(
    () => [route.fullPath, form.value.experimentId],
    () => {
      importOpen.value = false
    },
  )

  async function openImport() {
    const mySeq = ++importSeq
    const experimentId = form.value.experimentId
    importOpen.value = true
    importError.value = ''
    importExperiment.value = null
    importLoading.value = true
    try {
      const exp = await getExperiment(experimentId)
      if (mySeq !== importSeq) return
      if (!exp.retrospective) {
        importError.value = '이 실험에는 회고가 없어요.'
        return
      }
      importExperiment.value = exp
      importPicks.value = RETRO_PARTS.filter((p) => p.defaultOn && retroParts(exp)[p.key]).map(
        (p) => p.key,
      )
    } catch (e) {
      if (mySeq !== importSeq) return
      importError.value = toApiError(e).message
    } finally {
      if (mySeq === importSeq) importLoading.value = false
    }
  }

  function applyImport() {
    // 미리보기가 지금 연결된 실험의 회고일 때만 넣는다.
    const exp = importExperiment.value
    if (!exp || String(exp.id) !== String(form.value.experimentId)) return
    const body = appendToBody(form.value.body, importPreview.value)
    if (body.length > BODY_MAX) {
      importError.value = `본문이 ${BODY_MAX}자를 넘어요. 고를 칸을 줄이거나 본문을 줄여 주세요.`
      return
    }
    form.value.body = body
    if (!form.value.title.trim()) form.value.title = suggestTitle(exp)
    if (!form.value.jobRoleId && exp.jobRoleId) form.value.jobRoleId = String(exp.jobRoleId)
    errors.value = { ...errors.value, body: '', title: '' }
    importOpen.value = false
  }

  return {
    importOpen,
    importLoading,
    importError,
    importExperiment,
    importPicks,
    importChoices,
    importPreview,
    openImport,
    applyImport,
  }
}
