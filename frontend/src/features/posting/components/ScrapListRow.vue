<script setup lang="ts">
import { computed } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import DeadlineBadge from '@/components/posting/DeadlineBadge.vue'
import { savedPostingRoute } from '@/features/posting/savedPosting'
import type { Scrap } from '@/types/posting'
import { formatMonthDay } from '@/utils/formatDate'

// S-21 관심 공고 한 줄(디자인 목업 v2): 남은 날 · 회사와 제목 · 마감과 메모, 오른쪽에 메모·해제. 제목·회사·마감일은 저장할 때의 사본이다.
interface Props {
  item: Scrap
  /** 지원 상태에 적은 메모. 아직 못 불러왔으면 null 이고 메모 버튼을 잠근다. */
  memo: string | null
}

const { item, memo } = defineProps<Props>()
defineEmits<{ (e: 'memo'): void; (e: 'delete'): void }>()

const detail = computed(() =>
  [
    item.expiresAt ? `마감 ${formatMonthDay(item.expiresAt.slice(0, 10))}` : '상시 채용',
    memo && `메모: ${memo}`,
  ]
    .filter(Boolean)
    .join(' · '),
)
</script>

<template>
  <article class="flex flex-wrap items-center gap-x-4 gap-y-2.5 px-4.5 py-3.5">
    <DeadlineBadge
      class="w-18 shrink-0 justify-center"
      :end-date="item.expiresAt"
      :expired="item.expired"
    />
    <div class="flex min-w-0 flex-1 basis-40 flex-col gap-0.5">
      <h2 class="text-md font-semibold wrap-anywhere text-ink">
        <RouterLink
          class="line-clamp-2 text-ink no-underline hover:text-primary-600"
          :to="savedPostingRoute(item)"
          >{{ [item.company, item.title].filter(Boolean).join(' · ') }}</RouterLink
        >
      </h2>
      <p class="truncate text-xs text-ink-soft">
        <template v-if="item.livePostingId">공공기관 · </template>{{ detail }}
      </p>
    </div>
    <div class="ml-auto flex shrink-0 gap-2">
      <BaseButton
        variant="secondary"
        size="sm"
        :disabled="memo === null"
        :aria-label="`${item.title} 메모`"
        @click="$emit('memo')"
        >메모</BaseButton
      >
      <BaseButton
        variant="secondary"
        size="sm"
        :aria-label="`${item.title} 해제`"
        @click="$emit('delete')"
        >해제</BaseButton
      >
    </div>
  </article>
</template>
