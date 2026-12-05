<script setup lang="ts">
import { SCRAP_NOTE_MAX } from '@/api/postings'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import ScrapReasonInput from './ScrapReasonInput.vue'

// S-20 "관심 공고로 저장" 창. 저장 이유(필수)와 메모를 받는다. 저장 중에는 배경을 눌러도 닫히지 않는다.
interface Props {
  isSaving?: boolean
  error?: string
  requestId?: string | null
  fieldErrors?: Record<string, string>
}

const { isSaving = false, error = '', requestId = null, fieldErrors = {} } = defineProps<Props>()
defineEmits<{ (e: 'save'): void }>()

const open = defineModel<boolean>({ default: false })
const reason = defineModel<string>('reason', { default: '' })
const note = defineModel<string>('note', { default: '' })
</script>

<template>
  <BaseModal v-model="open" title="관심 공고로 저장" :close-on-backdrop="!isSaving">
    <form id="scrap-form" class="flex flex-col gap-4" novalidate @submit.prevent="$emit('save')">
      <div
        v-if="error"
        class="rounded-row border border-danger-line bg-white p-3 text-body-sm text-danger-ink"
        role="alert"
      >
        <p>{{ error }}</p>
        <p v-if="requestId" class="text-caption">문의 번호 {{ requestId }}</p>
      </div>
      <ScrapReasonInput v-model="reason" :error="fieldErrors.reason" :disabled="isSaving" />
      <BaseTextarea
        v-model="note"
        label="메모 (선택)"
        rows="3"
        :maxlength="SCRAP_NOTE_MAX"
        :error="fieldErrors.note"
      />
    </form>
    <template #footer>
      <BaseButton variant="secondary" :disabled="isSaving" @click="open = false">취소</BaseButton>
      <BaseButton type="submit" form="scrap-form" :loading="isSaving">저장하기</BaseButton>
    </template>
  </BaseModal>
</template>
