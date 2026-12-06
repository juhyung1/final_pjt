import { computed, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { fieldErrorMap, toApiError } from '@/api/http'
import { useAuthStore } from '@/stores/auth'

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

  // 같은 사이트 안의 경로만 허용한다(//evil.com 같은 값 차단).
  const redirectTo = computed(() => {
    const r = route.query.redirect
    return typeof r === 'string' && r.startsWith('/') && !r.startsWith('//') ? r : '/'
  })

  // 가입 직후 자동 로그인에 실패해 로그인 화면으로 왔을 때 안내를 보여 준다(?registered=1).
  const justRegistered = computed(() => Boolean(route.query.registered))

  async function submit() {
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

  return { form, submitting, formError, fieldErrors, useMock, justRegistered, submit }
}
