import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { fieldErrorMap, toApiError } from '@/api/http'
import { saveMyProfile, signup } from '@/api/users'
import { useBlurValidation } from '@/composables/useBlurValidation'
import { focusFirstInvalid } from '@/composables/useFocusFirstInvalid'
import { useAuthStore } from '@/stores/auth'
import type { SignupForm } from '@/types/user'
import { safeRedirect } from '@/utils/redirect'
import { normalizeEmail, validateSignup } from '../accountRules'
import { emptyProfileForm, profileToPayload } from '../profileForm'
import { useEmailVerification } from './useEmailVerification'

/**
 * S-02 회원가입. 1단계는 계정(이메일 인증 후 가입), 가입이 끝나면 2단계로 "내 상황 입력(선택)"을 보여 준다.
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
    name: '',
    nickname: '',
    agreeTerms: false,
    agreePrivacy: false,
  })
  const profile = reactive(emptyProfileForm())
  const registered = ref(false)
  const submitting = ref(false)
  const formError = ref('')
  const fieldErrors = ref<Record<string, string>>({})
  const verification = useEmailVerification(() => form.loginId)

  // 칸을 벗어나면 그 칸의 오류를 보이고, 고치는 즉시 지운다(composables/useBlurValidation.ts)
  const validation = useBlurValidation({
    // 확인 칸의 오류는 비밀번호에도 달려 있어서, 비밀번호를 고쳐도 확인 칸을 다시 검사하게 두 값을 묶는다
    values: () => ({ ...form, passwordConfirm: [form.password, form.passwordConfirm] }),
    validate: () => validateSignup(form),
    errors: fieldErrors,
  })

  async function submit() {
    formError.value = ''
    fieldErrors.value = validateSignup(form)
    if (Object.keys(fieldErrors.value).length) {
      void focusFirstInvalid()
      return
    }
    if (!verification.isVerified) {
      // 이메일 칸에 붙여서 그 칸으로 초점이 가게 한다
      fieldErrors.value = { loginId: '이메일 인증을 먼저 해 주세요.' }
      void focusFirstInvalid()
      return
    }
    form.loginId = normalizeEmail(form.loginId)
    submitting.value = true
    formError.value = ''
    fieldErrors.value = {}
    try {
      await signup(form)
      registered.value = true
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
      if (result.code === 'EMAIL_NOT_VERIFIED') verification.expire()
      // 닉네임 중복(409)은 닉네임 칸 아래에만 보인다(서버 fieldErrors). 같은 문구를 폼 아래에 한 번 더 띄우지 않는다.
      if (result.code === 'NICKNAME_DUPLICATE') formError.value = ''
      void focusFirstInvalid()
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
    registered,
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
