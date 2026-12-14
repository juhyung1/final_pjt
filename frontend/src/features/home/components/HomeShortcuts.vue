<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'
import BaseIcon from '@/components/common/BaseIcon.vue'
import type { IconName } from '@/utils/icons'

// 홈 "바로가기"(Figma): 6칸. 아이콘 칸(36, primary-50), 제목 15px, 설명 12px. 채용 공고 설명의 건수는 새 맞춤 공고가 있을 때만 붙는다.
interface Props {
  matchedCount: number
}

const { matchedCount } = defineProps<Props>()

interface Shortcut {
  title: string
  text: string
  icon: IconName
  to: RouteLocationRaw
}

const shortcuts: Shortcut[] = [
  { title: '경험 기록', text: '오늘 한 일 남기기', icon: 'pencil', to: { name: 'ExperienceNew' } },
  { title: '직무 분석', text: '나와 가까운 직무 보기', icon: 'chart', to: { name: 'Analysis' } },
  { title: '실험실', text: '직무 실험 해보기 · PC', icon: 'flask', to: { name: 'ExperimentList' } },
  {
    title: '채용 공고',
    text: matchedCount > 0 ? `맞춤 공고 ${matchedCount}건 새로 도착` : '나에게 맞는 공고 찾기',
    icon: 'briefcase',
    to: { name: 'PostingList' },
  },
  { title: '내 일정', text: '실험·마감 일정 확인', icon: 'calendar', to: { name: 'Schedules' } },
  {
    title: '진행 기록',
    text: '하고 싶은 일 변화 보기',
    icon: 'activity',
    to: { name: 'AnalysisProgress' },
  },
]
</script>

<template>
  <section class="flex flex-col gap-4.5" aria-labelledby="home-shortcuts" data-tour="home-shortcuts">
    <h2 id="home-shortcuts" class="font-heading text-title-card text-ink">바로가기</h2>
    <ul class="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
      <li v-for="item in shortcuts" :key="item.title">
        <RouterLink
          class="flex h-full flex-col gap-2.5 rounded-dialog border border-line bg-surface p-4.5 no-underline transition-colors duration-fast ease-out-soft hover:bg-surface-soft"
          :to="item.to"
        >
          <span
            class="flex size-9 items-center justify-center rounded-row bg-primary-50 text-primary-600"
          >
            <BaseIcon :name="item.icon" />
          </span>
          <span class="text-body-md font-bold text-ink">{{ item.title }}</span>
          <span class="text-xs text-ink-soft">{{ item.text }}</span>
        </RouterLink>
      </li>
    </ul>
  </section>
</template>
