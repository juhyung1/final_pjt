<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'

// 홈 카드 맨 위 줄(디자인 목업 v2): 왼쪽에 제목(Jalnan 17)과 작은 설명, 오른쪽에 "전체" 링크(낭독기에는 카드 제목까지 읽힌다), 아래에 얇은 선.
interface Props {
  title: string
  description?: string
  count?: number | null // 제목 옆 전체 개수
  linkLabel?: string
  to?: RouteLocationRaw
}

const { description = '', count = null, linkLabel = '', to = undefined } = defineProps<Props>()
</script>

<template>
  <div class="flex items-end justify-between gap-3 border-b border-line pb-3">
    <div class="flex min-w-0 flex-col gap-1">
      <h2 class="font-heading text-title-sm text-ink">
        {{ title
        }}<span
          v-if="count"
          class="ml-1.5 font-component text-body-md font-bold text-primary-600 tabular-nums"
          >{{ count }}</span
        >
      </h2>
      <p v-if="description" class="text-label text-ink-soft">{{ description }}</p>
    </div>
    <RouterLink
      v-if="linkLabel && to"
      class="shrink-0 text-label whitespace-nowrap text-primary-600"
      :to="to"
    >
      <span class="sr-only">{{ title }} </span>{{ linkLabel }}
    </RouterLink>
  </div>
</template>
