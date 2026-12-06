<script setup lang="ts">
import BaseIcon from '@/components/common/BaseIcon.vue'
import type { HomeNotice } from '@/types/home'

// 홈 안내 띠(Figma "맞춤 공고 알림 배너"): 연한 coral 바탕, 흰 원 안의 종 아이콘, 굵은 문구 + 보조 설명, 오른쪽 이동 링크.
// 새 맞춤 공고뿐 아니라 "첫 경험을 기록해 볼까요?", "체크인 남기기" 같은 다른 안내도 같은 모양으로 보인다.
interface Props {
  notices: HomeNotice[]
}

defineProps<Props>()
</script>

<template>
  <ul class="flex flex-col gap-2" aria-label="안내">
    <li
      v-for="notice in notices"
      :key="notice.key"
      class="flex flex-wrap items-center gap-x-3.5 gap-y-2 rounded-dialog bg-coral-50 px-5 py-3.5"
    >
      <span
        class="flex size-8.5 shrink-0 items-center justify-center rounded-full bg-white text-coral-600"
      >
        <BaseIcon name="bell" />
      </span>
      <p class="min-w-0 flex-1 basis-60 text-body-md wrap-anywhere text-ink">
        <strong class="font-bold">{{ notice.text }}</strong>
        <span v-if="notice.detail" class="ml-2.5 text-sm text-ink-soft">{{ notice.detail }}</span>
      </p>
      <RouterLink
        v-if="notice.to"
        class="shrink-0 text-sm font-bold text-coral-600"
        :to="notice.to"
      >
        {{ notice.actionLabel }} →
      </RouterLink>
    </li>
  </ul>
</template>
