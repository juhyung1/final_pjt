<script setup lang="ts">
import { ref, useId, watch } from 'vue'
import { STOP_REASON_MAX } from '@/api/experiments'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'

// 실험 중단 모달(Figma "중단 사유 모달"). 사유는 필수(빨간 *)이고 열릴 때마다 비운다. 중단 요청은 부모가 confirm 으로 받아 보낸다.
interface Props {
  loading?: boolean
  error?: string
}

const { loading = false, error = '' } = defineProps<Props>()
const emit = defineEmits<{ (e: 'confirm', reason: string): void }>()
const open = defineModel<boolean>({ default: false })

const formId = useId()
const reason = ref('')
const missing = ref('')

watch(open, (isOpen) => {
  if (isOpen) {
    reason.value = ''
    missing.value = ''
  }
})

function submit() {
  const trimmed = reason.value.trim()
  missing.value = trimmed ? '' : '중단 사유를 적어 주세요.'
  if (trimmed) emit('confirm', trimmed)
}
</script>

<template>
  <BaseModal v-model="open" title="실험을 중단할까요?" size="dialog" :close-on-backdrop="!loading">
    <p class="m-0 text-label text-ink-soft">
      중단한 실험은 다시 시작할 수 없어요. 사유는 회고처럼 분석에 쓰지 않아요.
    </p>
    <form :id="formId" novalidate @submit.prevent="submit">
      <BaseTextarea
        v-model="reason"
        label="중단 사유"
        required
        rows="3"
        placeholder="예: 시간이 부족했어요"
        :maxlength="STOP_REASON_MAX"
        :error="missing || error"
      />
    </form>
    <template #footer>
      <div class="ml-auto flex gap-2">
        <BaseButton variant="outline" size="frame" :disabled="loading" @click="open = false">
          취소
        </BaseButton>
        <BaseButton size="frame" type="submit" :form="formId" :loading="loading"
          >중단하기</BaseButton
        >
      </div>
    </template>
  </BaseModal>
</template>
