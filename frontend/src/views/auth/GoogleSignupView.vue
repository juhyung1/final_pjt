<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import AuthCardHeader from '@/features/account/components/AuthCardHeader.vue'
import GoogleLoginButton from '@/features/account/components/GoogleLoginButton.vue'
import NicknameField from '@/features/account/components/NicknameField.vue'
import SignupTermsAgreement from '@/features/account/components/SignupTermsAgreement.vue'
import { useGoogleSignup } from '@/features/account/composables/useGoogleSignup'

// 구글 계정으로 가입(12/21): 구글에서 처음 돌아온 사람이 닉네임·필수 약관 동의를 마치는 화면. 상태는 useGoogleSignup.
// 비밀번호는 받지 않는다(구글로만 로그인한다). 가입 대기가 지났으면 구글로 다시 시작하는 버튼만 보인다.
const { email, form, isLoading, isExpired, submitting, formError, fieldErrors, submit } =
  useGoogleSignup()
</script>

<template>
  <BaseCard class="w-full max-w-120">
    <div class="flex flex-col gap-5.5">
      <AuthCardHeader
        eyebrow="Sign up"
        title="구글 계정으로 가입"
        description="닉네임을 정하고 약관에 동의하면 바로 시작할 수 있어요."
      />
      <BaseSkeletonList v-if="isLoading" item-class="h-12" />
      <div v-else-if="isExpired" class="flex flex-col gap-4">
        <p class="text-sm text-ink-soft" role="status">
          구글 가입 정보가 없거나 시간이 지났어요. 구글로 다시 시작해 주세요.
        </p>
        <GoogleLoginButton />
      </div>
      <form v-else class="flex flex-col gap-4" novalidate @submit.prevent="submit">
        <p v-if="email" class="text-sm text-ink-soft">
          구글 계정 <strong class="text-ink">{{ email }}</strong> 으로 가입해요.
        </p>
        <NicknameField v-model="form.nickname" :error="fieldErrors.nickname" />
        <SignupTermsAgreement
          v-model:terms="form.agreeTerms"
          v-model:privacy="form.agreePrivacy"
          :errors="fieldErrors"
        />
        <p v-if="formError" class="text-label text-danger-600" role="alert">{{ formError }}</p>
        <BaseButton type="submit" block :loading="submitting" loading-text="가입 중…">
          가입하고 시작하기
        </BaseButton>
      </form>
    </div>
  </BaseCard>
</template>
