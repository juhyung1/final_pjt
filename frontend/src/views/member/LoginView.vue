<script setup>
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { fieldErrorMap, safeRedirect } from '@/utils/redirect'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const form = reactive({ loginId: '', password: '' })
const errors = ref({})
const message = ref('')
const submitting = ref(false)

async function submit() {
  errors.value = {}
  message.value = ''
  if (!form.loginId.trim() || !form.password) {
    message.value = '아이디와 비밀번호를 입력해 주세요.'
    return
  }
  submitting.value = true
  try {
    await auth.login(form.loginId.trim(), form.password)
    router.replace(safeRedirect(route.query.redirect))
  } catch (e) {
    errors.value = fieldErrorMap(e.apiError)
    message.value = e.apiError?.message ?? '로그인하지 못했습니다.'
    form.password = ''
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <section class="form-page">
    <h1>로그인</h1>
    <p v-if="route.query.reason === 'password-changed'" class="notice">비밀번호가 바뀌었어요. 새 비밀번호로 다시 로그인해 주세요.</p>
    <p v-else-if="route.query.redirect" class="notice">로그인이 필요한 화면이에요.</p>

    <form class="form-card" novalidate @submit.prevent="submit">
      <div class="field">
        <label for="login-id">아이디</label>
        <input id="login-id" v-model="form.loginId" autocomplete="username" autocapitalize="none" :aria-invalid="!!errors.loginId" />
        <span v-if="errors.loginId" class="field-error">{{ errors.loginId }}</span>
      </div>
      <div class="field">
        <label for="login-pw">비밀번호</label>
        <input id="login-pw" v-model="form.password" type="password" autocomplete="current-password" :aria-invalid="!!errors.password" />
        <span v-if="errors.password" class="field-error">{{ errors.password }}</span>
      </div>

      <p v-if="message" class="error" role="alert">{{ message }}</p>
      <button type="submit" class="btn-primary" :disabled="submitting">{{ submitting ? '확인 중…' : '로그인' }}</button>
      <p class="form-alt">
        처음이세요? <RouterLink :to="{ name: 'signup', query: route.query.redirect ? { redirect: route.query.redirect } : {} }">회원가입</RouterLink>
      </p>
    </form>
  </section>
</template>
