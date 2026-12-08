<script setup lang="ts">
import { computed } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import LoadingSwap from '@/components/common/LoadingSwap.vue'
import LoadError from '@/components/record/LoadError.vue'
import HomeAnalysisCard from '@/features/home/components/HomeAnalysisCard.vue'
import HomeBackupCards from '@/features/home/components/HomeBackupCards.vue'
import HomeCheckinCard from '@/features/home/components/HomeCheckinCard.vue'
import HomeGreeting from '@/features/home/components/HomeGreeting.vue'
import HomeNoticeBand from '@/features/home/components/HomeNoticeBand.vue'
import HomePostingsCard from '@/features/home/components/HomePostingsCard.vue'
import HomeProgressCard from '@/features/home/components/HomeProgressCard.vue'
import HomeScheduleCard from '@/features/home/components/HomeScheduleCard.vue'
import HomeShortcuts from '@/features/home/components/HomeShortcuts.vue'
import OnboardingModal from '@/features/onboarding/components/OnboardingModal.vue'
import { useHome } from '@/features/home/composables/useHome'
import { useHomeExtras } from '@/features/home/composables/useHomeExtras'
import { useAuthStore } from '@/stores/auth'

// S-05 홈. 불러오기는 useHome(GET /home)과 useHomeExtras(분석·체크인·일정·관심 공고 수)가 맡고 이 파일은 카드를 조립한다.
const auth = useAuthStore()
const { home, loading, error, hasNotices, load } = useHome()
const extras = useHomeExtras()

// 기록이 하나도 없고 분석도 없으면 첫 방문 화면(S-05 · 첫 방문)이다.
const firstVisit = computed(
  () => !!home.value && !home.value.recentExperiences.length && !extras.jobScores.value.length,
)
// 체크인은 기록 상세의 창에서 남긴다. 가장 최근 기록으로 열고, 기록이 없으면 새 기록 쓰기로 보낸다.
const latest = computed(() => home.value?.recentExperiences[0] ?? null)
const checkinTo = computed(() =>
  latest.value
    ? {
        name: 'ExperienceDetail',
        params: { id: String(latest.value.id) },
        query: { checkin: 'new' },
      }
    : { name: 'ExperienceNew' },
)
const featured = computed(
  () => home.value?.retroExperiments[0] ?? home.value?.ongoingExperiments[0] ?? null,
)
</script>

<template>
  <div class="flex flex-col gap-6">
    <LoadingSwap :loading="loading && !home" class="flex flex-col gap-6">
      <template #skeleton><BaseSkeletonList :count="2" item-class="h-40" /></template>

      <!-- 홈 API 가 없는 서버(배포 시점 차이 등)는 404 를 준다. 오류 대신 주요 화면 바로가기를 보여 준다. -->
      <BaseCard v-if="error && error.status === 404" title="바로가기">
        <p class="text-sm text-ink-muted">
          홈 요약은 아직 준비 중이에요. 아래에서 바로 시작할 수 있어요.
        </p>
        <ul class="flex flex-wrap gap-x-4 gap-y-2 text-sm font-semibold text-primary-600">
          <li><RouterLink :to="{ name: 'ExperienceNew' }">경험 기록하기</RouterLink></li>
          <li><RouterLink :to="{ name: 'ExperienceList' }">내 기록 보기</RouterLink></li>
          <li><RouterLink :to="{ name: 'ExperimentList' }">내 실험 보기</RouterLink></li>
          <li><RouterLink :to="{ name: 'PostingList' }">공고 검색하기</RouterLink></li>
        </ul>
      </BaseCard>

      <LoadError v-else-if="error" :message="error.message" :request-id="error.requestId">
        <BaseButton variant="secondary" @click="load">다시 시도</BaseButton>
      </LoadError>

      <template v-else-if="home">
        <HomeGreeting
          :nickname="auth.user?.nickname ?? ''"
          :date-label="extras.dateLabel"
          :first-visit="firstVisit"
          :checkin-to="checkinTo"
        />
        <HomeNoticeBand v-if="hasNotices" :notices="home.notices" />
        <div class="flex flex-col gap-4 lg:flex-row">
          <HomeAnalysisCard
            :scores="extras.jobScores.value"
            :date-text="extras.analysisText.value"
            :strength-tags="home.strengthTags"
          />
          <HomeCheckinCard
            :week="extras.week.value"
            :streak="extras.streak.value"
            :to="checkinTo"
          />
        </div>
        <div class="flex flex-col gap-4 lg:flex-row">
          <HomeProgressCard :experiment="featured" :today="extras.today" />
          <HomeScheduleCard :rows="extras.scheduleRows.value" />
          <HomePostingsCard :items="home.savedPostings" :total="extras.scrapTotal.value" />
        </div>
        <HomeShortcuts :matched-count="home.matchedCount" />
        <HomeBackupCards :home="home" />
      </template>
    </LoadingSwap>

    <OnboardingModal />
  </div>
</template>
