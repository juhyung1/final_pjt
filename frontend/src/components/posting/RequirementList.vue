<script setup lang="ts">
import type { Requirement } from '@/types/posting'

// 요구 역량 이름과 공고 본문에서 따온 인용 문장 목록.
interface Props {
  items: Requirement[]
}

defineProps<Props>()
</script>

<template>
  <ul class="flex flex-col gap-3">
    <li v-for="req in items" :key="req.id">
      <span class="font-semibold break-words text-ink">{{ req.name }}</span>
      <p
        v-if="req.quote"
        class="mt-1 border-l-3 border-line py-1 pl-3 text-body-sm break-words text-ink-soft"
      >
        <span class="mr-2 text-caption font-semibold text-ink-muted">출처</span>{{ req.quote }}
      </p>
    </li>
  </ul>
</template>
