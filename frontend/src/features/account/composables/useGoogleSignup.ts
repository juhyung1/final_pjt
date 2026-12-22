import { onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { getGooglePending, googleSignup } from '@/api/googleAuth'
import { fieldErrorMap, toApiError } from '@/api/http'
import { focusFirstInvalid } from '@/composables/useFocusFirstInvalid'
import { useAuthStore } from '@/stores/auth'
import type { GoogleSignupForm } from '@/types/user'
import { safeRedirect } from '@/utils/redirect'
import { NAME_MAX } from '../accountRules'

/**
 * 구글로 처음 들어온 사람의 가입(/signup/google). 서버 세션에 남은 가입 대기(구글 이메일·이름)를 불러와 이름을 미리 채우고,
 * 닉네임·필수 약관을 받아 가입한다. 가입하면 서버가 바로 로그인시키므로 세션을 다시 읽고 원래 가려던 화면으로 간다.
 * 가입 대기가 없거나 10분이 지났으면(404) 구글로 다시 시작하라고 안내한다.
 */
export function useGoogleSignup() {
  const router = useRouter()
  const auth = useAuthStore()
  const email = ref('')
  const isLoading = ref(true)
  const isExpired = ref(false)
  const submitting = ref(false)
  const formError = ref('')
  const fieldErrors = ref<Record<string, string>>({})
  const form = reactive<GoogleSignupForm>({
    name: '',
    nickname: '',
    agreeTerms: false,
    agreePrivacy: false,
  })

  // 닉네임을 고치면 앞에서 받은 닉네임 칸 오류를 지운다
  watch(
    () => form.nickname,
    () => delete fieldErrors.value.nickname,
  )

  onMounted(async () => {
    try {
      const pending = await getGooglePending()
      email.value = pending.email
      form.name = pending.name
    } catch (e) {
      const err = toApiError(e)
      if (err.code === 'NO_GOOGLE_SIGNUP' || err.status === 404) isExpired.value = true
      else formError.value = err.message
    } finally {
      isLoading.value = false
    }
  })

  function validate(): Record<string, string> {
    const errors: Record<string, string> = {}
    const name = form.name.trim()
    if (!name) errors.name = '이름을 입력해 주세요.'
    else if (name.length > NAME_MAX) errors.name = `이름은 ${NAME_MAX}자까지 쓸 수 있어요.`
    const nickname = form.nickname.trim()
    if (!nickname) errors.nickname = '닉네임을 입력해 주세요.'
    else if (nickname.length > NAME_MAX)
      errors.nickname = `닉네임은 ${NAME_MAX}자까지 쓸 수 있어요.`
    if (!form.agreeTerms) errors.agreeTerms = '이용약관에 동의해 주세요.'
    if (!form.agreePrivacy) errors.agreePrivacy = '개인정보 수집·이용에 동의해 주세요.'
    return errors
  }

  async function submit() {
    if (submitting.value) return
    formError.value = ''
    fieldErrors.value = validate()
    if (Object.keys(fieldErrors.value).length) {
      void focusFirstInvalid()
      return
    }
    submitting.value = true
    try {
      const result = await googleSignup({
        ...form,
        name: form.name.trim(),
        nickname: form.nickname.trim(),
      })
      await auth.fetchMe()
      await router.replace(safeRedirect(result.redirect))
    } catch (e) {
      const err = toApiError(e)
      if (err.code === 'NO_GOOGLE_SIGNUP') isExpired.value = true
      fieldErrors.value = fieldErrorMap(err.fieldErrors)
      formError.value = err.code === 'NICKNAME_DUPLICATE' ? '' : err.message
      void focusFirstInvalid()
    } finally {
      submitting.value = false
    }
  }

  return { email, form, isLoading, isExpired, submitting, formError, fieldErrors, submit }
}
