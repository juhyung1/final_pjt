<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import { useGoBack } from '@/composables/useGoBack'

// 권한이 없는 화면(운영자 전용 경로에 일반 회원이 온 경우 라우터 가드가 보낸다). NotFoundView 와 같은 모양의 상태 화면이다.
const goBack = useGoBack()
</script>

<template>
  <section class="mx-auto flex w-full max-w-180 flex-col items-center gap-3 py-20 text-center">
    <p class="font-heading text-landing-sm text-primary-600">403</p>
    <h1 class="font-heading text-display text-ink">볼 수 있는 권한이 없어요</h1>
    <p class="text-body-md text-ink-soft">이 화면은 운영자만 열 수 있어요.</p>
    <div class="mt-3 flex gap-2">
      <BaseButton :to="{ name: 'Home' }">홈으로 가기</BaseButton>
      <BaseButton variant="secondary" @click="goBack">이전 화면</BaseButton>
    </div>
  </section>
</template>
