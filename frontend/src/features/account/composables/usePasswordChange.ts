import { onScopeDispose, reactive, ref } from 'vue'
import { fieldErrorMap, toApiError } from '@/api/http'
import { changePassword, checkCurrentPassword } from '@/api/passwords'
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

  // 마지막으로 서버가 답한 현재 비밀번호와 그 오류 문구(맞았으면 ''). 같은 값은 다시 보내지 않는다.
  let checked: { value: string; error: string } | null = null
  // 값을 보낸 뒤 취소·제출·화면 이탈이 있으면 늦게 온 답을 버린다.
  let generation = 0
  onScopeDispose(() => generation++)

  function showCurrentError(message: string) {
    if (message) fieldErrors.value = { ...fieldErrors.value, currentPassword: message }
  }

  async function checkCurrent() {
    const value = form.currentPassword
    if (!value) return
    if (checked?.value === value) return showCurrentError(checked.error)
    const sent = generation
    let error = ''
    try {
      await checkCurrentPassword(value)
    } catch (e) {
      const { fieldErrors: serverErrors } = toApiError(e)
      error = fieldErrorMap(serverErrors).currentPassword ?? ''
      // 네트워크·429 처럼 칸 오류가 아니면 아무것도 보이지 않는다(제출할 때 다시 본다)
      if (!error) return
    }
    if (sent !== generation) return
    checked = { value, error }
    if (form.currentPassword === value) showCurrentError(error)
  }

  /** 현재 비밀번호 칸을 벗어남. 제출 버튼으로 가는 중이면 제출이 확인한다. */
  function onCurrentBlur(event?: FocusEvent) {
    validation.onBlur('currentPassword')
    const next = event?.relatedTarget as { type?: string } | null | undefined
    if (next?.type === 'submit') return
    void checkCurrent()
  }

  async function submit() {
    generation++
    formError.value = ''
    isChanged.value = false
    fieldErrors.value = validatePasswordChange(form)
    if (Object.keys(fieldErrors.value).length) {
      void focusFirstInvalid()
      return
    }
    submitting.value = true
    const current = form.currentPassword
    try {
      await changePassword(current, form.newPassword)
      checked = null
      Object.assign(form, empty())
      fieldErrors.value = {}
      isChanged.value = true
    } catch (e) {
      const err = toApiError(e)
      fieldErrors.value = fieldErrorMap(err.fieldErrors)
      const currentError = fieldErrors.value.currentPassword
      if (currentError) checked = { value: current, error: currentError }
      // 칸 아래에 붙는 오류는 폼 아래에 한 번 더 띄우지 않는다.
      formError.value = err.fieldErrors.length ? '' : err.message
      void focusFirstInvalid()
    } finally {
      submitting.value = false
    }
  }

  /** 취소: 입력과 오류를 지운다 */
  function reset() {
    generation++
    checked = null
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
    onCurrentBlur,
    submit,
    reset,
  }
}
