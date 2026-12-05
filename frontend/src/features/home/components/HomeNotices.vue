<script setup lang="ts">
import type { HomeNotice } from '@/types/home'

// 홈 위쪽 안내 문구들(첫 경험 기록하기, 1분 체크인 남기기 등). 이동할 곳이 있으면 오른쪽에 링크를 붙인다.
interface Props {
  notices: HomeNotice[]
}

defineProps<Props>()
</script>

<template>
  <ul class="flex flex-col gap-2" aria-label="안내">
    <li
      v-for="notice in notices"
      :key="notice.key"
      class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-row bg-primary-soft px-4 py-3"
    >
      <p class="min-w-0 flex-1 basis-56 text-body-sm wrap-anywhere text-primary-ink">
        {{ notice.text }}
      </p>
      <RouterLink v-if="notice.to" class="text-body-sm font-medium text-primary" :to="notice.to">
        {{ notice.actionLabel }}
      </RouterLink>
    </li>
  </ul>
</template>
