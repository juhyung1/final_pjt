<script setup lang="ts">
import { computed } from 'vue'
import { useRoutePrefetch } from '@/composables/useRoutePrefetch'
import { experienceTitle } from '@/utils/experienceTitle'
import { formatMonthDay } from '@/utils/formatDate'
import { formatPeriod } from '@/utils/experiencePeriod'
import CompetencyTagList from '@/components/record/CompetencyTagList.vue'
import ExperienceTypeBadge from '@/components/record/ExperienceTypeBadge.vue'
import type { Experience } from '@/types/experience'

// S-06 목록의 기록 한 줄. 카드 어디를 눌러도 상세로 가도록 링크를 카드 전체로 넓힌다(after 가상 요소).
interface Props {
  item: Experience
}

const { item } = defineProps<Props>()

// 마우스를 올리거나 초점이 들어오면 상세 화면 코드를 미리 받아 둔다
const { prefetch } = useRoutePrefetch()
// 기간이 있으면 시작일 아래에 "~ 12/05" 또는 "~ 진행 중"을 덧붙인다(전체 기간은 마우스를 올리면 title 로 보인다).
const endLabel = computed(() => {
  if (item.ongoing) return '~ 진행 중'
  return item.endDate && item.endDate !== item.doneDate ? `~ ${formatMonthDay(item.endDate)}` : ''
})
const detailTo = computed(() => ({ name: 'ExperienceDetail', params: { id: item.id } }))
</script>

<template>
  <article
    class="relative flex items-center gap-4 rounded-lg border border-line-card bg-white p-4.5"
    @mouseenter="prefetch(detailTo)"
    @focusin="prefetch(detailTo)"
  >
    <time
      class="w-16 shrink-0 text-center text-body-md font-bold text-primary-800"
      :datetime="item.doneDate"
      :title="formatPeriod(item)"
    >
      {{ formatMonthDay(item.doneDate) }}
      <span v-if="endLabel" class="block text-xs font-medium text-ink-muted">{{ endLabel }}</span>
    </time>
    <div class="flex min-w-0 flex-1 flex-col gap-1.5">
      <div class="flex min-w-0 items-center gap-2">
        <ExperienceTypeBadge :type="item.type" />
        <h2 class="min-w-0 text-md font-semibold text-ink">
          <RouterLink
            class="line-clamp-1 text-ink no-underline after:absolute after:inset-0"
            :to="{ name: 'ExperienceDetail', params: { id: item.id } }"
          >
            {{ experienceTitle(item) }}
          </RouterLink>
        </h2>
      </div>
      <CompetencyTagList :tags="item.competencies" />
    </div>
    <span class="shrink-0 text-title-lg text-ink-faint" aria-hidden="true">›</span>
  </article>
</template>
