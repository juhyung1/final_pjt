<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { cn } from '@/utils/cn'
import { counterAnnouncement, counterState } from '@/utils/charCounter'
import { controlClass, describedByIds } from '@/utils/field'
import BaseField from './BaseField.vue'

// 여러 줄 입력. 줄 수는 rows 속성으로 정한다. error 는 BaseInput 과 같이 문자열 하나.
defineOptions({ inheritAttrs: false })

interface Props {
  label?: string
  error?: string
  hint?: string
  required?: boolean
  counter?: number // 글자 수 제한. 주면 입력칸 아래에 "312 / 1000" 을 보인다(90% 부터 주의색, 넘으면 위험색)
  /** 테두리 없이 종이에 쓰듯 보인다. 글이 길어지면 칸도 따라 늘어난다(지원하지 않는 브라우저는 rows 높이에서 스크롤) */
  plain?: boolean
}

const PLAIN_CLASS =
  'field-sizing-content w-full min-w-0 resize-none bg-transparent font-body text-control text-text placeholder:text-text-muted disabled:text-text-muted'

const {
  label = '',
  error = '',
  hint = '',
  required = false,
  counter = 0,
  plain = false,
} = defineProps<Props>()
const model = defineModel<string>({ default: '' })

const id = useId()
const describedBy = computed(() => describedByIds(id, error, hint))

// 글자 수 표시는 화면용(aria-hidden)이고, 낭독기에는 상태가 바뀌는 순간(90% 도달·초과·되돌아옴)에만 한 번 알린다.
const length = computed(() => model.value.length)
const state = computed(() => counterState(length.value, counter))
const announcement = ref('')
watch(state, () => {
  announcement.value = counterAnnouncement(length.value, counter)
})
</script>

<template>
  <BaseField :id="id" :label="label" :error="error" :hint="hint" :required="required">
    <textarea
      :id="id"
      v-model="model"
      :class="plain ? PLAIN_CLASS : cn(controlClass(Boolean(error)), 'resize-y')"
      :required="required"
      :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="describedBy"
      v-bind="$attrs"
    ></textarea>
    <template v-if="counter > 0">
      <p
        :class="
          cn(
            'text-right text-xs text-text-muted',
            state === 'warn' && 'text-warning-600',
            state === 'over' && 'text-danger-600',
          )
        "
        aria-hidden="true"
      >
        {{ length.toLocaleString('ko-KR') }} / {{ counter.toLocaleString('ko-KR') }}
      </p>
      <span class="sr-only" aria-live="polite">{{ announcement }}</span>
    </template>
  </BaseField>
</template>
