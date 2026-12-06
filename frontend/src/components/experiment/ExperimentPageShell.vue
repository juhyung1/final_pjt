<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'
import BaseBackLink from '@/components/common/BaseBackLink.vue'

// 실험 상세·회고·비교 화면이 함께 쓰는 틀(본문 너비 1200, 간격 24). backTo 가 있으면 위에 "‹ 실험 목록" 뒤로 링크를 둔다.
interface Props {
  backTo?: RouteLocationRaw
  backLabel?: string
}

defineProps<Props>()
</script>

<template>
  <div class="flex w-full flex-col gap-6">
    <BaseBackLink v-if="backTo" :to="backTo">{{ backLabel }}</BaseBackLink>
    <slot />
  </div>
</template>
