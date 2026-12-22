import { computed, onMounted, ref } from 'vue'
import { getAssistantSwitch, putAssistantSwitch } from '@/api/adminSettings'
import { toApiError } from '@/api/http'
import { assistantSwitchView } from '@/features/admin/assistantSwitch'
import type { ApiError } from '@/types/api'
import type { AssistantSwitch } from '@/types/admin'

/** A-05 AI 챗봇 스위치의 상태. 조회와 저장만 맡고 규칙은 assistantSwitch.ts 에 있다. */
export function useAssistantSwitch() {
  const state = ref<AssistantSwitch | null>(null)
  const loading = ref(false)
  const saving = ref(false)
  const loadError = ref<ApiError | null>(null)
  const saveError = ref('')
  const view = computed(() => assistantSwitchView(state.value, saving.value))

  async function load() {
    loading.value = true
    loadError.value = null
    try {
      state.value = await getAssistantSwitch()
    } catch (error) {
      loadError.value = toApiError(error)
    } finally {
      loading.value = false
    }
  }

  // 저장이 끝나기 전에는 화면 값을 바꾸지 않는다. 서버 응답이 오면 그 값으로 맞춘다.
  async function toggle() {
    if (saving.value || !state.value || view.value.disabled) return
    saving.value = true
    saveError.value = ''
    try {
      state.value = await putAssistantSwitch(!state.value.enabled)
    } catch (error) {
      saveError.value = toApiError(error).message
    } finally {
      saving.value = false
    }
  }

  onMounted(load)
  return { state, view, loading, saving, loadError, saveError, load, toggle }
}
