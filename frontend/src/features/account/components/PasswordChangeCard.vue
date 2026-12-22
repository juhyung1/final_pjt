<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BasePasswordInput from '@/components/common/BasePasswordInput.vue'
import { usePasswordChange } from '../composables/usePasswordChange'
import PasswordRuleList from './PasswordRuleList.vue'

// 마이페이지 "비밀번호 변경". 비밀번호로 로그인하는 회원에게만 보인다(구글 가입 회원은 비밀번호가 없다).
const { form, submitting, isChanged, formError, fieldErrors, onBlur, submit } = usePasswordChange()
</script>

<template>
  <BaseCard
    radius="lg"
    gap="md"
    title="비밀번호 변경"
    as="form"
    novalidate
    @submit.prevent="submit"
  >
    <BasePasswordInput
      v-model="form.currentPassword"
      label="현재 비밀번호"
      autocomplete="current-password"
      enterkeyhint="next"
      required
      :error="fieldErrors.currentPassword"
      @blur="onBlur('currentPassword')"
    />
    <BasePasswordInput
      v-model="form.newPassword"
      label="새 비밀번호"
      autocomplete="new-password"
      enterkeyhint="next"
      placeholder="8~20자, 영어·숫자·특수문자 포함"
      required
      :error="fieldErrors.newPassword"
      @blur="onBlur('newPassword')"
    />
    <PasswordRuleList :password="form.newPassword" class="-mt-2" />
    <BasePasswordInput
      v-model="form.passwordConfirm"
      label="새 비밀번호 확인"
      autocomplete="new-password"
      enterkeyhint="done"
      required
      :error="fieldErrors.passwordConfirm"
      @blur="onBlur('passwordConfirm')"
    />
    <p v-if="formError" class="text-label text-danger-600" role="alert">{{ formError }}</p>
    <div class="flex items-center justify-between gap-3">
      <p v-if="isChanged" class="text-label font-bold text-success-600" role="status">
        비밀번호를 바꿨어요. 다른 기기에서는 다시 로그인해야 해요.
      </p>
      <span v-else />
      <BaseButton type="submit" class="shrink-0" :loading="submitting" loading-text="바꾸는 중…">
        비밀번호 바꾸기
      </BaseButton>
    </div>
  </BaseCard>
</template>
