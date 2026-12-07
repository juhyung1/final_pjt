<script setup lang="ts">
import BaseSkeleton from './BaseSkeleton.vue'

// 목록을 처음 불러오는 동안 카드 모양 자리 표시를 count 개 보여 준다. 낭독기에는 "불러오는 중" 한 줄만 읽힌다.
interface Props {
  count?: number
  itemClass?: string // 한 칸의 높이 등(토큰 클래스)
}

const { count = 3, itemClass = 'h-24' } = defineProps<Props>()
</script>

<template>
  <div role="status" class="flex flex-col gap-3.5">
    <span class="sr-only">불러오는 중</span>
    <BaseSkeleton v-for="n in count" :key="n" shape="block" :size-class="itemClass" />
  </div>
</template>
