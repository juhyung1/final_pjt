<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { COMMENT_MAX } from '@/api/posts'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import { submitOnShortcut } from '@/utils/formShortcut'

// 댓글·답글 입력 줄: 한 줄 입력 + 등록(Enter 로도 등록). 답글이면 취소 버튼이 붙고, 열리자마자 입력칸에 초점을 준다.
interface Props {
  label: string
  placeholder: string
  saving: boolean
  error: string
  /** 답글 입력처럼 닫을 수 있으면 true(취소 버튼, 열릴 때 초점) */
  isCancelable?: boolean
}

const { isCancelable = false } = defineProps<Props>()
const body = defineModel<string>({ required: true })
defineEmits<{ (e: 'submit'): void; (e: 'cancel'): void }>()

const root = ref<HTMLFormElement | null>(null)
onMounted(() => {
  if (isCancelable) root.value?.querySelector('input')?.focus()
})
</script>

<template>
  <form ref="root" class="flex flex-col gap-1" novalidate @submit.prevent="$emit('submit')">
    <div class="flex items-stretch gap-2.5">
      <div class="min-w-0 flex-1">
        <BaseInput
          v-model="body"
          :aria-label="label"
          :placeholder="placeholder"
          :maxlength="COMMENT_MAX"
          :aria-invalid="error ? 'true' : undefined"
          enterkeyhint="send"
          @keydown="submitOnShortcut"
        />
      </div>
      <BaseButton
        v-if="isCancelable"
        variant="secondary"
        :disabled="saving"
        @click="$emit('cancel')"
      >
        취소
      </BaseButton>
      <BaseButton type="submit" :loading="saving" loading-text="등록 중…">등록</BaseButton>
    </div>
    <p v-if="error" class="text-label text-danger-600" role="alert">{{ error }}</p>
  </form>
</template>
