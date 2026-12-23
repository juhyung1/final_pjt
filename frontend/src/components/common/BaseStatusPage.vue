<script setup lang="ts">
import { useGoBack } from '@/composables/useGoBack'
import BaseButton from './BaseButton.vue'
import BaseTextButton from './BaseTextButton.vue'

// 화면 전체가 안내 하나인 상태 화면(404·403, 12/23): 큰 파란 숫자, 작은 제목, 한 줄 설명, "홈으로" 하나.
// "이전 화면"은 이 사이트 안의 기록이 있을 때만 뒤로 가고 없으면 홈으로 간다.
interface Props {
  code: string
  title: string
  description: string
}

defineProps<Props>()
const goBack = useGoBack()
</script>

<template>
  <section class="mx-auto flex w-full max-w-180 flex-col items-center gap-3 py-20 text-center">
    <p class="font-heading text-landing text-primary-600">{{ code }}</p>
    <h1 class="font-heading text-title-md text-ink">{{ title }}</h1>
    <p class="text-sm text-ink-soft">{{ description }}</p>
    <div class="mt-3 flex flex-col items-center gap-4">
      <BaseButton :to="{ name: 'Home' }">홈으로</BaseButton>
      <BaseTextButton tone="muted" @click="goBack">이전 화면</BaseTextButton>
    </div>
  </section>
</template>
