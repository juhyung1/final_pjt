<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import { authLocation } from '@/utils/lockedPage'
import type { EmailVerification } from '../composables/useEmailVerification'
import GoogleLoginButton from './GoogleLoginButton.vue'
import SignupEmailField from './SignupEmailField.vue'

// S-02 1단계 "이메일 확인": 구글로 계속하기, 또는 이메일 인증. 번호가 확인되면 useSignup 이 2단계로 넘긴다.
// "다음" 버튼은 2단계에서 되돌아와 이미 인증한 주소가 그대로일 때만 보인다.
interface Props {
  verification: EmailVerification
  error?: string
}

defineProps<Props>()
const email = defineModel<string>({ required: true })
defineEmits<{ (e: 'next'): void; (e: 'blur'): void }>()

const route = useRoute()
const loginTo = computed(() => authLocation('login', route.query.redirect))
</script>

<template>
  <form class="flex flex-col gap-4" novalidate @submit.prevent="$emit('next')">
    <!-- 구글 계정으로 가입(12/21): 처음 들어온 구글 계정은 /signup/google 에서 닉네임·약관을 받는다 -->
    <GoogleLoginButton />
    <div class="flex items-center gap-3 text-xs text-text-muted" aria-hidden="true">
      <span class="h-px flex-1 bg-line" />또는<span class="h-px flex-1 bg-line" />
    </div>
    <h2 class="font-heading text-title-sm text-ink">1단계 · 이메일 확인</h2>
    <SignupEmailField
      v-model="email"
      :verification="verification"
      :error="error"
      @blur="$emit('blur')"
    />
    <BaseButton v-if="verification.isVerified" type="submit" block>다음</BaseButton>
    <p class="text-center text-sm text-ink-soft">
      이미 계정이 있어요
      <RouterLink class="ml-1 font-semibold text-primary-600" :to="loginTo">로그인</RouterLink>
    </p>
  </form>
</template>
