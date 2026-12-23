<script setup lang="ts">
import BaseCard from '@/components/common/BaseCard.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import SignupAccountForm from '@/features/account/components/SignupAccountForm.vue'
import SignupEmailStep from '@/features/account/components/SignupEmailStep.vue'
import SignupProfileForm from '@/features/account/components/SignupProfileForm.vue'
import { useSignup } from '@/features/account/composables/useSignup'
import { focusFirstInvalid } from '@/composables/useFocusFirstInvalid'
import { cn } from '@/utils/cn'

// S-02 회원가입. 1단계 이메일 확인 → 2단계 계정 정보 → 가입 뒤 3단계 "내 상황"(선택). 규칙은 useSignup 이 맡는다.
// 첫 화면과 같은 바탕에 가운데 정렬(meta.layout 'auth', 상단 메뉴 없음). 3단계 카드는 연한 바탕(surface-soft)이다.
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
  <div class="flex w-full max-w-142 flex-col gap-6">
    <BasePageHeader
      :eyebrow="`회원 · ${step}/3 단계`"
      title="회원가입"
      description="계정을 만들고, 원하면 내 상황까지 알려 주세요."
    />
    <BaseCard :class="cn('w-full overflow-x-clip', step === 3 && 'bg-surface-soft')">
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
          :submitting="signup.submitting.value"
          :form-error="signup.formError.value"
          :field-errors="signup.fieldErrors.value"
          @blur="signup.onBlur"
          @submit="signup.submit"
          @change-email="signup.changeEmail"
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
    </BaseCard>
  </div>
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
