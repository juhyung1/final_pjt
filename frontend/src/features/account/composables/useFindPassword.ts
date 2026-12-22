import { ref, watch } from 'vue'
import { toApiError } from '@/api/http'
import { requestPasswordReset } from '@/api/passwords'
import { focusFirstInvalid } from '@/composables/useFocusFirstInvalid'
import { emailProblem, normalizeEmail } from '../accountRules'
import { useCooldown } from './useCooldown'

/** 비밀번호 찾기. 서버는 가입한 주소인지 알려 주지 않으므로 화면도 "가입한 이메일이라면"으로 안내한다. */
export function useFindPassword() {
  const email = ref('')
  const error = ref('')
  const submitting = ref(false)
  const isSent = ref(false)
  const cooldown = useCooldown()

  watch(email, () => {
    error.value = ''
    isSent.value = false
  })

  async function submit() {
    if (submitting.value || cooldown.isWaiting.value) return
    error.value = emailProblem(email.value)
    if (error.value) {
      void focusFirstInvalid()
      return
    }
    submitting.value = true
    try {
      const { cooldownSeconds } = await requestPasswordReset(normalizeEmail(email.value))
      isSent.value = true
      cooldown.start(cooldownSeconds)
    } catch (e) {
      error.value = toApiError(e).message
    } finally {
      submitting.value = false
    }
  }

  return { email, error, submitting, isSent, waitSeconds: cooldown.seconds, submit }
}
