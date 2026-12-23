<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { seoulToday } from '@/api/challengeStreak'
import { toApiError } from '@/api/http'
import AiQuotaNotice from '@/components/ai/AiQuotaNotice.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import ExperienceTypeBadge from '@/components/record/ExperienceTypeBadge.vue'
import ActivityGrass from '@/features/progress/components/ActivityGrass.vue'
import { titlesByDate } from '@/features/progress/dayTitles'
import { buildGrass, grassTotal } from '@/features/progress/grass'
import { loadExperiences } from '@/features/progress/loadExperiences'
import type { Experience } from '@/types/experience'
import { experienceTitle } from '@/utils/experienceTitle'
import { formatMonthDay } from '@/utils/formatDate'

// 마이페이지 "활동 요약" 탭: 맨 위에 오늘 남은 AI 횟수와 공개 프로필로 가는 길, 그 아래 최근 6개월 기록 잔디와 최근 경험 5건.
interface Props {
  userId: number
}

defineProps<Props>()
const RECENT = 5
const experiences = ref<Experience[]>([])
const loading = ref(true)
const error = ref('')
const weeks = computed(() =>
  buildGrass(
    experiences.value.map((item) => item.doneDate),
    seoulToday(),
  ),
)

async function load() {
  loading.value = true
  error.value = ''
  try {
    experiences.value = await loadExperiences()
  } catch (e) {
    error.value = toApiError(e).message
  } finally {
    loading.value = false
  }
}
onMounted(load)
</script>

<template>
  <div class="flex flex-col gap-6">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <AiQuotaNotice />
      <RouterLink
        class="ml-auto text-label font-semibold text-primary-600"
        :to="{ name: 'UserProfile', params: { id: String(userId) } }"
        >내 공개 프로필 보기</RouterLink
      >
    </div>
    <section class="flex min-w-0 flex-col gap-3" aria-labelledby="me-grass">
      <h2 id="me-grass" class="flex items-baseline gap-2 font-heading text-title-sm text-ink">
        <span>{{ loading || error ? '기록' : `기록 ${grassTotal(weeks)}건` }}</span>
        <span class="font-body text-xs font-normal text-ink-muted">최근 6개월</span>
      </h2>
      <BaseSkeletonList v-if="loading" :count="1" item-class="h-36" />
      <p v-else-if="error" class="flex items-center gap-3 text-sm text-danger-ink" role="alert">
        {{ error }}
        <BaseButton variant="secondary" size="sm" @click="load">다시 시도</BaseButton>
      </p>
      <ActivityGrass v-else is-compact :weeks="weeks" :titles="titlesByDate(experiences)" />
    </section>

    <section v-if="!error" class="flex flex-col gap-1" aria-labelledby="me-recent">
      <div class="flex items-baseline justify-between gap-2">
        <h2 id="me-recent" class="font-heading text-title-sm text-ink">최근 경험</h2>
        <RouterLink
          class="text-label font-semibold text-primary-600"
          :to="{ name: 'ExperienceList' }"
          >전체 보기</RouterLink
        >
      </div>
      <BaseSkeletonList v-if="loading" :count="1" item-class="h-60" />
      <BaseEmpty v-else-if="!experiences.length" message="아직 기록이 없어요.">
        <BaseButton variant="create" :to="{ name: 'ExperienceNew' }">첫 경험 기록하기</BaseButton>
      </BaseEmpty>
      <ul v-else class="flex flex-col divide-y divide-line-soft">
        <li
          v-for="item in experiences.slice(0, RECENT)"
          :key="item.id"
          class="flex items-center gap-3 py-3"
        >
          <time
            class="w-14 shrink-0 text-xs text-ink-soft tabular-nums"
            :datetime="item.doneDate"
            >{{ formatMonthDay(item.doneDate) }}</time
          >
          <RouterLink
            class="min-w-0 flex-1 truncate text-body-md font-semibold text-ink no-underline hover:text-primary-600"
            :to="{ name: 'ExperienceDetail', params: { id: String(item.id) } }"
            >{{ experienceTitle(item) }}</RouterLink
          >
          <ExperienceTypeBadge v-if="item.type" :type="item.type" class="shrink-0" />
        </li>
      </ul>
    </section>
  </div>
</template>
