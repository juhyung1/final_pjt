<script setup lang="ts">
import { computed } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseClampText from '@/components/common/BaseClampText.vue'
import PostingDutyBody from '@/components/posting/PostingDutyBody.vue'
import { dutyChips } from '@/features/posting/dutiesCard'
import type { Requirement } from '@/types/posting'
import { highlightRanges } from '@/utils/highlightTerms'

// 공고 상세 "주요 업무" 카드(WT-07). 위에서 아래로: 요구 역량 칩 → AI 3줄 요약(있을 때만) → 원문(6줄까지, 더 보기/접기).
// 원문은 PostingDutyBody 가 소제목·목록·문단으로 나눠 그리고, 6줄 접기는 BaseClampText 가 한다.
// 요구 역량 이름이 원문에서 굵게 보이고, 이름이 원문에 없는 요구 역량은 원문 인용 자리가 굵게 보인다.
interface Props {
  body: string
  aiSummary: string | null
  requirements: Requirement[]
  /** 원문에서 굵게 할 이름(요구 역량·기술명) */
  terms: string[]
}

const props = defineProps<Props>()

const chips = computed(() => dutyChips(props.requirements))
const ranges = computed(() => highlightRanges(props.body, props.requirements, props.terms))
const summaryLines = computed(() =>
  (props.aiSummary ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean),
)
</script>

<template>
  <BaseCard title="주요 업무" padding="lg">
    <div class="flex flex-col gap-4">
      <ul v-if="chips.length" class="flex flex-wrap gap-1.5" aria-label="요구 역량">
        <li v-for="chip in chips" :key="chip.name" class="max-w-full min-w-0">
          <BaseChip :tone="chip.required ? 'primary' : 'neutral'">{{ chip.name }}</BaseChip>
        </li>
      </ul>

      <section
        v-if="summaryLines.length"
        class="flex flex-col gap-2 rounded-dialog bg-primary-50 px-4 py-3"
        aria-label="AI 요약"
      >
        <p class="text-xs font-bold text-primary-800">AI 요약</p>
        <ol class="flex list-decimal flex-col gap-1 pl-5 text-sm leading-relaxed text-ink">
          <li v-for="line in summaryLines" :key="line" class="break-words">{{ line }}</li>
        </ol>
        <p class="text-xs text-ink-muted">AI가 원문을 요약했어요. 정확한 내용은 아래 원문을 확인해 주세요.</p>
      </section>

      <BaseClampText class="text-sm leading-relaxed break-words text-ink" :text="body">
        <PostingDutyBody :body="body" :ranges="ranges" />
      </BaseClampText>
    </div>
  </BaseCard>
</template>
