<script setup lang="ts">
import { computed, useId } from 'vue'
import { useRoute } from 'vue-router'
import { authLocation } from '@/utils/lockedPage'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import type { EmailVerification } from '../composables/useEmailVerification'

// S-02 이메일(로그인 아이디)과 인증 번호. 번호 칸과 스팸함 안내는 처음부터 보이고, 번호를 보낸 뒤에 칸이 열린다(12/23).
// 확인되면 번호 칸을 숨기고 "인증됐어요"를 보인다.
// 이미 쓰는 주소면 칸 아래에 알리고 로그인·비밀번호 찾기 링크를 준다. 주소를 고치면 사라진다.
interface Props {
  verification: EmailVerification
  /** 가입 버튼을 눌렀을 때의 이메일 칸 오류 */
  error?: string
}

const { verification, error = '' } = defineProps<Props>()
const email = defineModel<string>({ required: true })
defineEmits<{ (e: 'blur'): void }>()

const route = useRoute()
const loginTo = computed(() => authLocation('login', route.query.redirect))
const takenId = useId()

const sendLabel = computed(() => {
  if (verification.waitSeconds > 0) return `${verification.waitSeconds}초 후 다시 받기`
  return verification.isSent ? '다시 받기' : '인증 번호 받기'
})

// Enter: 인증 전이면 번호를 받고, 이미 인증했으면 막지 않아 폼의 "다음"이 눌린다. 기다리는 동안에는 버튼처럼 보내지 않는다.
function onEnter(event: KeyboardEvent) {
  if (verification.isVerified) return
  event.preventDefault()
  if (verification.waitSeconds === 0) verification.send()
}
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
          :enterkeyhint="verification.isVerified ? 'next' : 'send'"
          placeholder="예: minji@example.com"
          required
          :error="verification.emailTaken ? '' : verification.emailError || error"
          :invalid="verification.emailTaken"
          v-bind="verification.emailTaken ? { 'aria-describedby': takenId } : {}"
          @blur="$emit('blur')"
          @keydown.enter="onEnter"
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
    <!-- 좁은 화면에서 문장이 끊기지 않게 입력 줄 전체 폭에 둔다 -->
    <div v-if="verification.emailTaken" class="-mt-1 animate-fade-in">
      <p :id="takenId" class="text-label text-danger-600" role="alert">이미 사용된 이메일이에요</p>
      <p class="flex gap-4 text-label font-semibold text-primary-600">
        <RouterLink class="py-1" :to="loginTo">로그인</RouterLink>
        <RouterLink class="py-1" to="/find-password">비밀번호 찾기</RouterLink>
      </p>
    </div>
    <p v-if="verification.isVerified" class="text-xs text-success-600" role="status">
      이메일이 인증됐어요.
    </p>
    <template v-else>
      <p class="text-xs text-ink-soft">메일이 오지 않았을 경우 스팸함도 확인해 주세요.</p>
      <p v-if="verification.isSent" class="text-xs text-ink-soft" role="status">
        메일을 보냈어요. 10분 안에 6자리 번호를 입력해 주세요.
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
            :disabled="!verification.isSent"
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
          :disabled="!verification.isSent"
          @click="verification.verify"
        >
          확인
        </BaseButton>
      </div>
    </template>
  </div>
</template>
