<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import SharedExperienceList from '@/features/share/components/SharedExperienceList.vue'
import SharedScoreCard from '@/features/share/components/SharedScoreCard.vue'
import { useSharedResult } from '@/features/share/composables/useSharedResult'
import { STALE_NOTICE, dateTimeText } from '@/api/shares'

// S-32 공유 결과 보기 (JL15, 공개). 로그인 없이 링크(/shared/토큰)로 연다. 읽기 전용이다.
// 화면에는 주인이 허용한 값만 온다: 직무·기간·두 점수·4분면(또는 보류 이유)·근거 개수, 주인이 켰다면 근거 경험.
// 불러오기와 검색·referrer 차단 태그는 useSharedResult 가 맡는다.
const { loading, result, failure, isHold, isStale, load } = useSharedResult()
</script>

<template>
  <div class="mx-auto flex w-full max-w-263 flex-col gap-6">
    <!-- 머리글, 점수 두 칸(4분면·근거 개수), 근거 경험 목록 순서를 실제 화면과 같게 둔다. -->
    <BaseSkeletonArea v-if="loading" class="flex flex-col gap-6">
      <div class="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div class="flex min-w-0 flex-col gap-1.5">
          <BaseSkeleton size-class="h-7 w-72" />
          <BaseSkeleton size-class="h-5 w-48" />
        </div>
        <BaseSkeleton size-class="h-5 w-14" />
      </div>
      <div class="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
        <BaseSkeleton shape="block" size-class="h-116" />
        <BaseSkeleton shape="block" size-class="h-71" />
      </div>
      <BaseSkeleton shape="block" size-class="h-141 lg:h-78" />
    </BaseSkeletonArea>

    <BaseCard v-else-if="failure" radius="lg">
      <div class="flex flex-col items-center gap-3 px-2 py-6 text-center" :data-kind="failure.kind">
        <h1 class="font-heading text-title-sm font-bold text-ink">공유 링크</h1>
        <p class="text-body-md text-ink-muted" role="alert">{{ failure.message }}</p>
        <BaseButton v-if="failure.retry" variant="secondary" @click="load">다시 시도</BaseButton>
        <BaseButton :to="{ name: 'Home' }" variant="secondary">처음으로</BaseButton>
      </div>
    </BaseCard>

    <template v-else-if="result">
      <header class="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div class="flex min-w-0 flex-col gap-1.5">
          <h1 class="font-heading text-title-lg wrap-anywhere text-ink">
            {{ result.sharedBy }}님의 {{ result.jobRoleName }} 분석
          </h1>
          <p class="text-sm text-ink-muted">
            <time :datetime="result.periodStart">{{ result.periodStart }}</time> ~
            <time :datetime="result.periodEnd">{{ result.periodEnd }}</time>
          </p>
        </div>
        <p class="text-sm text-ink-muted">읽기 전용</p>
      </header>

      <p
        v-if="isStale"
        class="rounded-row bg-warning-50 px-4 py-3 text-sm text-warning-600"
        role="status"
      >
        {{ STALE_NOTICE }}
      </p>

      <SharedScoreCard :result="result" :is-hold="isHold" />
      <SharedExperienceList v-if="result.experiences" :experiences="result.experiences" />

      <p class="text-xs text-ink-muted">
        참고 값이며 직무 순위가 아니에요 · {{ dateTimeText(result.expiresAt) }}까지 ·
        <RouterLink class="font-semibold text-primary-600" :to="{ name: 'Home' }"
          >fitroute로 나도 만들어 보기</RouterLink
        >
      </p>
    </template>
  </div>
</template>
