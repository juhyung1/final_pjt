<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BasePasswordInput from '@/components/common/BasePasswordInput.vue'
import PasswordRuleList from './PasswordRuleList.vue'

// 메일의 링크로 들어온 사람의 새 비밀번호 입력.
interface Props {
  submitting: boolean
  formError: string
  fieldErrors: Record<string, string>
}

defineProps<Props>()
const form = defineModel<{ password: string; passwordConfirm: string }>({ required: true })
defineEmits<{ (e: 'submit'): void; (e: 'blur', field: string): void }>()
</script>

<template>
  <form class="flex flex-col gap-4" novalidate @submit.prevent="$emit('submit')">
    <BasePasswordInput
      v-model="form.password"
      label="새 비밀번호"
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
      label="새 비밀번호 확인"
      autocomplete="new-password"
      enterkeyhint="done"
      required
      :error="fieldErrors.passwordConfirm"
      @blur="$emit('blur', 'passwordConfirm')"
    />
    <p v-if="formError" class="text-label text-danger-600" role="alert">{{ formError }}</p>
    <BaseButton type="submit" block :loading="submitting" loading-text="바꾸는 중…">
      비밀번호 바꾸기
    </BaseButton>
  </form>
</template>
