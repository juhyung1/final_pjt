<script setup lang="ts">
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import ExperienceTypeBadge from '@/components/record/ExperienceTypeBadge.vue'
import type { HomeExperience } from '@/types/home'
import { experienceTitle } from '@/utils/experienceTitle'
import HomeCardHeader from './HomeCardHeader.vue'

// 홈 "최근 기록"(디자인 목업 v2): 최근 경험 기록 3건을 "날짜 · 제목 · 종류" 한 줄씩. 제목을 아직 못 받았으면 한 일 첫 줄을 쓴다.
interface Props {
  items: HomeExperience[]
  titles: Record<number, string>
}

const { titles } = defineProps<Props>()
const router = useRouter()

const shortDate = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`
</script>

<template>
  <BaseCard radius="lg" gap="md" class="min-w-0">
    <template #header>
      <HomeCardHeader title="최근 기록" link-label="전체" :to="{ name: 'ExperienceList' }" />
    </template>
    <ul v-if="items.length" class="flex flex-col">
      <li
        v-for="item in items"
        :key="item.id"
        class="flex items-center gap-3 border-b border-line-soft py-3 first:pt-0 last:border-b-0 last:pb-0"
      >
        <time
          class="w-10 shrink-0 font-component text-xs text-ink-soft tabular-nums"
          :datetime="item.doneDate"
          >{{ shortDate(item.doneDate) }}</time
        >
        <RouterLink
          class="min-w-0 flex-1 truncate text-body-md font-semibold text-ink no-underline hover:text-primary-600"
          :to="{ name: 'ExperienceDetail', params: { id: String(item.id) } }"
        >
          {{ titles[item.id] ?? experienceTitle(item) }}
        </RouterLink>
        <ExperienceTypeBadge v-if="item.type" :type="item.type" class="shrink-0" />
      </li>
    </ul>
    <BaseEmpty v-else message="아직 기록이 없어요.">
      <BaseButton variant="create" @click="router.push({ name: 'ExperienceNew' })"
        >첫 경험 기록하기</BaseButton
      >
    </BaseEmpty>
  </BaseCard>
</template>
