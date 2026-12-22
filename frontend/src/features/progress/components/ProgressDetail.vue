<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import type { Experience } from '@/types/experience'
import { experienceTitle } from '@/utils/experienceTitle'
import type { PlotPoint, ProgressTab } from '../types/progress'

// Figma "선택한 기록": 날짜 라벨, 큰 값, 한 줄 설명, 구분선, 안내 문구, 다시 분석으로 돌아가기.
// 고른 날짜의 경험 기록 제목은 안내 문구 아래에 링크로 이어 붙인다(Figma: "선택한 시점의 경험과 작업을 여기에 표시해요").
interface Props {
  tab: ProgressTab
  selected: PlotPoint
  experiences: Experience[]
}

defineProps<Props>()
</script>

<template>
  <aside
    class="flex min-w-0 flex-col min-[1440px]:w-56 min-[1440px]:shrink-0 items-start gap-4 wrap-anywhere"
    aria-live="polite"
  >
    <BaseChip class="rounded-sm px-2.25 py-0.75">{{ selected.label }}</BaseChip>
    <p class="font-heading text-hero-lg tracking-tighter text-ink">
      {{ tab === 'activity' ? `${selected.count}건` : `${selected.value}점` }}
    </p>
    <p class="text-body-md text-ink-soft">
      {{
        tab === 'activity'
          ? `경험 기록 ${selected.count}건을 남겼어요.`
          : `체크아웃 ${selected.count}건의 다시 하고 싶은 정도 평균이에요.`
      }}
    </p>
    <hr class="w-full border-t border-line" />
    <p class="text-body-md font-semibold text-ink">그래프의 막대를 눌러 보세요</p>
    <p class="text-label text-ink-soft">선택한 시점의 경험과 작업을 여기에 표시해요.</p>
    <ul v-if="experiences.length" class="flex w-full flex-col gap-2">
      <li v-for="e in experiences" :key="e.id">
        <RouterLink
          class="line-clamp-1 text-sm font-semibold text-primary-600"
          :to="{ name: 'ExperienceDetail', params: { id: e.id } }"
        >
          {{ experienceTitle(e) }}
        </RouterLink>
      </li>
    </ul>
    <BaseButton variant="secondary" :to="{ name: 'Analysis' }"> 다시 분석으로 돌아가기 </BaseButton>
  </aside>
</template>
