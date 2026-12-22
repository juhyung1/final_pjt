import { computed, onBeforeUnmount, onMounted, ref, watch, watchEffect, type Ref } from 'vue'
import { isOutOfRange, parseDateText } from '@/utils/dateInput'

const FORMAT_ERROR = '날짜를 YYYY-MM-DD 형식으로 확인해 주세요.'
const RANGE_ERROR = '고를 수 있는 날짜 범위를 벗어났어요.'

interface Options {
  input: Ref<HTMLInputElement | null>
  min: () => string
  max: () => string
  isDisabled: () => boolean
}

/**
 * 날짜 칸의 글자와 값(model)을 잇는다. model 은 늘 'YYYY-MM-DD' 또는 '' 다.
 * - 다 못 쳤거나 날짜가 아닌 글자면 model 은 '' 이고, 글자는 칸에 남긴다(지우거나 옛 값으로 되돌리지 않는다).
 * - '' 로 저장되지 않게, 그런 글자가 남아 있으면 이 칸이 든 form 의 제출을 막고 이유를 보인다.
 * - 범위(min·max) 밖 날짜는 브라우저 날짜 칸처럼 값은 넘기고 유효성만 표시한다. 거르는 것은 각 화면의 검사와 서버다.
 */
export function useDateText(model: Ref<string>, { input, min, max, isDisabled }: Options) {
  const text = ref(model.value)
  const isChecked = ref(false) // 칸을 벗어난 뒤에만 형식 오류를 보인다(치는 중에는 조용히)
  let written = model.value

  const isMalformed = computed(() => parseDateText(text.value, { loose: true }) === null)
  const formatError = computed(() => (isChecked.value && isMalformed.value ? FORMAT_ERROR : ''))

  function reset(value: string) {
    text.value = value
    written = value
    isChecked.value = false
  }
  // 부모가 값을 바꾼 때(빠른 선택·폼 초기화)만 글자를 맞춘다. 이 칸이 쓴 값이 돌아온 것이면 치던 글자를 둔다.
  watch(model, (value) => {
    if (value !== written) reset(value)
  })
  watch(isDisabled, (disabled) => {
    if (disabled) reset(model.value)
  })

  function write(value: string) {
    written = value
    model.value = value
  }

  function edit(raw: string) {
    text.value = raw
    isChecked.value = false
    write(parseDateText(raw) ?? '')
  }

  /** 칸을 벗어나거나 Enter: 느슨한 모양도 받아 'YYYY-MM-DD' 로 고쳐 쓴다. */
  function commit() {
    isChecked.value = true
    // 손대지 않은 값은 다시 쓰지 않는다(칸을 지나가기만 해도 부모 값이 바뀌지 않게)
    if (text.value === model.value) return
    const parsed = parseDateText(text.value, { loose: true })
    if (parsed !== null) text.value = parsed
    write(parsed ?? '')
  }

  watchEffect(
    () => {
      let validity = ''
      if (isMalformed.value) validity = FORMAT_ERROR
      else if (isOutOfRange(parseDateText(text.value, { loose: true }) ?? '', min(), max()))
        validity = RANGE_ERROR
      input.value?.setCustomValidity(validity)
    },
    { flush: 'post' },
  )

  // 폼 대부분이 novalidate 라 위 유효성만으로는 제출이 막히지 않는다. 캡처 단계에서 먼저 받아 화면의 저장 처리를 멈춘다.
  function guardSubmit(event: Event) {
    if (isDisabled() || !isMalformed.value) return
    event.preventDefault()
    event.stopImmediatePropagation()
    isChecked.value = true
    input.value?.focus()
  }
  let form: HTMLFormElement | null = null
  onMounted(() => {
    form = input.value?.form ?? null
    form?.addEventListener('submit', guardSubmit, true)
  })
  onBeforeUnmount(() => form?.removeEventListener('submit', guardSubmit, true))

  return { text, formatError, edit, commit }
}
