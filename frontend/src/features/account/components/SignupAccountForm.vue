<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BasePasswordInput from '@/components/common/BasePasswordInput.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { authLocation } from '@/utils/lockedPage'
import type { SignupForm } from '@/types/user'
import NicknameField from './NicknameField.vue'
import PasswordRuleList from './PasswordRuleList.vue'
import SignupTermsAgreement from './SignupTermsAgreement.vue'

// S-02 2단계 "계정 정보": 인증한 이메일 확인·비밀번호·비밀번호 확인·닉네임·필수 약관 동의. 이메일은 1단계(SignupEmailStep)가 받는다.
interface Props {
  submitting: boolean
  formError: string
  fieldErrors: Record<string, string>
}

defineProps<Props>()
// 로그인 화면으로 갈 때도 돌아올 곳(?redirect=)을 이어 준다. 같은 사이트 경로만 통과한다(authLocation).
const route = useRoute()
const loginTo = computed(() => authLocation('login', route.query.redirect))
const form = defineModel<SignupForm>({ required: true })
defineEmits<{
  (e: 'submit'): void
  (e: 'blur', field: string): void
  (e: 'change-email'): void
}>()
</script>

<template>
  <form class="flex flex-col gap-4" @submit.prevent="$emit('submit')">
    <h2 data-step-heading tabindex="-1" class="font-heading text-title-sm text-ink outline-none">
      2단계 · 계정 정보
    </h2>
    <div class="flex items-start justify-between gap-3">
      <p class="min-w-0 text-sm text-ink-soft">
        인증한 이메일
        <strong class="block break-all text-ink">{{ form.loginId }}</strong>
      </p>
      <BaseTextButton class="shrink-0" @click="$emit('change-email')">이메일 바꾸기</BaseTextButton>
    </div>
    <!-- 비밀번호 관리자가 새 비밀번호를 이 주소와 묶어 저장하도록 아이디 칸을 남긴다(화면·보조기기에는 안 보인다) -->
    <input
      class="sr-only"
      type="text"
      name="username"
      autocomplete="username"
      :value="form.loginId"
      readonly
      tabindex="-1"
      aria-hidden="true"
    />
    <BasePasswordInput
      v-model="form.password"
      label="비밀번호"
      autocomplete="new-password"
      enterkeyhint="next"
      placeholder="8~20자, 영어·숫자·특수문자 포함"
      required
      :error="fieldErrors.password"
      @blur="$emit('blur', 'password')"
    />
    <PasswordRuleList :password="form.password" class="-mt-2" />
    <BasePasswordInput
      v-model="form.passwordConfirm"
      label="비밀번호 확인"
      autocomplete="new-password"
      enterkeyhint="next"
      placeholder="비밀번호를 한 번 더 입력"
      required
      :error="fieldErrors.passwordConfirm"
      @blur="$emit('blur', 'passwordConfirm')"
    />
    <NicknameField
      v-model="form.nickname"
      :error="fieldErrors.nickname"
      @blur="$emit('blur', 'nickname')"
    />
    <SignupTermsAgreement
      v-model:terms="form.agreeTerms"
      v-model:privacy="form.agreePrivacy"
      :errors="fieldErrors"
    />
    <p v-if="formError" class="text-label text-danger-600" role="alert">{{ formError }}</p>
    <BaseButton type="submit" block :loading="submitting" loading-text="가입 중…"
      >가입하기</BaseButton
    >
    <p class="text-center text-sm text-ink-soft">
      이미 계정이 있어요
      <RouterLink class="ml-1 font-semibold text-primary-600" :to="loginTo">로그인</RouterLink>
    </p>
  </form>
</template>
