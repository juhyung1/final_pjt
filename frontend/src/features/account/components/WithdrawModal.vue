<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseModal from '@/components/common/BaseModal.vue'

// 회원 탈퇴 확인창. 비밀번호를 한 번 더 받는다. 처리 중에는 배경을 눌러도 닫히지 않는다.
interface Props {
  withdrawing: boolean
  error: string
}

const { withdrawing, error } = defineProps<Props>()
const open = defineModel<boolean>({ required: true })
const password = defineModel<string>('password', { required: true })
defineEmits<{ (e: 'confirm'): void; (e: 'cancel'): void }>()
</script>

<template>
  <BaseModal v-model="open" title="회원 탈퇴" :close-on-backdrop="!withdrawing">
    <form class="flex flex-col gap-4" @submit.prevent="$emit('confirm')">
      <p class="text-body-sm text-ink-soft">
        개인 기록은 삭제되고 글·댓글은 '탈퇴한 사용자'로 남아요.
      </p>
      <BaseInput
        v-model="password"
        label="비밀번호"
        type="password"
        autocomplete="current-password"
        required
      />
      <p v-if="error" class="text-body-sm text-danger-ink" role="alert">{{ error }}</p>
      <div class="flex justify-end gap-2">
        <BaseButton variant="secondary" :disabled="withdrawing" @click="$emit('cancel')">
          취소
        </BaseButton>
        <BaseButton type="submit" variant="danger" :disabled="withdrawing">탈퇴하기</BaseButton>
      </div>
    </form>
  </BaseModal>
</template>
