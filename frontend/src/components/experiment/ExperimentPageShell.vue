<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'

// 실험 상세·회고·비교·제안 화면이 함께 쓰는 폭 720px 한 단 틀. backTo 가 있으면 위에 "← 돌아가기" 링크를 둔다.
interface Props {
  backTo?: RouteLocationRaw
  backLabel?: string
}

defineProps<Props>()
</script>

<template>
  <div class="mx-auto flex w-full max-w-180 flex-col gap-4">
    <nav v-if="backTo" aria-label="이동">
      <RouterLink class="text-body-sm text-primary" :to="backTo">{{ backLabel }}</RouterLink>
    </nav>
    <slot />
  </div>
</template>
