import { computed, reactive, ref, watch } from 'vue'
import { fieldErrorMap, toApiError } from '@/api/http'
import { sendEmailCode, verifyEmailCode } from '@/api/users'
import { emailProblem, normalizeEmail } from '../accountRules'
import { useCooldown } from './useCooldown'

/**
 * 가입 이메일 확인: 번호 받기 → 6자리 입력 → 확인. 주소를 고치면 앞에서 한 확인은 무효가 된다.
 * 서버도 가입할 때 확인한 주소인지 다시 본다.
 */
export function useEmailVerification(email: () => string) {
  const code = ref('')
  const sentTo = ref('')
  const verifiedEmail = ref('')
  const emailError = ref('')
  const codeError = ref('')
  const sending = ref(false)
  const verifying = ref(false)
  const cooldown = useCooldown()

  const current = computed(() => normalizeEmail(email()))
  const isSent = computed(() => sentTo.value !== '' && sentTo.value === current.value)
  const isVerified = computed(
    () => verifiedEmail.value !== '' && verifiedEmail.value === current.value,
  )

  watch(current, () => {
    code.value = ''
    emailError.value = ''
    codeError.value = ''
    cooldown.reset()
  })

  async function send() {
    emailError.value = emailProblem(email())
    codeError.value = ''
    if (emailError.value || sending.value) return
    const target = current.value
    sending.value = true
    try {
      const { cooldownSeconds } = await sendEmailCode(target)
      if (current.value !== target) return
      sentTo.value = target
      verifiedEmail.value = ''
      code.value = ''
      cooldown.start(cooldownSeconds)
    } catch (error) {
      emailError.value = toApiError(error).message
    } finally {
      sending.value = false
    }
  }

  async function verify() {
    codeError.value = ''
    const value = code.value.trim()
    if (!/^\d{6}$/.test(value)) {
      codeError.value = '메일로 받은 6자리 숫자를 입력해 주세요.'
      return
    }
    const target = current.value
    verifying.value = true
    try {
      await verifyEmailCode(target, value)
      verifiedEmail.value = target
    } catch (error) {
      const result = toApiError(error)
      codeError.value = fieldErrorMap(result.fieldErrors).code ?? result.message
    } finally {
      verifying.value = false
    }
  }

  /** 서버가 인증이 만료됐다고 하면 처음부터 다시 받게 한다. */
  function expire() {
    verifiedEmail.value = ''
    sentTo.value = ''
    cooldown.reset()
  }

  function setCode(value: string) {
    code.value = value
  }

  return reactive({
    code,
    setCode,
    emailError,
    codeError,
    sending,
    verifying,
    isSent,
    isVerified,
    waitSeconds: cooldown.seconds,
    send,
    verify,
    expire,
  })
}

export type EmailVerification = ReturnType<typeof useEmailVerification>
