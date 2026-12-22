import { reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { fieldErrorMap, toApiError } from '@/api/http'
import { checkResetToken, resetPassword } from '@/api/passwords'
import { useBlurValidation } from '@/composables/useBlurValidation'
import { focusFirstInvalid } from '@/composables/useFocusFirstInvalid'
import { useAuthStore } from '@/stores/auth'
import { validateResetPassword } from '../accountRules'

/** checking: 링크 확인 중, ready: 새 비밀번호 입력, invalid: 만료·사용됨, missing: 링크 없이 열림, done: 바꿈 */
export type ResetState = 'checking' | 'ready' | 'invalid' | 'missing' | 'failed' | 'done'

/**
 * 메일의 링크(/reset-password#token=…)로 새 비밀번호를 정한다. 토큰은 읽은 뒤 주소 창에서 지우고
 * 화면에만 들고 있는다(새로고침하면 메일의 링크를 다시 눌러야 한다).
 */
export function useResetPassword() {
  const route = useRoute()
  const router = useRouter()
  const auth = useAuthStore()

  const token = ref('')
  const state = ref<ResetState>('checking')
  const form = reactive({ password: '', passwordConfirm: '' })
  const submitting = ref(false)
  const formError = ref('')
  const fieldErrors = ref<Record<string, string>>({})
  const validation = useBlurValidation({
    values: () => ({ ...form, passwordConfirm: [form.password, form.passwordConfirm] }),
    validate: () => validateResetPassword(form),
    errors: fieldErrors,
  })

  async function open(value: string) {
    token.value = value
    state.value = 'checking'
    formError.value = ''
    try {
      await checkResetToken(value)
      state.value = 'ready'
    } catch (e) {
      const err = toApiError(e)
      formError.value = err.message
      state.value = err.code === 'INVALID_RESET_TOKEN' ? 'invalid' : 'failed'
    }
  }

  watch(
    () => route.hash,
    (hash) => {
      const value = new URLSearchParams(hash.slice(1)).get('token')
      if (value) {
        void router.replace({ path: route.path })
        void open(value)
      } else if (!token.value) {
        state.value = 'missing'
      }
    },
    { immediate: true },
  )

  async function submit() {
    formError.value = ''
    fieldErrors.value = validateResetPassword(form)
    if (Object.keys(fieldErrors.value).length) {
      void focusFirstInvalid()
      return
    }
    submitting.value = true
    try {
      await resetPassword(token.value, form.password)
      form.password = ''
      form.passwordConfirm = ''
      state.value = 'done'
      // 이 브라우저에 로그인해 있었다면 서버가 끊었으므로 로그인 상태를 다시 읽는다.
      await auth.refreshUser()
    } catch (e) {
      const err = toApiError(e)
      formError.value = err.message
      fieldErrors.value = fieldErrorMap(err.fieldErrors)
      if (err.code === 'INVALID_RESET_TOKEN') state.value = 'invalid'
      else void focusFirstInvalid()
    } finally {
      submitting.value = false
    }
  }

  return {
    state,
    form,
    submitting,
    formError,
    fieldErrors,
    onBlur: validation.onBlur,
    submit,
    retry: () => open(token.value),
  }
}
