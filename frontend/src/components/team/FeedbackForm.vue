<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue'
import { FEEDBACK_MAX } from '@/api/teamRules'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'

// 피드백 글 칸 (S-30). 새로 쓰기(등록)와 내 피드백 고치기(저장·취소, 12/21 QA)가 같은 모양을 쓴다.
// cancelable(고치기, 버튼으로 연 새로 쓰기)은 열리자마자 글 칸에 초점을 두고, 취소 버튼이나 Esc 로 cancel 을 알린다.
interface Props {
  label: string
  submitLabel: string
  loadingText: string
  error?: string
  saving?: boolean
  cancelable?: boolean
}

const { error = '', saving = false, cancelable = false } = defineProps<Props>()
const draft = defineModel<string>({ required: true })
const emit = defineEmits<{
  (e: 'submit'): void
  (e: 'cancel'): void
}>()

const form = useTemplateRef<HTMLFormElement>('form')
onMounted(() => {
  if (cancelable) form.value?.querySelector('textarea')?.focus()
})

function onEscape() {
  if (cancelable) emit('cancel')
}
</script>

<template>
  <form
    ref="form"
    class="flex flex-col items-start gap-2 *:first:self-stretch"
    novalidate
    @submit.prevent="emit('submit')"
  >
    <BaseTextarea
      v-model="draft"
      :label="label"
      rows="3"
      :maxlength="FEEDBACK_MAX"
      :hint="`${draft.length} / ${FEEDBACK_MAX}`"
      :error="error"
      @keydown.esc="onEscape"
    />
    <div class="flex gap-2">
      <BaseButton type="submit" size="sm" :loading="saving" :loading-text="loadingText">
        {{ submitLabel }}
      </BaseButton>
      <BaseButton
        v-if="cancelable"
        type="button"
        size="sm"
        variant="ghost"
        :disabled="saving"
        @click="emit('cancel')"
      >
        취소
      </BaseButton>
    </div>
  </form>
</template>
