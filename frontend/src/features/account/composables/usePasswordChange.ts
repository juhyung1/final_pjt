import { reactive, ref } from 'vue'
import { fieldErrorMap, toApiError } from '@/api/http'
import { changePassword } from '@/api/passwords'
import { useBlurValidation } from '@/composables/useBlurValidation'
import { focusFirstInvalid } from '@/composables/useFocusFirstInvalid'
import type { PasswordChangeForm } from '@/types/user'
import { validatePasswordChange } from '../accountRules'

const empty = (): PasswordChangeForm => ({
  currentPassword: '',
  newPassword: '',
  passwordConfirm: '',
})

/** 마이페이지 비밀번호 변경. 바꾸면 이 기기는 로그인을 유지하고 다른 기기는 끊긴다. */
export function usePasswordChange() {
  const form = reactive(empty())
  const submitting = ref(false)
  const isChanged = ref(false)
  const formError = ref('')
  const fieldErrors = ref<Record<string, string>>({})
  const validation = useBlurValidation({
    values: () => ({ ...form, passwordConfirm: [form.newPassword, form.passwordConfirm] }),
    validate: () => validatePasswordChange(form),
    errors: fieldErrors,
  })

  async function submit() {
    formError.value = ''
    isChanged.value = false
    fieldErrors.value = validatePasswordChange(form)
    if (Object.keys(fieldErrors.value).length) {
      void focusFirstInvalid()
      return
    }
    submitting.value = true
    try {
      await changePassword(form.currentPassword, form.newPassword)
      Object.assign(form, empty())
      fieldErrors.value = {}
      isChanged.value = true
    } catch (e) {
      const err = toApiError(e)
      fieldErrors.value = fieldErrorMap(err.fieldErrors)
      // 칸 아래에 붙는 오류는 폼 아래에 한 번 더 띄우지 않는다.
      formError.value = err.fieldErrors.length ? '' : err.message
      void focusFirstInvalid()
    } finally {
      submitting.value = false
    }
  }

  /** 취소: 입력과 오류를 지운다 */
  function reset() {
    Object.assign(form, empty())
    formError.value = ''
    fieldErrors.value = {}
  }

  return {
    form,
    submitting,
    isChanged,
    formError,
    fieldErrors,
    onBlur: validation.onBlur,
    submit,
    reset,
  }
}
