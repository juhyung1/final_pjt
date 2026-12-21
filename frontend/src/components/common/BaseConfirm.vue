<script setup lang="ts">
import BaseButton from './BaseButton.vue'
import BaseModal from './BaseModal.vue'
import { isImeComposing } from '@/utils/keyboard'

// 되돌릴 수 없는 동작을 한 번 더 묻는 작은 확인창(BaseModal 기반).
// 확인을 누르면 confirm 이벤트가 나가고, 닫는 것은 부모가 v-model 로 한다.
// loading 중에는 닫히지 않는다. error 는 확인창 안에 보여 준다.
// Enter 로 확인한다(12/21 요청): 열릴 때 확인 버튼에 초점을 두고(data-autofocus), 슬롯 안 입력칸에서 Enter 를 눌러도 확인한다.
interface Props {
  title: string
  message?: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
  loading?: boolean
  loadingText?: string // 처리 중에 확인 버튼에 보일 문구("삭제 중…")
  error?: string
}

const {
  title,
  message = '',
  confirmLabel = '확인',
  cancelLabel = '취소',
  danger = false,
  loading = false,
  loadingText = '처리 중…',
  error = '',
} = defineProps<Props>()

const emit = defineEmits<{ (e: 'confirm'): void }>()
const open = defineModel<boolean>({ default: false })

function onUpdate(value: boolean) {
  if (!loading) open.value = value
}

function onSlotEnter(event: KeyboardEvent) {
  if (!(event.target instanceof HTMLInputElement) || isImeComposing(event) || loading) return
  event.preventDefault()
  emit('confirm')
}
</script>

<template>
  <BaseModal
    :model-value="open"
    :title="title"
    size="sm"
    :guard-discard="false"
    @update:model-value="onUpdate"
  >
    <p v-if="message" class="text-xs whitespace-pre-line text-text-muted">{{ message }}</p>
    <div v-if="$slots.default" class="contents" @keydown.enter="onSlotEnter"><slot /></div>
    <p v-if="error" class="text-label text-danger-600" role="alert">{{ error }}</p>
    <template #footer>
      <div class="ml-auto flex gap-2">
        <BaseButton variant="secondary" :disabled="loading" @click="open = false">
          {{ cancelLabel }}
        </BaseButton>
        <BaseButton
          :variant="danger ? 'danger' : 'primary'"
          :loading="loading"
          :loading-text="loadingText"
          data-autofocus
          @click="emit('confirm')"
        >
          {{ confirmLabel }}
        </BaseButton>
      </div>
    </template>
  </BaseModal>
</template>
