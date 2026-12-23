<script setup lang="ts">
import { computed, useSlots } from 'vue'
import { cn } from '@/utils/cn'

// 화면 위쪽 줄(12/23 사용자 결정): 왼쪽 메뉴가 있는 넓은 화면(1100px 이상)에서는 화면 이름을 숨기고 경로 글자·설명과 버튼만 놓는다.
// 왼쪽 메뉴가 없는 폭에서는 어느 화면인지 알 수 있게 작은 제목을 보인다.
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
  <!-- 넓은 화면에서 보일 것이 없으면 줄 전체를 sr-only 로 둔다: 자리를 차지하지 않아 부모의 gap 도 생기지 않는다. -->
  <header
    :class="
      cn(
        'relative flex flex-wrap items-center justify-between gap-4',
        !hasText && !slots.default && 'min-[1100px]:sr-only',
      )
    "
    data-tour="page-header"
  >
    <div :class="cn('flex min-w-0 flex-col gap-2.5', !hasText && 'min-[1100px]:sr-only')">
      <p v-if="eyebrow" class="text-xs font-semibold text-primary-600">{{ eyebrow }}</p>
      <h1
        tabindex="-1"
        :class="
          showTitle
            ? 'font-heading text-display text-ink'
            : 'font-heading text-title-md text-ink min-[1100px]:sr-only'
        "
      >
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
