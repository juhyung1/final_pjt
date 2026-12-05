<script setup lang="ts">
import { ref, useId, watch } from 'vue'
import { STOP_REASON_MAX } from '@/api/experiments'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'

// 실험 중단 확인창. 사유는 선택이고, 열릴 때마다 비운다. 중단 요청은 부모가 confirm 으로 받아 보낸다.
interface Props {
  loading?: boolean
  error?: string
}

const { loading = false, error = '' } = defineProps<Props>()
defineEmits<{ (e: 'confirm', reason: string): void }>()
const open = defineModel<boolean>({ default: false })

const formId = useId()
const reason = ref('')

watch(open, (isOpen) => {
  if (isOpen) reason.value = ''
})
</script>

<template>
  <BaseModal v-model="open" title="실험을 중단할까요?" :close-on-backdrop="!loading">
    <form :id="formId" novalidate @submit.prevent="$emit('confirm', reason)">
      <BaseTextarea
        v-model="reason"
        label="중단 사유 (선택)"
        rows="3"
        :maxlength="STOP_REASON_MAX"
        :error="error"
        hint="적어 두면 나중에 돌아볼 때 도움이 돼요."
      />
    </form>
    <template #footer>
      <BaseButton variant="secondary" :disabled="loading" @click="open = false">취소</BaseButton>
      <BaseButton type="submit" :form="formId" :loading="loading">중단하기</BaseButton>
    </template>
  </BaseModal>
</template>
