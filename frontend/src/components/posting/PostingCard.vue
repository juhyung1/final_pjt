<script setup lang="ts">
import { computed } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseValueBar from '@/components/common/BaseValueBar.vue'
import { useRoutePrefetch } from '@/composables/useRoutePrefetch'
import { markViewTransition, viewTransitionName } from '@/composables/useViewTransition'
import ScrapHeartButton from '@/features/posting/components/ScrapHeartButton.vue'
import { requirementGroups } from '@/features/posting/postingView'
import type { Posting } from '@/types/posting'
import DeadlineBadge from './DeadlineBadge.vue'

// S-19 등록 공고 카드(안쪽 18, 간격 10): 머리(회사 · 직무 칩 · 마감 칩 · 관심 공고 하트) · 제목 · 요구 역량 줄("필수 [Java 외 2개] 우대 [Docker]").
// 하트만 저장·취소이고, 카드의 나머지는 어디를 눌러도 S-20 으로 간다.
interface Props {
  posting: Posting
  /** 추천순일 때 일치율을 보여 준다 */
  showMatch?: boolean
}

const { posting, showMatch = false } = defineProps<Props>()

// 카드를 누르면 제목이 상세 제목으로 이어지게 이름을 붙인다(composables/useViewTransition.ts)
function onOpen(e: MouseEvent) {
  markViewTransition(
    e.currentTarget as Element,
    viewTransitionName('posting', posting.id),
    'PostingDetail',
  )
}

// 마우스를 올리거나 초점이 들어오면 상세 화면 코드를 미리 받아 둔다
const { prefetch } = useRoutePrefetch()
const detailTo = computed(() => ({ name: 'PostingDetail', params: { id: posting.id } }))

const groups = computed(() => requirementGroups(posting.requirements))
// 일치율은 추천순에서만 서버가 준다. 값이 없으면 막대를 그리지 않는다.
const matchPercent = computed(() =>
  showMatch && posting.matchRate !== null ? Math.round(posting.matchRate * 100) : null,
)

const LABEL_TONES = {
  REQUIRED: 'text-danger-600',
  PREFERRED: 'text-primary-800',
  UNSPECIFIED: 'text-ink-soft',
} as const
</script>

<template>
  <BaseCard
    as="article"
    padding="sm"
    gap="tight"
    class="relative transition duration-fast ease-out-soft hover:-translate-y-0.5 hover:shadow-sm has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary-600"
    @mouseenter="prefetch(detailTo)"
    @focusin="prefetch(detailTo)"
  >
    <div class="flex items-start gap-2">
      <div class="flex min-w-0 flex-1 flex-wrap items-center gap-2">
        <span class="min-w-0 text-label font-semibold wrap-anywhere text-ink-soft">{{
          posting.company
        }}</span>
        <BaseChip v-if="posting.jobRoleName" class="min-w-0">{{ posting.jobRoleName }}</BaseChip>
      </div>
      <div class="flex shrink-0 items-center gap-1">
        <DeadlineBadge :end-date="posting.expiresAt" :expired="posting.expired" />
        <ScrapHeartButton
          class="-my-2.5 -mr-2.5"
          :posting="{ kind: 'posted', id: posting.id, scrapId: posting.scrapId }"
        />
      </div>
    </div>
    <h2 class="text-md font-semibold break-words text-ink">
      <!-- 카드 어디를 눌러도 상세로 가도록 링크를 카드 전체로 넓힌다(after 가상 요소). -->
      <RouterLink
        class="text-ink no-underline after:absolute after:inset-0 focus-visible:outline-none"
        :to="{ name: 'PostingDetail', params: { id: posting.id } }"
        @click="onOpen"
      >
        {{ posting.title }}
      </RouterLink>
    </h2>
    <div v-if="groups.length" class="flex flex-wrap items-center gap-x-3.5 gap-y-1">
      <!-- 이름표와 칩이 다른 줄로 갈라지지 않게 묶음째 줄을 바꾼다 -->
      <span
        v-for="group in groups"
        :key="group.type"
        class="inline-flex max-w-full min-w-0 items-center gap-1.5"
      >
        <span :class="['shrink-0 text-xs font-bold', LABEL_TONES[group.type]]">{{
          group.label
        }}</span>
        <BaseChip class="min-w-0" :tone="group.type === 'PREFERRED' ? 'primary' : 'neutral'">
          {{ group.summary }}
        </BaseChip>
      </span>
    </div>
    <p v-else class="text-sm text-ink-muted">요구 역량을 검수하고 있어요</p>
    <div v-if="matchPercent !== null" class="flex items-center gap-2.5 text-xs">
      <span class="shrink-0 text-ink-soft">내 기록 일치</span>
      <span
        class="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-neutral-100"
        aria-hidden="true"
      >
        <BaseValueBar class="bg-primary-600" :percent="matchPercent" />
      </span>
      <strong class="shrink-0 font-component font-bold text-primary-700 tabular-nums"
        >{{ matchPercent }}%</strong
      >
    </div>
  </BaseCard>
</template>
