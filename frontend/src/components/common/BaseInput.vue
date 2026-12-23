<script setup lang="ts">
import { computed, useId, useSlots } from 'vue'
import { useErrorShake } from '@/composables/useErrorShake'
import { cn } from '@/utils/cn'
import { controlClass, describedByIds } from '@/utils/field'
import BaseField from './BaseField.vue'

// error 는 문자열 하나. 서버 fieldErrors([{ field, reason }])는 부모에서 해당 field 의 reason 을 골라 넘긴다.
// type, placeholder 같은 나머지 속성은 <input> 으로 그대로 넘어간다.
defineOptions({ inheritAttrs: false })

interface Props {
  label?: string
  type?: string
  error?: string
  hint?: string
  invalid?: boolean // 오류 문구를 입력칸 밖에 따로 둘 때: 테두리·aria-invalid 만 오류로 바꾼다
  required?: boolean
  suffix?: string // 입력칸 오른쪽 안에 붙는 단위 글자(예: 분)
}

const {
  label = '',
  type = 'text',
  error = '',
  hint = '',
  invalid = false,
  required = false,
  suffix = '',
} = defineProps<Props>()
const model = defineModel<string | number>({ default: '' })

const id = useId()
const slots = useSlots()
const describedBy = computed(() => describedByIds(id, error, hint))
const { isShaking, onShakeEnd } = useErrorShake(() => error)
</script>

<template>
  <BaseField :id="id" :label="label" :error="error" :hint="hint" :required="required">
    <div :class="cn('relative', isShaking && 'animate-shake')" @animationend="onShakeEnd">
      <input
        :id="id"
        v-model="model"
        :class="
          cn(
            controlClass(Boolean(error) || invalid),
            suffix && 'pr-9',
            slots.leading && 'pl-10',
            slots.trailing && 'pr-16',
          )
        "
        :type="type"
        :required="required"
        :aria-invalid="error || invalid ? 'true' : undefined"
        :aria-describedby="describedBy"
        v-bind="$attrs"
      />
      <span
        v-if="suffix"
        class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-md text-text-muted"
        aria-hidden="true"
      >
        {{ suffix }}
      </span>
      <!-- 입력칸 왼쪽 안에 붙는 버튼 자리(검색창의 핏루트 표시) -->
      <slot name="leading" />
      <!-- 입력칸 오른쪽 안에 붙는 버튼 자리(비밀번호 보기 등) -->
      <slot name="trailing" />
    </div>
  </BaseField>
</template>
