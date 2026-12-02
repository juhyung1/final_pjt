<script setup>
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import http, { fieldErrorMap, toApiError } from '@/api/http'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseInput from '@/components/base/BaseInput.vue'

const router = useRouter()
const form = reactive({ loginId: '', password: '', name: '', nickname: '' })
const submitting = ref(false)
const formError = ref('')
const fieldErrors = ref({})

async function submit() {
  submitting.value = true
  formError.value = ''
  fieldErrors.value = {}
  try {
    await http.post('/users', form, { skipAuthRedirect: true })
    await router.replace('/login')
  } catch (error) {
    const result = toApiError(error)
    formError.value = result.message
    fieldErrors.value = fieldErrorMap(result.fieldErrors)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="signup">
    <BaseCard title="회원가입">
      <form class="signup__form" @submit.prevent="submit">
        <BaseInput v-model="form.loginId" label="아이디" autocomplete="username" required :error="fieldErrors.loginId" />
        <BaseInput v-model="form.password" label="비밀번호 (8자 이상)" type="password" autocomplete="new-password" required :error="fieldErrors.password" />
        <BaseInput v-model="form.name" label="이름" autocomplete="name" required :error="fieldErrors.name" />
        <BaseInput v-model="form.nickname" label="닉네임" required :error="fieldErrors.nickname" />
        <p v-if="formError" role="alert">{{ formError }}</p>
        <BaseButton type="submit" block :loading="submitting">가입하기</BaseButton>
        <RouterLink to="/login">로그인</RouterLink>
      </form>
    </BaseCard>
  </div>
</template>

<style scoped>
.signup { max-width: 400px; margin-inline: auto; }
.signup__form { display: flex; flex-direction: column; gap: var(--space-4); }
</style>
