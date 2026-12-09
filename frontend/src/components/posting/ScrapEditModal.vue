<script setup lang="ts">
import { SCRAP_NOTE_MAX } from '@/api/postings'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import ScrapReasonInput from './ScrapReasonInput.vue'

// 관심 공고의 저장 이유와 메모를 고치는 창. 저장 중에는 배경을 눌러도 닫히지 않는다.
interface Props {
  busy?: boolean
  error?: string
}

const { busy = false, error = '' } = defineProps<Props>()
defineEmits<{ (e: 'save'): void }>()

const open = defineModel<boolean>({ default: false })
const reason = defineModel<string>('reason', { default: '' })
const note = defineModel<string>('note', { default: '' })
</script>

<template>
  <BaseModal v-model="open" title="관심 공고 수정" size="form" :close-on-backdrop="!busy">
    <form id="edit-scrap" class="flex flex-col gap-4" @submit.prevent="$emit('save')">
      <p v-if="error" class="text-sm text-danger-ink" role="alert">{{ error }}</p>
      <ScrapReasonInput v-model="reason" />
      <BaseTextarea
        v-model="note"
        label="메모 (선택)"
        :maxlength="SCRAP_NOTE_MAX"
        :counter="SCRAP_NOTE_MAX"
      />
    </form>
    <template #footer>
      <div class="ml-auto flex items-center gap-2">
        <BaseButton variant="secondary" :disabled="busy" @click="open = false">취소</BaseButton>
        <BaseButton type="submit" form="edit-scrap" :loading="busy" loading-text="저장 중…"
          >저장</BaseButton
        >
      </div>
    </template>
  </BaseModal>
</template>
