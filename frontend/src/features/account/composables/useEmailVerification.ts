import { computed, reactive, ref, watch } from 'vue'
import { fieldErrorMap, toApiError } from '@/api/http'
import { sendEmailCode, verifyEmailCode } from '@/api/users'
import { emailProblem, normalizeEmail } from '../accountRules'
import { useCooldown } from './useCooldown'

/**
 * 가입 이메일 확인: 번호 받기 → 6자리 입력 → 확인. 주소를 고치면 앞에서 한 확인은 무효가 된다.
 * 서버도 가입할 때 확인한 주소인지 다시 본다. 이미 쓰는 주소면 번호를 받을 때 서버가 409 로 알려 준다.
 */
export function useEmailVerification(email: () => string, onVerified?: () => void) {
  const code = ref('')
  const sentTo = ref('')
  const verifiedEmail = ref('')
  const emailError = ref('')
  const emailTaken = ref(false)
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
    emailTaken.value = false
    codeError.value = ''
    cooldown.reset()
  })

  async function send() {
    emailError.value = emailProblem(email())
    codeError.value = ''
    if (emailError.value || sending.value) return
    const target = current.value
    emailTaken.value = false
    sending.value = true
    try {
      const { cooldownSeconds } = await sendEmailCode(target)
      if (current.value !== target) return
      sentTo.value = target
      verifiedEmail.value = ''
      code.value = ''
      cooldown.start(cooldownSeconds)
    } catch (error) {
      const result = toApiError(error)
      // 주소를 고친 뒤에 온 응답은 새 주소와 상관없다
      if (current.value !== target) return
      if (result.code === 'LOGIN_ID_DUPLICATE') {
        emailTaken.value = true
        sentTo.value = ''
        cooldown.reset()
      } else emailError.value = result.message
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
      // 확인하는 동안 주소를 고쳤으면 넘어가지 않는다
      if (current.value === target) onVerified?.()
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
    emailTaken,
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
