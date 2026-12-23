<script setup lang="ts">
import { computed } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import type { ProposalSource } from '@/utils/proposalEvidence'

// 근거 한 줄: "제목 · 경험, 체크아웃". 경험은 경험 기록(S-08), 공고는 공고 상세(S-20)로 잇는다. 긴 제목은 말줄임한다.
interface Props {
  source: ProposalSource
  postingNames: ReadonlyMap<number, string>
}

const { source, postingNames } = defineProps<Props>()

// 공고는 원문 문장(title) 대신 "회사 · 공고 이름"을 보인다. 아직 읽는 중이거나 못 읽었으면 그대로 알린다.
const title = computed(() => {
  if (source.experienceId !== null) return source.title || `경험 기록 ${source.experienceId}`
  if (source.postingId === null) return source.title
  const name = postingNames.get(source.postingId)
  return name === undefined ? '공고 이름을 불러오는 중…' : name || `공고 ${source.postingId}`
})

const to = computed<RouteLocationRaw | null>(() => {
  if (source.experienceId !== null) {
    return { name: 'ExperienceDetail', params: { id: source.experienceId } }
  }
  if (source.postingId !== null) return { name: 'PostingDetail', params: { id: source.postingId } }
  return null
})
</script>

<template>
  <li class="flex min-w-0 text-sm">
    <RouterLink
      v-if="to"
      class="min-w-0 truncate text-ink hover:text-primary-600"
      :to="to"
      :title="title"
      >{{ title }}</RouterLink
    >
    <span v-else class="min-w-0 truncate text-ink" :title="title">{{ title }}</span>
    <span v-if="source.labels.length" class="shrink-0 whitespace-pre text-ink-muted">
      · {{ source.labels.join(', ') }}</span
    >
  </li>
</template>
