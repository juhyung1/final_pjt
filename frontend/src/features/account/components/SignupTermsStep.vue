<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import type { SignupForm } from '@/types/user'
import SignupTermsAgreement from './SignupTermsAgreement.vue'

// S-02 3단계 "약관": 필수 약관 두 가지를 따로 동의받고, 앞 단계에서 받은 값과 함께 한 번에 가입을 보낸다.
interface Props {
  submitting: boolean
  formError: string
  fieldErrors: Record<string, string>
}

defineProps<Props>()
const form = defineModel<SignupForm>({ required: true })
defineEmits<{ (e: 'submit'): void; (e: 'back'): void }>()
</script>

<template>
  <form class="flex flex-col gap-4" novalidate @submit.prevent="$emit('submit')">
    <h2 data-step-heading tabindex="-1" class="sr-only">3단계 · 약관 동의</h2>
    <SignupTermsAgreement
      v-model:terms="form.agreeTerms"
      v-model:privacy="form.agreePrivacy"
      :errors="fieldErrors"
    />
    <p v-if="formError" class="text-label text-danger-600" role="alert">{{ formError }}</p>
    <div class="flex gap-2">
      <BaseButton variant="secondary" :disabled="submitting" @click="$emit('back')"
        >이전</BaseButton
      >
      <BaseButton type="submit" class="flex-1" :loading="submitting" loading-text="가입 중…"
        >가입하기</BaseButton
      >
    </div>
  </form>
</template>
