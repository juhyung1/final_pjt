import { reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { fieldErrorMap, toApiError } from '@/api/http'
import { checkLoginId, saveMyProfile, signup } from '@/api/users'
import { useAuthStore } from '@/stores/auth'
import type { SignupForm } from '@/types/user'
import { emptyProfileForm, profileToPayload } from '../profileForm'

/**
 * S-02 회원가입. 1단계는 계정(아이디 중복 확인 후 가입), 가입이 끝나면 2단계로 "내 상황 입력(선택)"을 보여 준다.
 * 가입 직후 자동 로그인하고, 로그인에 실패하면 로그인 화면(?registered=1)으로 보낸다.
 */
export function useSignup() {
  const router = useRouter()
  const auth = useAuthStore()

  const form = reactive<SignupForm>({ loginId: '', password: '', name: '', nickname: '' })
  const profile = reactive(emptyProfileForm())
  const registered = ref(false)
  const submitting = ref(false)
  const formError = ref('')
  const fieldErrors = ref<Record<string, string>>({})
  const checkedId = ref('')
  const availability = ref('')
  const isAvailable = ref(false) // 중복 확인 결과가 '사용 가능'인지(문구 색을 정한다)
  const checking = ref(false)

  // 아이디를 고치면 앞에서 한 중복 확인은 무효가 된다.
  watch(
    () => form.loginId,
    () => {
      availability.value = ''
      isAvailable.value = false
      checkedId.value = ''
    },
  )

  async function checkId() {
    const value = form.loginId.trim()
    checkedId.value = ''
    availability.value = ''
    if (!value) {
      availability.value = '아이디를 입력해 주세요.'
      return
    }
    form.loginId = value
    checking.value = true
    try {
      const { available } = await checkLoginId(value)
      if (form.loginId.trim() !== value) return
      checkedId.value = available ? value : ''
      isAvailable.value = available
      availability.value = available ? '사용할 수 있어요.' : '이미 사용 중인 아이디예요.'
    } catch (error) {
      availability.value = toApiError(error).message
    } finally {
      checking.value = false
    }
  }

  async function submit() {
    if (!checkedId.value || checkedId.value !== form.loginId.trim()) {
      formError.value = '아이디 중복 확인을 해 주세요.'
      return
    }
    form.loginId = form.loginId.trim()
    submitting.value = true
    formError.value = ''
    fieldErrors.value = {}
    try {
      await signup(form)
      registered.value = true
      try {
        await auth.login(form.loginId, form.password)
        form.password = ''
      } catch {
        form.password = ''
        await router.replace({ path: '/login', query: { registered: '1' } })
      }
    } catch (error) {
      const result = toApiError(error)
      formError.value = result.message
      fieldErrors.value = fieldErrorMap(result.fieldErrors)
      if (result.code === 'LOGIN_ID_DUPLICATE') {
        checkedId.value = ''
        availability.value = result.message
      }
    } finally {
      submitting.value = false
    }
  }

  async function saveProfile() {
    submitting.value = true
    formError.value = ''
    try {
      await saveMyProfile(profileToPayload(profile))
      await router.replace('/')
    } catch (error) {
      formError.value = toApiError(error).message
    } finally {
      submitting.value = false
    }
  }

  function skipProfile() {
    router.replace('/')
  }

  return {
    form,
    profile,
    registered,
    submitting,
    formError,
    fieldErrors,
    availability,
    isAvailable,
    checking,
    checkId,
    submit,
    saveProfile,
    skipProfile,
  }
}
