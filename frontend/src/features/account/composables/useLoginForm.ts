import { computed, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { fieldErrorMap, toApiError } from '@/api/http'
import { useBlurValidation } from '@/composables/useBlurValidation'
import { focusFirstInvalid } from '@/composables/useFocusFirstInvalid'
import { useAuthStore } from '@/stores/auth'
import { safeRedirect } from '@/utils/redirect'
import { validateLogin } from '../accountRules'

/**
 * S-01 로그인. 로그인하면 ?redirect= 로 돌아가고(같은 사이트 안의 경로만 허용), 없으면 홈으로 간다.
 * 서버 검증 오류는 칸별(fieldErrors)과 폼 전체(formError)로 나눠 둔다.
 */
export function useLoginForm() {
  const auth = useAuthStore()
  const route = useRoute()
  const router = useRouter()

  const form = reactive({ loginId: '', password: '' })
  const submitting = ref(false)
  const formError = ref('')
  const fieldErrors = ref<Record<string, string>>({})
  const useMock = import.meta.env.VITE_USE_MOCK === 'true'
  // 칸을 벗어나면 그 칸의 오류를 보이고, 고치는 즉시 지운다(composables/useBlurValidation.ts)
  const validation = useBlurValidation({
    values: () => ({ ...form }),
    validate: () => validateLogin(form),
    errors: fieldErrors,
  })

  // 같은 사이트 안의 경로만 허용한다(//evil.com, /login 같은 값 차단 — utils/redirect.ts).
  const redirectTo = computed(() => safeRedirect(route.query.redirect))

  // 가입 직후 자동 로그인에 실패해 로그인 화면으로 왔을 때 안내를 보여 준다(?registered=1).
  const justRegistered = computed(() => Boolean(route.query.registered))

  async function submit() {
    formError.value = ''
    fieldErrors.value = validateLogin(form)
    if (Object.keys(fieldErrors.value).length) {
      void focusFirstInvalid()
      return
    }
    submitting.value = true
    try {
      await auth.login(form.loginId, form.password)
      await router.replace(redirectTo.value)
    } catch (e) {
      const err = toApiError(e)
      fieldErrors.value = fieldErrorMap(err.fieldErrors)
      formError.value = err.message
      void focusFirstInvalid()
    } finally {
      submitting.value = false
    }
  }

  return {
    form,
    submitting,
    formError,
    fieldErrors,
    useMock,
    justRegistered,
    onBlur: validation.onBlur,
    submit,
  }
}
