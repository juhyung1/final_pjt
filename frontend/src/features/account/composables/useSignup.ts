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
import { useEmailVerification } from './useEmailVerification'

export type SignupStep = 1 | 2 | 3

/**
 * S-02 회원가입. 1단계 이메일 인증 → 2단계 계정 정보(비밀번호·닉네임·약관) → 가입이 끝나면 3단계 "내 상황 입력(선택)".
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

  /** 1단계에서 이미 확인한 주소로 다시 2단계에 간다(되돌아왔다가 주소를 안 바꾼 경우). */
  function next() {
    if (step.value !== 1) return
    if (!verification.isVerified) {
      fieldErrors.value = { loginId: emailProblem(form.loginId) || '이메일 인증을 먼저 해 주세요.' }
      void focusFirstInvalid()
      return
    }
    fieldErrors.value = {}
    goTo(2)
  }

  /** 2단계에서 인증한 주소를 바꾸러 1단계로 돌아간다. 입력한 비밀번호·닉네임·약관은 그대로 둔다. */
  function changeEmail() {
    formError.value = ''
    goTo(1)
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
    // 이메일 칸은 1단계에 있다. 인증이 안 된 상태면 그리로 돌려보낸다
    if (errors.loginId || !verification.isVerified) {
      fieldErrors.value = { loginId: errors.loginId ?? '이메일 인증을 먼저 해 주세요.' }
      goTo(1)
      return
    }
    fieldErrors.value = errors
    if (Object.keys(errors).length) {
      void focusFirstInvalid()
      return
    }
    form.loginId = normalizeEmail(form.loginId)
    submitting.value = true
    try {
      await signup(form)
      goTo(3)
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
      fieldErrors.value = fieldErrorMap(result.fieldErrors)
      if (result.code === 'EMAIL_NOT_VERIFIED') {
        verification.expire()
        fieldErrors.value = { loginId: result.message }
      }
      // 닉네임 중복(409)은 닉네임 칸 아래에만 보인다(서버 fieldErrors). 같은 문구를 폼 아래에 한 번 더 띄우지 않는다.
      if (result.code === 'NICKNAME_DUPLICATE') formError.value = ''
      // 이메일 칸 오류는 1단계에서 보인다
      if (fieldErrors.value.loginId) {
        formError.value = ''
        goTo(1)
      } else void focusFirstInvalid()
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
    changeEmail,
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
