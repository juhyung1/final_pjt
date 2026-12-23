import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { fieldErrorMap, toApiError } from '@/api/http'
import { saveMyProfile, signup } from '@/api/users'
import { useBlurValidation } from '@/composables/useBlurValidation'
import { focusFirstInvalid } from '@/composables/useFocusFirstInvalid'
import { useAuthStore } from '@/stores/auth'
import type { SignupForm } from '@/types/user'
import { safeRedirect } from '@/utils/redirect'
import { emailProblem, normalizeEmail, validateSignup } from '../accountRules'
import { emptyProfileForm, profileToPayload } from '../profileForm'
import { accountErrors, stepOfErrors, type SignupStep } from '../signupSteps'
import { useEmailVerification } from './useEmailVerification'

/**
 * S-02 회원가입. 1단계 이메일 인증 → 2단계 계정 정보(비밀번호·닉네임) → 3단계 약관 → 가입이 끝나면 4단계 "내 상황(선택)".
 * 서버에는 약관 단계에서 한 번에 보낸다. 오류가 앞 단계 칸의 것이면 그 단계로 돌아가 보인다.
 * 가입 직후 자동 로그인하고, 로그인에 실패하면 로그인 화면(?registered=1)으로 보낸다.
 */
export function useSignup() {
  const router = useRouter()
  const route = useRoute()
  // 잠금 화면에서 온 가입이면 가입을 마친 뒤 원래 보려던 화면(같은 사이트 경로만)으로 돌아간다.
  const returnTo = () => safeRedirect(route.query.redirect)
  const auth = useAuthStore()

  const form = reactive<SignupForm>({
    loginId: '',
    password: '',
    passwordConfirm: '',
    nickname: '',
    agreeTerms: false,
    agreePrivacy: false,
  })
  const profile = reactive(emptyProfileForm())
  const step = ref<SignupStep>(1)
  // 화면이 밀리는 방향: 다음 단계는 오른쪽에서, 앞 단계는 왼쪽에서 들어온다
  const direction = ref<'next' | 'prev'>('next')
  const submitting = ref(false)
  const formError = ref('')
  const fieldErrors = ref<Record<string, string>>({})
  // 번호가 확인되면 바로 2단계로 넘어간다
  const verification = useEmailVerification(
    () => form.loginId,
    () => {
      delete fieldErrors.value.loginId
      goTo(2)
    },
  )

  function goTo(target: SignupStep) {
    if (target === step.value) return
    direction.value = target > step.value ? 'next' : 'prev'
    step.value = target
  }

  /** 오류를 보이고, 오류 칸이 앞 단계에 있으면 그 단계로 돌아간다. */
  function showErrors(errors: Record<string, string>) {
    fieldErrors.value = errors
    const target = stepOfErrors(errors, step.value)
    if (target === step.value) void focusFirstInvalid()
    else goTo(target)
  }

  /** 1단계: 이미 확인한 주소로 다시 2단계에 간다. 2단계: 계정 칸만 검사하고 약관으로 간다. */
  function next() {
    if (step.value === 2) {
      const errors = accountErrors(validateSignup(form))
      if (Object.keys(errors).length) return showErrors(errors)
      fieldErrors.value = {}
      goTo(3)
      return
    }
    if (step.value !== 1) return
    if (!verification.isVerified) {
      fieldErrors.value = { loginId: emailProblem(form.loginId) || '이메일 인증을 먼저 해 주세요.' }
      void focusFirstInvalid()
      return
    }
    fieldErrors.value = {}
    goTo(2)
  }

  /** 바로 앞 단계로 돌아간다. 입력한 값은 그대로 둔다(가입이 끝난 4단계에서는 돌아가지 않는다). */
  function back() {
    formError.value = ''
    if (step.value === 2) goTo(1)
    else if (step.value === 3) goTo(2)
  }

  // 칸을 벗어나면 그 칸의 오류를 보이고, 고치는 즉시 지운다(composables/useBlurValidation.ts)
  const validation = useBlurValidation({
    // 확인 칸의 오류는 비밀번호에도 달려 있어서, 비밀번호를 고쳐도 확인 칸을 다시 검사하게 두 값을 묶는다
    values: () => ({ ...form, passwordConfirm: [form.password, form.passwordConfirm] }),
    validate: () => validateSignup(form),
    errors: fieldErrors,
  })

  async function submit() {
    formError.value = ''
    const errors = validateSignup(form)
    if (errors.loginId || !verification.isVerified)
      return showErrors({ loginId: errors.loginId ?? '이메일 인증을 먼저 해 주세요.' })
    if (Object.keys(errors).length) return showErrors(errors)
    fieldErrors.value = {}
    form.loginId = normalizeEmail(form.loginId)
    submitting.value = true
    try {
      await signup(form)
      goTo(4)
      try {
        await auth.login(form.loginId, form.password)
        form.password = ''
        form.passwordConfirm = ''
      } catch {
        form.password = ''
        form.passwordConfirm = ''
        const back = returnTo()
        await router.replace({
          path: '/login',
          query: back === '/' ? { registered: '1' } : { registered: '1', redirect: back },
        })
      }
    } catch (error) {
      const result = toApiError(error)
      formError.value = result.message
      let errors = fieldErrorMap(result.fieldErrors)
      if (result.code === 'EMAIL_NOT_VERIFIED') {
        verification.expire()
        errors = { loginId: result.message }
      }
      // 앞 단계 칸의 오류(닉네임 중복·비밀번호·이메일)는 그 칸 아래에만 보인다. 같은 문구를 약관 아래에 한 번 더 띄우지 않는다.
      if (stepOfErrors(errors, 3) !== 3) formError.value = ''
      showErrors(errors)
    } finally {
      submitting.value = false
    }
  }

  async function saveProfile() {
    submitting.value = true
    formError.value = ''
    try {
      await saveMyProfile(profileToPayload(profile))
      await router.replace(returnTo())
    } catch (error) {
      formError.value = toApiError(error).message
    } finally {
      submitting.value = false
    }
  }

  function skipProfile() {
    router.replace(returnTo())
  }

  return {
    form,
    profile,
    step,
    direction,
    next,
    back,
    submitting,
    formError,
    fieldErrors,
    verification,
    onBlur: validation.onBlur,
    submit,
    saveProfile,
    skipProfile,
  }
}
