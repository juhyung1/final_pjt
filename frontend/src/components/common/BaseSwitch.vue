<script setup lang="ts">
import { cn } from '@/utils/cn'

// 켜고 끄는 스위치 한 줄: 왼쪽 글(슬롯), 오른쪽 스위치. 줄 전체를 눌러도 바뀐다.
const isOn = defineModel<boolean>({ required: true })
</script>

<template>
  <button
    type="button"
    role="switch"
    :aria-checked="isOn"
    class="flex w-full cursor-pointer items-center justify-between gap-3 text-left text-sm"
    @click="isOn = !isOn"
  >
    <span :class="cn('min-w-0 break-words', isOn ? 'text-ink' : 'text-ink-muted')"><slot /></span>
    <span
      aria-hidden="true"
      :class="
        cn(
          'inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-fast ease-out-soft',
          isOn ? 'bg-primary-600' : 'bg-border-strong',
        )
      "
    >
      <span
        :class="
          cn(
            'size-4 rounded-full bg-white shadow-sm transition-transform duration-fast ease-out-soft',
            isOn ? 'translate-x-4.5' : 'translate-x-0.5',
          )
        "
      />
    </span>
  </button>
</template>
