<script setup lang="ts">
import { nextTick, useTemplateRef, watch } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import FeedbackForm from './FeedbackForm.vue'

// S-30 팀원 기록에 피드백 쓰기(12/21 다 같이 수정). 글 칸을 처음부터 펼쳐 두지 않고 "피드백 작성하기" 버튼으로 연다.
// 등록에 성공하거나 취소(취소 버튼·Esc)하면 닫고 버튼으로 초점을 돌린다. 취소해도 쓰던 글은 남아 다시 열면 이어 쓴다.
// 열림 상태와 등록은 useSharedFeedback 이 맡는다(등록에 성공하면 거기서 닫는다).
interface Props {
  isOpen: boolean
  error?: string
  saving?: boolean
}

const { isOpen, error = '', saving = false } = defineProps<Props>()
const draft = defineModel<string>({ required: true })
const emit = defineEmits<{
  (e: 'open'): void
  (e: 'cancel'): void
  (e: 'submit'): void
}>()

const opener = useTemplateRef<HTMLDivElement>('opener')
watch(
  () => isOpen,
  async (now, before) => {
    if (now || !before) return
    await nextTick()
    opener.value?.querySelector('button')?.focus()
  },
)
</script>

<template>
  <FeedbackForm
    v-if="isOpen"
    v-model="draft"
    label="피드백 남기기"
    submit-label="등록"
    loading-text="등록 중…"
    :error="error"
    :saving="saving"
    cancelable
    @submit="emit('submit')"
    @cancel="emit('cancel')"
  />
  <div v-else ref="opener" class="self-start">
    <BaseButton :variant="draft ? 'secondary' : 'primary'" size="sm" @click="emit('open')">
      {{ draft ? '피드백 이어 쓰기' : '피드백 작성하기' }}
    </BaseButton>
  </div>
</template>
