<script setup lang="ts">
import { computed } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseCheckbox from '@/components/common/BaseCheckbox.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import { compareToggleLabel } from '@/features/jobCompare/jobCompareRules'
import { useRoutePrefetch } from '@/composables/useRoutePrefetch'
import type { JobRole } from '@/types/jobRole'

// S-17 직무 카드(안쪽 20, 간격 14): 이름 · 요약 · "핵심 역량" 칩(3개까지, 카드가 두 칸 이상으로 나뉘면 한 줄에 하나씩·한 칸이면 옆으로 이어서) · 아래 "자세히 →"(왼쪽)와 "공고 보기"(오른쪽).
// 카드 어디를 눌러도 상세로 가고, "공고 보기"와 오른쪽 위 "비교" 체크박스만 따로 눌린다.
// selectable 이면 D4 직무 비교에 담을 체크박스를 보인다(selected 는 담은 상태, locked 는 이미 두 개를 담아 더 못 담는 상태).
interface Props {
  job: JobRole
  selectable?: boolean
  selected?: boolean
  locked?: boolean
}

const { job, selectable = false, selected = false, locked = false } = defineProps<Props>()
defineEmits<{ (e: 'toggle'): void }>()

// 마우스를 올리거나 초점이 들어오면 상세 화면 코드를 미리 받아 둔다
const { prefetch } = useRoutePrefetch()
const detailTo = computed(() => ({ name: 'JobDetail', params: { id: job.id } }))

const MAX_CHIPS = 3
</script>

<template>
  <BaseCard
    as="article"
    padding="lg"
    gap="md"
    class="relative isolate h-full wrap-anywhere has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary-600"
    @mouseenter="prefetch(detailTo)"
    @focusin="prefetch(detailTo)"
  >
    <div class="flex items-start justify-between gap-3">
      <h2 class="min-w-0 font-heading text-title-lg text-ink">{{ job.name }}</h2>
      <!-- 카드 전체 링크 위에 올려서 따로 눌리게 한다. 모바일에서 넓어진 누르는 영역(44px)만큼 음수 여백을 줘 제목 줄 높이는 그대로 둔다. -->
      <BaseCheckbox
        v-if="selectable"
        class="relative z-10 shrink-0 py-0.5 max-md:-my-2"
        :model-value="selected"
        :disabled="locked"
        @update:model-value="$emit('toggle')"
      >
        <span class="sr-only">{{ compareToggleLabel(job.name) }}, </span>
        <span aria-hidden="true">비교</span>
      </BaseCheckbox>
    </div>
    <p class="text-sm text-ink-soft">{{ job.summary || job.description }}</p>
    <div v-if="job.coreCompetencies.length" class="flex flex-col gap-2">
      <p class="text-xs text-text-muted">핵심 역량</p>
      <ul
        class="flex flex-wrap items-start gap-2 sm:flex-col sm:flex-nowrap"
        aria-label="핵심 역량"
      >
        <li
          v-for="c in job.coreCompetencies.slice(0, MAX_CHIPS)"
          :key="c.competencyId"
          class="max-w-full min-w-0"
        >
          <BaseChip>{{ c.name }}</BaseChip>
        </li>
        <li v-if="job.coreCompetencies.length > MAX_CHIPS">
          <BaseChip tone="neutral">+{{ job.coreCompetencies.length - MAX_CHIPS }}</BaseChip>
        </li>
      </ul>
    </div>
    <div class="mt-auto flex items-center justify-between gap-3 text-label font-semibold">
      <RouterLink
        class="text-primary-600 no-underline after:absolute after:inset-0 focus-visible:outline-none"
        :to="{ name: 'JobDetail', params: { id: job.id } }"
      >
        자세히 →<span class="sr-only"> {{ job.name }}</span>
      </RouterLink>
      <!-- 카드 전체 링크 위에 올려서 따로 눌리게 한다. -->
      <RouterLink
        class="relative text-ink no-underline"
        :to="{ name: 'PostingList', query: { jobRoleId: String(job.id) } }"
      >
        공고 보기
      </RouterLink>
    </div>
  </BaseCard>
</template>
