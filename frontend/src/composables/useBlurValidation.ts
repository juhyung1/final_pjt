import { watch } from 'vue'
import type { Ref } from 'vue'
import {
  applyBlurError,
  changedFields,
  refreshShownErrors,
  type FieldErrorMap,
} from '@/utils/fieldValidation'

interface Options<E extends FieldErrorMap> {
  /** 칸 이름 → 지금 값. 안에서 읽은 반응형 값이 바뀌면 오류가 보이는 칸을 다시 검사한다 */
  values: () => Record<string, unknown>
  /** 지금 값 전체를 검사해 { 칸: 문구 } 로 돌려준다(api/*.ts 의 validateXxx 를 감싼다) */
  validate: () => FieldErrorMap
  /** 폼이 입력칸 아래에 보여 주는 오류 맵 */
  errors: Ref<E>
}

/**
 * 칸을 벗어나면(blur) 그 칸의 오류를 보이고, 오류가 보이는 칸은 값이 바뀔 때마다 다시 검사해 고치는 즉시 지운다.
 * 제출은 각 폼이 전체 오류를 채우므로(= 시도 후 모든 칸이 "건드린 것"이 된다) 여기서 따로 다루지 않는다.
 * 템플릿에서 입력칸에 `@blur="validation.onBlur('title')"` 을 붙인다(BaseInput·BaseTextarea·BaseSelect 는 속성을 <input> 으로 넘긴다).
 */
export function useBlurValidation<E extends FieldErrorMap>({
  values,
  validate,
  errors,
}: Options<E>) {
  function onBlur(field: string) {
    const next = applyBlurError(errors.value, validate(), field)
    if (next !== errors.value) errors.value = next
  }

  watch(
    () => ({ ...values() }),
    (after, before) => {
      const changed = changedFields(before, after)
      if (!changed.length) return
      const next = refreshShownErrors(errors.value, validate(), changed)
      if (next !== errors.value) errors.value = next
    },
    { deep: true },
  )

  return { onBlur }
}
