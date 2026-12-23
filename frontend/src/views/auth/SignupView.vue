<script setup lang="ts">
import BaseCard from '@/components/common/BaseCard.vue'
import AuthCardHeader from '@/features/account/components/AuthCardHeader.vue'
import SignupAccountForm from '@/features/account/components/SignupAccountForm.vue'
import SignupEmailStep from '@/features/account/components/SignupEmailStep.vue'
import SignupProfileForm from '@/features/account/components/SignupProfileForm.vue'
import SignupSteps from '@/features/account/components/SignupSteps.vue'
import SignupTermsStep from '@/features/account/components/SignupTermsStep.vue'
import { useSignup } from '@/features/account/composables/useSignup'
import { focusFirstInvalid } from '@/composables/useFocusFirstInvalid'

// S-02 회원가입. 1단계 이메일 확인 → 2단계 계정 정보 → 3단계 약관 → 가입 뒤 4단계 "내 상황"(선택). 규칙은 useSignup 이 맡는다.
// 로그인과 같은 틀(12/23): 가운데 상자 하나 안에 작은 글자·제목·단계 표시줄이 있고 그 아래 칸만 바뀐다.
const signup = useSignup()
const { form, profile, step, direction } = signup

// 나가는 단계는 눌리거나 읽히지 않게 한다
function freeze(el: Element) {
  el.setAttribute('inert', '')
}

// 새 단계가 들어오면 초점을 옮긴다: 오류 칸이 있으면 그 칸, 1단계는 이메일 칸, 나머지는 단계 제목
function focusStep(el: Element) {
  const root = el as HTMLElement
  if (root.querySelector('[aria-invalid="true"]')) {
    void focusFirstInvalid(root)
    return
  }
  root.querySelector<HTMLElement>('input[type="email"], [data-step-heading]')?.focus()
}
</script>

<template>
  <BaseCard class="w-full max-w-120 overflow-x-clip">
    <div class="flex flex-col gap-5.5">
      <AuthCardHeader eyebrow="Sign up" title="회원가입" />
      <SignupSteps :current="step" />
      <!-- 다음 단계는 오른쪽에서, 앞 단계로 돌아갈 때는 왼쪽에서 밀려 들어온다. 화면에 없는 단계는 DOM 에도 없다 -->
      <Transition
        :name="`signup-${direction}`"
        mode="out-in"
        @before-leave="freeze"
        @after-enter="focusStep"
      >
        <SignupEmailStep
          v-if="step === 1"
          v-model="form.loginId"
          :verification="signup.verification"
          :error="signup.fieldErrors.value.loginId"
          @blur="signup.onBlur('loginId')"
          @next="signup.next"
        />
        <SignupAccountForm
          v-else-if="step === 2"
          v-model="form"
          :field-errors="signup.fieldErrors.value"
          @blur="signup.onBlur"
          @next="signup.next"
          @change-email="signup.back"
        />
        <SignupTermsStep
          v-else-if="step === 3"
          v-model="form"
          :submitting="signup.submitting.value"
          :form-error="signup.formError.value"
          :field-errors="signup.fieldErrors.value"
          @submit="signup.submit"
          @back="signup.back"
        />
        <SignupProfileForm
          v-else
          v-model="profile"
          :submitting="signup.submitting.value"
          :form-error="signup.formError.value"
          @save="signup.saveProfile"
          @skip="signup.skipProfile"
        />
      </Transition>
    </div>
  </BaseCard>
</template>

<style scoped>
.signup-next-enter-active,
.signup-prev-enter-active {
  transition:
    transform 250ms ease-out,
    opacity 250ms ease-out;
}
.signup-next-leave-active,
.signup-prev-leave-active {
  transition:
    transform 150ms ease-in,
    opacity 150ms ease-in;
}
.signup-next-enter-from,
.signup-prev-leave-to {
  transform: translateX(3rem);
  opacity: 0;
}
.signup-next-leave-to,
.signup-prev-enter-from {
  transform: translateX(-3rem);
  opacity: 0;
}
@media (prefers-reduced-motion: reduce) {
  .signup-next-enter-active,
  .signup-prev-enter-active,
  .signup-next-leave-active,
  .signup-prev-leave-active {
    transition: none;
  }
}
</style>
