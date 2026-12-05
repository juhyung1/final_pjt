<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import SharedExperienceList from '@/features/share/components/SharedExperienceList.vue'
import SharedScoreCard from '@/features/share/components/SharedScoreCard.vue'
import { useSharedResult } from '@/features/share/composables/useSharedResult'
import { RANKING_NOTE, dateTimeText } from '@/api/shares'

// S-32 공유 결과 보기 (JL15, 공개). 로그인 없이 링크(/shared/토큰)로 연다. 읽기 전용이다.
// 화면에는 주인이 허용한 값만 온다: 직무·기간·두 점수·4분면(또는 보류 이유)·근거 개수, 주인이 켰다면 근거 경험.
// 불러오기와 검색·referrer 차단 태그는 useSharedResult 가 맡는다.
const { loading, result, failure, quadrant, isHold, isStale, load } = useSharedResult()
</script>

<template>
  <div class="mx-auto flex w-full max-w-160 flex-col gap-4">
    <div v-if="loading" class="flex justify-center p-10" role="status">
      <BaseSpinner size="lg" label="불러오는 중" />
    </div>

    <BaseCard v-else-if="failure">
      <div class="flex flex-col items-center gap-3 px-2 py-6 text-center" :data-kind="failure.kind">
        <h1 class="font-heading text-title-sm font-bold text-ink">공유 링크</h1>
        <p class="text-body-md text-ink-muted" role="alert">{{ failure.message }}</p>
        <BaseButton v-if="failure.retry" variant="secondary" @click="load">다시 시도</BaseButton>
      </div>
    </BaseCard>

    <template v-else-if="result">
      <header class="flex flex-col gap-1">
        <p class="text-body-sm text-ink-muted">멘토에게 공유된 직무 분석 (읽기 전용)</p>
        <h1 class="font-heading text-display font-bold text-ink">{{ result.jobRoleName }}</h1>
        <p class="flex flex-wrap gap-x-4 gap-y-1 text-body-sm text-ink-muted">
          <span>{{ result.sharedBy }}님이 공유했어요</span>
          <span>
            기간
            <time :datetime="result.periodStart">{{ result.periodStart }}</time>
            ~
            <time :datetime="result.periodEnd">{{ result.periodEnd }}</time>
          </span>
        </p>
      </header>

      <p
        v-if="isStale"
        class="rounded-row bg-notice-soft px-4 py-3 text-body-sm text-notice-ink"
        role="status"
      >
        작성 뒤 기록이 바뀌었어요. 지금 값과 다를 수 있어요.
      </p>

      <SharedScoreCard :result="result" :is-hold="isHold" :quadrant="quadrant" />
      <SharedExperienceList v-if="result.experiences" :experiences="result.experiences" />

      <p class="text-body-sm text-ink-muted">{{ RANKING_NOTE }}</p>
      <p class="text-body-sm text-ink-muted">
        이 링크는 {{ dateTimeText(result.expiresAt) }}까지 볼 수 있어요.
      </p>
    </template>
  </div>
</template>
