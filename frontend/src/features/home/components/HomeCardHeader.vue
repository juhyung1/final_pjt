<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'

// 홈 카드 맨 위 줄(Figma 카드 제목): 왼쪽에 제목(Jalnan 19)과 작은 설명, 오른쪽에 "자세히 →" 링크(13px 굵게 primary-800).
interface Props {
  title: string
  description?: string
  linkLabel?: string
  to?: RouteLocationRaw
}

const { description = '', linkLabel = '', to = undefined } = defineProps<Props>()
</script>

<template>
  <div class="flex items-center justify-between gap-3">
    <div class="flex min-w-0 flex-col gap-1">
      <h2 class="font-heading text-title-card text-ink">{{ title }}</h2>
      <p v-if="description" class="text-label text-ink-soft">{{ description }}</p>
    </div>
    <RouterLink
      v-if="linkLabel && to"
      class="shrink-0 text-label font-bold whitespace-nowrap text-primary-800"
      :to="to"
    >
      {{ linkLabel }}
    </RouterLink>
  </div>
</template>
