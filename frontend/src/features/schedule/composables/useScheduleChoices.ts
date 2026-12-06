import { computed, reactive, ref, type Ref } from 'vue'
import { listPostingChoices, postingOptions } from '@/api/schedules'
import type { PostingChoice, Schedule } from '@/types/schedule'

/**
 * 일정 입력창의 "공고 연결" 선택지. 관심 공고·지원 현황에서 처음 입력창을 열 때 한 번만 불러온다.
 * 못 불러와도 공고 연결 없이 저장할 수 있다(failed 만 알려 준다). 고치는 중인 일정의 연결 공고가 선택지 밖이면 맨 앞에 더한다.
 */
export function useScheduleChoices(editing: Ref<Schedule | null>) {
  const choices = ref<PostingChoice[]>([])
  const choiceState = reactive({ loaded: false, loading: false, failed: false })
  const choiceOptions = computed(() => postingOptions(choices.value, editing.value))

  async function ensureChoices() {
    if (choiceState.loaded || choiceState.loading) return
    choiceState.loading = true
    choiceState.failed = false
    try {
      choices.value = await listPostingChoices()
      choiceState.loaded = true
    } catch {
      choiceState.failed = true
    } finally {
      choiceState.loading = false
    }
  }

  return { choiceState, choiceOptions, ensureChoices }
}
