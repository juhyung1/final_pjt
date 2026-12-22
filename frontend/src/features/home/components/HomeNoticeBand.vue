<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import type { HomeNotice } from '@/types/home'

// 홈 안내 띠(디자인 목업 v2): 연한 파랑 상자 안에 한 줄씩 "안내 · 문구"와 오른쪽 작은 버튼. 주황은 마감·경고에만 쓴다.
// 다시 분석하기·첫 경험 기록·체크아웃 남기기·새 맞춤 공고가 모두 같은 모양이다.
interface Props {
  notices: HomeNotice[]
}

defineProps<Props>()
</script>

<template>
  <ul
    class="flex flex-col divide-y divide-primary-100 rounded-md border border-primary-100 bg-primary-50 px-4.5"
    aria-label="안내"
  >
    <li
      v-for="notice in notices"
      :key="notice.key"
      class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3"
    >
      <p class="min-w-0 flex-1 basis-60 text-sm wrap-anywhere text-ink">
        <b class="font-bold">안내</b> · {{ notice.text }}
        <span v-if="notice.detail" class="ml-1.5 text-ink-soft">{{ notice.detail }}</span>
      </p>
      <BaseButton v-if="notice.to" variant="secondary" size="sm" :to="notice.to">
        {{ notice.actionLabel }}
      </BaseButton>
    </li>
  </ul>
</template>
