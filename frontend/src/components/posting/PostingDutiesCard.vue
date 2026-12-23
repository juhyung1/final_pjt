<script setup lang="ts">
import { computed, ref } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseClampText from '@/components/common/BaseClampText.vue'
import PostingDutyBody from '@/components/posting/PostingDutyBody.vue'
import { dutyChips } from '@/features/posting/dutiesCard'
import type { Requirement } from '@/types/posting'
import { highlightRanges } from '@/utils/highlightTerms'

// 공고 상세 "주요 업무" 카드(WT-07). 위에서 아래로: AI 3줄 요약(있을 때만) → 요구 역량 이름(작은 글) → 원문.
// 요약이 있으면 원문은 "원문 펼치기"로 보고(12/23), 없으면 6줄까지 보이고 더보기/접기.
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

const isBodyOpen = ref(false)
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
      <section v-if="summaryLines.length" class="flex flex-col gap-2" aria-label="AI 요약">
        <p class="text-xs font-semibold text-primary-600">AI 요약</p>
        <ol class="flex list-decimal flex-col gap-1.5 pl-5 text-body-md leading-relaxed text-ink">
          <li v-for="line in summaryLines" :key="line" class="break-words">{{ line }}</li>
        </ol>
        <p class="text-xs text-ink-muted">
          AI가 원문을 요약했어요. 정확한 내용은 아래 원문을 확인해 주세요.
        </p>
      </section>

      <p v-if="chips.length" class="text-xs leading-relaxed wrap-anywhere text-ink-muted">
        <span class="font-semibold text-ink-soft">요구 역량</span>
        {{ chips.map((chip) => chip.name).join(' · ') }}
      </p>

      <!-- 요약이 있으면 원문은 눌러서 보고, 없으면 원문 앞부분을 바로 보인다 -->
      <template v-if="summaryLines.length">
        <button
          type="button"
          class="self-start rounded-sm text-sm font-semibold text-primary-600 hover:underline"
          :aria-expanded="isBodyOpen"
          aria-controls="posting-original"
          @click="isBodyOpen = !isBodyOpen"
        >
          {{ isBodyOpen ? '원문 접기' : '원문 펼치기' }}
        </button>
        <div
          v-show="isBodyOpen"
          id="posting-original"
          class="border-t border-line-soft pt-4 text-sm leading-relaxed break-words text-ink"
        >
          <PostingDutyBody :body="body" :ranges="ranges" />
        </div>
      </template>
      <BaseClampText v-else class="text-sm leading-relaxed break-words text-ink" :text="body">
        <PostingDutyBody :body="body" :ranges="ranges" />
      </BaseClampText>
    </div>
  </BaseCard>
</template>
