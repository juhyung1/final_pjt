<script setup lang="ts">
import { cn } from '@/utils/cn'

// 공고 검색 조건의 체크 칸. 꺼 둔(disabled) 칸은 글자를 흐리게 보여 준다.
interface Props {
  label: string
  disabled?: boolean
}

const { label, disabled = false } = defineProps<Props>()
const checked = defineModel<boolean>({ default: false })
</script>

<template>
  <label
    :class="
      cn(
        'inline-flex min-h-8 items-center gap-2 text-body-sm text-ink',
        disabled && 'text-ink-muted',
      )
    "
  >
    <input v-model="checked" class="size-4.5" type="checkbox" :disabled="disabled" />
    {{ label }}
  </label>
</template>
