import { computed, ref, watch, type Ref } from 'vue'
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
 * "회고에서 불러오기"(JL14): 글에 연결한 실험의 회고 중 공개할 칸을 골라 본문 끝에 붙인다.
 * 결과물 링크는 옮기지 않는다. form·errors 는 글쓰기 화면의 것을 받아 본문·제목·직무를 채운다.
 * S-25 는 오른쪽 카드에 항상 펼쳐 둔다. 실험을 고르면(form.experimentId 가 바뀌면) 그 회고를 바로 불러온다.
 */
export function useRetroImport(form: Ref<PostForm>, errors: Ref<PostFormErrors>) {
  const importLoading = ref(false)
  const importError = ref('')
  const importExperiment = ref<Experiment | null>(null)
  const importPicks = ref<RetroPartKey[]>([])
  const importParts = computed(() => retroParts(importExperiment.value))
  const importChoices = computed(() => RETRO_PARTS.filter((p) => importParts.value[p.key]))
  const importPreview = computed(() => buildRetroText(importExperiment.value, importPicks.value))

  // 실험이 바뀔 때마다 importSeq 를 올려 받던 응답을 버린다.
  // (실험 A 를 불러오다 B 로 바꿨을 때, 늦게 온 A 회고가 B 칸을 덮지 않게)
  let importSeq = 0
  async function loadRetro(experimentId: string) {
    const mySeq = ++importSeq
    importError.value = ''
    importExperiment.value = null
    importPicks.value = []
    if (!experimentId) {
      importLoading.value = false
      return
    }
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
  watch(() => form.value.experimentId, loadRetro, { immediate: true })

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
    importError.value = ''
  }

  return {
    importLoading,
    importError,
    importExperiment,
    importPicks,
    importChoices,
    importPreview,
    applyImport,
  }
}
