<script setup lang="ts">
import { cn } from '@/utils/cn'

// 켜고 끄는 스위치. 이름은 쓰는 쪽이 aria-label 이나 aria-labelledby 로 준다. 누르면 toggle 만 알리고 값은 부모가 바꾼다.
interface Props {
  checked: boolean
  disabled?: boolean
}

const { checked, disabled = false } = defineProps<Props>()
defineEmits<{ (e: 'toggle'): void }>()
</script>

<template>
  <button
    type="button"
    role="switch"
    :aria-checked="checked"
    :disabled="disabled"
    :class="
      cn(
        'relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border border-transparent transition-colors duration-fast ease-out-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-50 max-md:before:absolute max-md:before:-inset-y-2.5 max-md:before:inset-x-0',
        checked ? 'bg-primary-600' : 'bg-border-strong',
        disabled ? 'cursor-not-allowed' : 'cursor-pointer',
      )
    "
    @click="$emit('toggle')"
  >
    <span
      :class="
        cn(
          'inline-block size-5 rounded-full bg-white shadow-sm transition-transform duration-fast ease-out-soft',
          checked ? 'translate-x-6' : 'translate-x-1',
        )
      "
      aria-hidden="true"
    />
  </button>
</template>
