<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from 'vue-router'

// Figma "링크 / 뒤로": "‹ 경험 기록 목록" 같은 한 줄 링크. 높이 32(모바일은 44), 안쪽 여백 왼쪽 4·오른쪽 8, 모서리 8,
// 글자 14px 굵게 primary-600.
interface Props {
  to: RouteLocationRaw
}

defineProps<Props>()
</script>

<template>
  <RouterLink
    :to="to"
    class="inline-flex min-h-8 items-center gap-1 rounded-md py-1 pr-2 pl-1 text-sm font-semibold text-primary-600 no-underline transition-colors duration-fast ease-out-soft hover:bg-primary-50 max-md:min-h-11"
  >
    <span aria-hidden="true">‹</span><slot />
  </RouterLink>
</template>
