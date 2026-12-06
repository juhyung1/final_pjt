<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import HomeExperimentCard from '@/features/home/components/HomeExperimentCard.vue'
import HomeNotices from '@/features/home/components/HomeNotices.vue'
import HomePostingsCard from '@/features/home/components/HomePostingsCard.vue'
import HomeRecentCard from '@/features/home/components/HomeRecentCard.vue'
import OnboardingModal from '@/features/onboarding/components/OnboardingModal.vue'
import { useHome } from '@/features/home/composables/useHome'

// S-05 홈. 불러오기는 useHome 이 맡고 이 파일은 카드를 조립한다.
const { home, loading, error, hasNotices, load } = useHome()
</script>

<template>
  <div class="flex flex-col gap-4">
    <h1 class="font-heading text-display font-bold text-ink">홈</h1>

    <div v-if="loading && !home" class="flex justify-center p-6"><BaseSpinner size="lg" /></div>

    <!-- 홈 API 가 없는 서버(배포 시점 차이 등)는 404 를 준다. 오류 대신 주요 화면 바로가기를 보여 준다. -->
    <BaseCard v-else-if="error && error.status === 404" title="바로가기">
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
      <HomeNotices v-if="hasNotices" :notices="home.notices" />

      <div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <HomeRecentCard :items="home.recentExperiences" />
        <HomeExperimentCard kind="planned" :items="home.ongoingExperiments" />
        <HomeExperimentCard kind="retro" :items="home.retroExperiments" />
        <HomePostingsCard :items="home.savedPostings" />
      </div>
    </template>

    <OnboardingModal />
  </div>
</template>
