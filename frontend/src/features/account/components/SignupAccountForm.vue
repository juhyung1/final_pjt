<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BasePasswordInput from '@/components/common/BasePasswordInput.vue'
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { authLocation } from '@/utils/lockedPage'
import { cn } from '@/utils/cn'
import type { SignupForm } from '@/types/user'
import PasswordRuleList from './PasswordRuleList.vue'
import SignupTermsAgreement from './SignupTermsAgreement.vue'

// S-02 1단계 "계정 정보": 아이디(+ 중복 확인)·비밀번호·비밀번호 확인·이름·닉네임·필수 약관 동의. 결과 문구는 사용 가능이면 success-600, 아니면 danger-600.
interface Props {
  availability: string
  isAvailable: boolean
  checking: boolean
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
  (e: 'check'): void
  (e: 'submit'): void
  (e: 'blur', field: string): void
}>()
</script>

<template>
  <form class="flex flex-col gap-4" @submit.prevent="$emit('submit')">
    <h2 class="font-heading text-title-sm text-ink">1단계 · 계정 정보</h2>
    <div class="flex flex-col gap-1">
      <div class="flex items-start gap-2">
        <div class="min-w-0 flex-1">
          <BaseInput
            v-model="form.loginId"
            label="아이디"
            autocomplete="username"
            autocapitalize="none"
            spellcheck="false"
            enterkeyhint="next"
            placeholder="예: minji_dev"
            required
            :error="fieldErrors.loginId"
            @blur="$emit('blur', 'loginId')"
          />
        </div>
        <BaseButton
          class="mt-6.25"
          variant="secondary"
          :loading="checking"
          loading-text="확인 중…"
          @click="$emit('check')"
        >
          중복 확인
        </BaseButton>
      </div>
      <p
        v-if="availability"
        :class="cn('text-xs', isAvailable ? 'text-success-600' : 'text-danger-600')"
        role="status"
      >
        {{ availability }}
      </p>
    </div>
    <BasePasswordInput
      v-model="form.password"
      label="비밀번호"
      autocomplete="new-password"
      enterkeyhint="next"
      placeholder="8~20자, 대소문자·숫자·특수문자 포함"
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
    <BaseInput
      v-model="form.name"
      label="이름"
      autocomplete="name"
      enterkeyhint="next"
      placeholder="실명"
      hint="이름은 계정 관리용이에요. 어디에도 공개하지 않아요."
      required
      :error="fieldErrors.name"
      @blur="$emit('blur', 'name')"
    />
    <BaseInput
      v-model="form.nickname"
      label="닉네임"
      autocomplete="nickname"
      enterkeyhint="done"
      placeholder="다른 사람에게 보이는 이름"
      required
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
