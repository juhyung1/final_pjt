<script setup lang="ts">
import type { HelperRef } from '@/types/posting'

// 경험 기록 상세로 가는 링크 칩들. 서버가 확인한 근거 경험({ id, name })을 보여 준다.
interface Props {
  items: HelperRef[]
}

defineProps<Props>()
</script>

<template>
  <RouterLink
    v-for="e in items"
    :key="e.id"
    class="inline-flex rounded-chip bg-primary-soft px-2.5 py-1 text-caption font-semibold break-words text-primary-ink"
    :to="{ name: 'ExperienceDetail', params: { id: e.id } }"
  >
    {{ e.name }}
  </RouterLink>
</template>
