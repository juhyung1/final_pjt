<script setup lang="ts">
import { useFeedbackEdit } from '@/features/team/composables/useFeedbackEdit'
import type { Feedback } from '@/types/team'
import FeedbackForm from './FeedbackForm.vue'
import FeedbackList from './FeedbackList.vue'

// S-30 공유된 작업 한 줄의 피드백 목록과 내 피드백 고치기(12/21 QA). 고치는 줄은 글 대신 글 칸(저장·취소)을 보인다.
// 고친 결과는 updated 로, 그 사이 지워졌거나 채택돼 목록을 다시 받아야 하면 stale 로 부모(useSharedFeedback)에 알린다.
interface Props {
  items: Feedback[]
}

defineProps<Props>()
const emit = defineEmits<{
  (e: 'delete', item: Feedback): void
  (e: 'updated', item: Feedback): void
  (e: 'stale'): void
}>()

const edit = useFeedbackEdit(
  (item) => emit('updated', item),
  () => emit('stale'),
)
const { editDraft } = edit
</script>

<template>
  <FeedbackList
    :items="items"
    :editing-id="edit.editingId.value"
    :edit-locked="edit.editSaving.value"
    @edit="edit.startEdit"
    @delete="(item) => emit('delete', item)"
  >
    <template #editor>
      <FeedbackForm
        v-model="editDraft"
        label="피드백 고치기"
        submit-label="저장"
        loading-text="저장 중…"
        :error="edit.editError.value"
        :saving="edit.editSaving.value"
        cancelable
        @submit="edit.saveEdit"
        @cancel="edit.cancelEdit"
      />
    </template>
  </FeedbackList>
</template>
