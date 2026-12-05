<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'

// 홈 카드의 한 줄: 위에 작은 정보(날짜·상태 등, meta 슬롯), 아래에 두 줄까지 보이는 링크 글자. hint 슬롯은 링크 아래 작은 안내다.
interface Props {
  to: RouteLocationRaw
}

defineProps<Props>()
</script>

<template>
  <li class="flex min-w-0 flex-col gap-1 border-b border-line pb-3 last:border-b-0 last:pb-0">
    <div class="flex flex-wrap items-center gap-2 text-body-sm text-ink-muted">
      <slot name="meta" />
    </div>
    <RouterLink
      class="line-clamp-2 text-body-md font-medium wrap-anywhere text-ink no-underline hover:underline"
      :to="to"
    >
      <slot />
    </RouterLink>
    <p v-if="$slots.hint" class="text-body-sm text-ink-muted"><slot name="hint" /></p>
  </li>
</template>
