<script setup lang="ts">
import BaseCard from '@/components/common/BaseCard.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import GoogleLoginButton from '@/features/account/components/GoogleLoginButton.vue'
import SignupAccountForm from '@/features/account/components/SignupAccountForm.vue'
import SignupProfileForm from '@/features/account/components/SignupProfileForm.vue'
import { useSignup } from '@/features/account/composables/useSignup'
import { cn } from '@/utils/cn'

// S-02 회원가입. 1단계 계정 만들기, 가입 뒤 2단계 "내 상황"(선택). 규칙은 useSignup 이 맡는다.
// 첫 화면과 같은 바탕에 가운데 정렬(meta.layout 'auth', 상단 메뉴 없음). 2단계 카드는 연한 바탕(surface-soft)이다.
const signup = useSignup()
const { form, profile, registered } = signup
</script>

<template>
  <div class="flex w-full max-w-142 flex-col gap-6">
    <BasePageHeader
      :eyebrow="registered ? '회원 · 2/2 단계' : '회원 · 1/2 단계'"
      title="회원가입"
      description="계정을 만들고, 원하면 내 상황까지 알려 주세요."
    />
    <!-- 구글 계정으로 가입(12/21): 처음 들어온 구글 계정은 /signup/google 에서 닉네임·약관을 받는다 -->
    <div v-if="!registered" class="flex w-full flex-col gap-3">
      <GoogleLoginButton />
      <div class="flex items-center gap-3 text-xs text-text-muted" aria-hidden="true">
        <span class="h-px flex-1 bg-line" />또는 아이디로 가입<span class="h-px flex-1 bg-line" />
      </div>
    </div>
    <BaseCard :class="cn('w-full', registered && 'bg-surface-soft')">
      <!-- 1단계 → 2단계로 넘어갈 때 오른쪽에서 8px 밀려 들어온다(가입은 앞으로만 간다) -->
      <Transition name="slide-next" mode="out-in">
        <SignupProfileForm
          v-if="registered"
          v-model="profile"
          :submitting="signup.submitting.value"
          :form-error="signup.formError.value"
          @save="signup.saveProfile"
          @skip="signup.skipProfile"
        />
        <SignupAccountForm
          v-else
          v-model="form"
          :availability="signup.availability.value"
          :is-available="signup.isAvailable.value"
          :checking="signup.checking.value"
          :submitting="signup.submitting.value"
          :form-error="signup.formError.value"
          :field-errors="signup.fieldErrors.value"
          @check="signup.checkId"
          @blur="signup.onBlur"
          @submit="signup.submit"
        />
      </Transition>
    </BaseCard>
  </div>
</template>
