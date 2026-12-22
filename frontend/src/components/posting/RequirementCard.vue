<script setup lang="ts">
import { computed } from 'vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseClampText from '@/components/common/BaseClampText.vue'
import BaseHighlightText from '@/components/common/BaseHighlightText.vue'
import type { RequirementCardGroup } from '@/utils/requirementCards'

// S-20 요구 역량 카드 한 장(안쪽 24, 간격 8): 필수/우대 칩 · 역량 이름(Jalnan 18) · "기술 · Spring" · 원문 인용(왼쪽 선) · 출처.
// 인용 길이가 카드마다 크게 달라 3줄로 접는다. 같은 줄 카드는 격자가 높이를 맞추고 출처는 아래에 붙인다.
interface Props {
  item: RequirementCardGroup
  source: string
  /** 원문 인용에서 굵게 할 이름(이 공고의 요구 역량 이름들) */
  terms: string[]
}

const { item, terms } = defineProps<Props>()

const TYPE_LABELS = { REQUIRED: '필수', PREFERRED: '우대' } as const
const label = computed(
  () => TYPE_LABELS[item.requirementType as keyof typeof TYPE_LABELS] ?? '요구',
)
</script>

<template>
  <article
    class="flex min-w-0 flex-col items-start gap-2 rounded-lg border border-line-card bg-surface p-6 wrap-anywhere"
  >
    <BaseChip :tone="item.requirementType === 'REQUIRED' ? 'primary' : 'neutral'">{{
      label
    }}</BaseChip>
    <h3 class="font-heading text-lg text-ink">{{ item.title }}</h3>
    <ul v-if="item.skills.length" class="m-0 flex list-none flex-wrap items-center gap-1.5 p-0" aria-label="기술">
      <li v-for="skill in item.skills" :key="skill" class="max-w-full min-w-0"><BaseChip tone="neutral">{{ skill }}</BaseChip></li>
    </ul>
    <blockquote
      v-if="item.quote"
      class="m-0 flex w-full flex-col gap-1 border-l-3 border-neutral-300 pl-3"
    >
      <span class="text-xs text-text-muted">원문 인용</span>
      <BaseClampText class="text-sm text-ink" :text="item.quote" :lines="3">
        “<BaseHighlightText :text="item.quote" :terms="terms" />”
      </BaseClampText>
    </blockquote>
    <p v-if="item.quote" class="mt-auto text-xs text-text-muted">출처 · {{ source }}</p>
  </article>
</template>
