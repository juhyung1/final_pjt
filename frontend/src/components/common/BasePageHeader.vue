<script setup lang="ts">
import { computed, useSlots } from 'vue'
import { cn } from '@/utils/cn'

// 화면 위쪽 줄(12/23 사용자 결정): 화면 이름과 그 아래 선은 보이지 않는다. 왼쪽에 경로 글자·설명, 오른쪽에 버튼만 놓는다.
// h1 은 낭독기와 화면 이동 뒤 초점(focusPageHeading)이 쓰므로 지우지 않고 눈에만 안 보이게 둔다.
// 직무 상세처럼 제목이 화면 이름이 아니라 내용이면 showTitle 로 보이게 한다.
interface Props {
  eyebrow?: string
  title: string
  description?: string
  showTitle?: boolean
}

const { eyebrow = '', description = '', showTitle = false } = defineProps<Props>()
const slots = useSlots()
const hasText = computed(() => Boolean(eyebrow || description || showTitle))
</script>

<template>
  <!-- 보일 것이 없으면 줄 전체를 sr-only 로 둔다: 자리를 차지하지 않아 부모의 gap 도 생기지 않는다. -->
  <header
    :class="
      cn(
        hasText || slots.default
          ? 'relative flex flex-wrap items-center justify-between gap-4'
          : 'sr-only',
      )
    "
    data-tour="page-header"
  >
    <div :class="hasText ? 'flex min-w-0 flex-col gap-2.5' : 'sr-only'">
      <p v-if="eyebrow" class="text-xs font-semibold text-primary-600">{{ eyebrow }}</p>
      <h1 tabindex="-1" :class="showTitle ? 'font-heading text-display text-ink' : 'sr-only'">
        {{ title }}
      </h1>
      <p v-if="description" class="text-body-md text-ink-soft">{{ description }}</p>
    </div>
    <div
      v-if="$slots.default"
      class="ml-auto flex flex-wrap items-center gap-4"
      data-tour="page-actions"
    >
      <slot />
    </div>
  </header>
</template>
