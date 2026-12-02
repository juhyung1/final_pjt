<script setup>
import { computed, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { fieldErrorMap, toApiError } from '@/api/http'
import { useAuthStore } from '@/stores/auth'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseInput from '@/components/base/BaseInput.vue'

// TODO(S-01): 최소한의 로그인 폼. 디자인·가입 링크 문구 등은 담당자가 다듬는다.
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const form = reactive({ loginId: '', password: '' })
const submitting = ref(false)
const formError = ref('')
const fieldErrors = ref({})
const useMock = import.meta.env.VITE_USE_MOCK === 'true'

// 같은 사이트 안의 경로만 허용한다(//evil.com 같은 값 차단).
const redirectTo = computed(() => {
  const r = route.query.redirect
  return typeof r === 'string' && r.startsWith('/') && !r.startsWith('//') ? r : '/'
})

async function onSubmit() {
  submitting.value = true
  formError.value = ''
  fieldErrors.value = {}
  try {
    await auth.login(form.loginId, form.password)
    await router.replace(redirectTo.value)
  } catch (e) {
    const err = toApiError(e)
    fieldErrors.value = fieldErrorMap(err.fieldErrors)
    formError.value = err.message
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="login">
    <BaseCard title="로그인">
      <form class="login__form" novalidate @submit.prevent="onSubmit">
        <BaseInput
          v-model="form.loginId"
          label="아이디"
          autocomplete="username"
          required
          :error="fieldErrors.loginId"
        />
        <BaseInput
          v-model="form.password"
          label="비밀번호"
          type="password"
          autocomplete="current-password"
          required
          :error="fieldErrors.password"
        />
        <p v-if="formError" class="login__error" role="alert">{{ formError }}</p>
        <p v-if="route.query.registered">가입이 완료됐어요. 로그인해 주세요.</p>
        <BaseButton type="submit" block :loading="submitting">로그인</BaseButton>
        <p v-if="useMock" class="login__hint">
          mock 모드: 아무 아이디나 되고, <code>admin</code>이면 운영자로 로그인돼요.
        </p>
        <RouterLink to="/signup">회원가입</RouterLink>
      </form>
    </BaseCard>
  </div>
</template>

<style scoped>
.login {
  max-width: 400px;
  margin-inline: auto;
}

.login__form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.login__error {
  color: var(--color-danger-600);
  font-size: var(--font-size-sm);
}

.login__hint {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}
</style>
