<script setup lang="ts">
import { computed } from 'vue'
import { useRoutePrefetch } from '@/composables/useRoutePrefetch'
import { experienceTitle } from '@/utils/experienceTitle'
import { formatMonthDay } from '@/utils/formatDate'
import { formatPeriod } from '@/utils/experiencePeriod'
import CompetencyTagList from '@/components/record/CompetencyTagList.vue'
import ExperienceTypeBadge from '@/components/record/ExperienceTypeBadge.vue'
import type { CompetencyMark, Experience } from '@/types/experience'

// S-06 목록의 기록 한 줄(목업 v2): 왼쪽 날짜, 가운데 제목·역량 이름, 오른쪽 종류 칩. 줄 사이 선은 목록이 긋는다.
// 줄 어디를 눌러도 상세로 가도록 링크를 줄 전체로 넓힌다(after 가상 요소).
interface Props {
  item: Experience
  /** 역량 id → 직무별 색. 아직 모르면 비어 있다 */
  marks?: ReadonlyMap<number, CompetencyMark>
}

const { item, marks = undefined } = defineProps<Props>()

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
    class="relative flex items-center gap-4 px-4.5 py-4 transition-colors duration-base ease-out-soft focus-within:bg-neutral-50 hover:bg-neutral-50 max-md:gap-3 max-md:px-3.5"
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
      <h2 class="min-w-0 text-md font-semibold text-ink">
        <RouterLink
          class="line-clamp-1 text-ink no-underline after:absolute after:inset-0 max-md:line-clamp-2"
          :to="detailTo"
        >
          {{ experienceTitle(item) }}
        </RouterLink>
      </h2>
      <CompetencyTagList :tags="item.competencies" name-only :marks="marks" />
    </div>
    <ExperienceTypeBadge class="shrink-0" :type="item.type" />
  </article>
</template>
