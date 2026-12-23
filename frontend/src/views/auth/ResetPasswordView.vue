<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import AuthCardHeader from '@/features/account/components/AuthCardHeader.vue'
import ResetPasswordForm from '@/features/account/components/ResetPasswordForm.vue'
import { useResetPassword } from '@/features/account/composables/useResetPassword'

// 새 비밀번호 정하기(메일의 링크): 가운데 카드(meta.layout 'auth'). 상태는 useResetPassword 가 맡는다.
const reset = useResetPassword()
const { state, form, formError } = reset
</script>

<template>
  <BaseCard class="w-full max-w-120">
    <div class="flex w-full flex-col gap-5.5">
      <AuthCardHeader eyebrow="Password" title="새 비밀번호" />
      <p v-if="state === 'checking'" class="text-sm text-ink-soft" role="status">
        링크를 확인하고 있어요.
      </p>
      <ResetPasswordForm
        v-else-if="state === 'ready'"
        v-model="form"
        :submitting="reset.submitting.value"
        :form-error="formError"
        :field-errors="reset.fieldErrors.value"
        @blur="reset.onBlur"
        @submit="reset.submit"
      />
      <template v-else-if="state === 'done'">
        <p class="text-sm text-ink-soft" role="status">
          비밀번호를 바꿨어요. 새 비밀번호로 로그인해 주세요.
        </p>
        <BaseButton to="/login" block>로그인하기</BaseButton>
      </template>
      <template v-else-if="state === 'failed'">
        <p class="text-sm text-ink-soft" role="alert">{{ formError }}</p>
        <BaseButton block @click="reset.retry">다시 시도</BaseButton>
      </template>
      <template v-else>
        <p class="text-sm text-ink-soft" role="alert">
          {{
            state === 'invalid'
              ? '링크가 만료됐거나 이미 사용됐어요.'
              : '메일로 받은 링크를 눌러 들어와 주세요.'
          }}
        </p>
        <BaseButton to="/find-password" block>링크 다시 받기</BaseButton>
      </template>
      <div>
        <BaseButton to="/welcome" variant="plain">‹ 처음 화면으로</BaseButton>
      </div>
    </div>
  </BaseCard>
</template>
