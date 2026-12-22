<script setup lang="ts">
import { computed } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import type { EmailVerification } from '../composables/useEmailVerification'

// S-02 이메일(로그인 아이디)과 인증 번호. 번호를 받으면 번호 칸이 열리고, 확인되면 "인증됐어요"를 보인다.
interface Props {
  verification: EmailVerification
  /** 가입 버튼을 눌렀을 때의 이메일 칸 오류 */
  error?: string
}

const { verification, error = '' } = defineProps<Props>()
const email = defineModel<string>({ required: true })
defineEmits<{ (e: 'blur'): void }>()

const sendLabel = computed(() => {
  if (verification.waitSeconds > 0) return `다시 받기 ${verification.waitSeconds}초`
  return verification.isSent ? '다시 받기' : '인증 번호 받기'
})
</script>

<template>
  <div class="flex flex-col gap-2">
    <div class="flex items-start gap-2">
      <div class="min-w-0 flex-1">
        <BaseInput
          v-model="email"
          type="email"
          label="이메일"
          autocomplete="email"
          autocapitalize="none"
          spellcheck="false"
          enterkeyhint="send"
          placeholder="예: minji@example.com"
          required
          :error="verification.emailError || error"
          @blur="$emit('blur')"
          @keydown.enter.prevent="verification.send"
        />
      </div>
      <BaseButton
        class="mt-6.25 shrink-0"
        variant="secondary"
        :loading="verification.sending"
        loading-text="보내는 중…"
        :disabled="verification.waitSeconds > 0 || verification.isVerified"
        @click="verification.send"
      >
        {{ sendLabel }}
      </BaseButton>
    </div>
    <p v-if="verification.isVerified" class="text-xs text-success-600" role="status">
      이메일이 인증됐어요.
    </p>
    <template v-else-if="verification.isSent">
      <p class="text-xs text-ink-soft" role="status">
        메일을 보냈어요. 10분 안에 6자리 번호를 입력해 주세요. 메일이 안 보이면 스팸함을 확인해
        주세요. 이미 가입한 이메일이면 번호 대신 안내 메일이 가요.
      </p>
      <div class="flex items-start gap-2">
        <div class="min-w-0 flex-1">
          <BaseInput
            :model-value="verification.code"
            label="인증 번호"
            inputmode="numeric"
            autocomplete="one-time-code"
            maxlength="6"
            enterkeyhint="done"
            placeholder="6자리 숫자"
            :error="verification.codeError"
            @update:model-value="verification.setCode(String($event))"
            @keydown.enter.prevent="verification.verify"
          />
        </div>
        <BaseButton
          class="mt-6.25 shrink-0"
          variant="secondary"
          :loading="verification.verifying"
          loading-text="확인 중…"
          @click="verification.verify"
        >
          확인
        </BaseButton>
      </div>
    </template>
  </div>
</template>
