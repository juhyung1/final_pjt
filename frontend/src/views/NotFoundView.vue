<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import { useGoBack } from '@/composables/useGoBack'

// 없는 경로(라우터 catch-all). Figma 에 프레임이 없어 다른 상태 화면(0건·실패)과 같은 모양으로 임시 제작했다:
// 가운데 정렬, 큰 숫자 404, 제목(Jalnan), 설명, 버튼 둘. "이전 화면"은 이 사이트 안의 기록이 있을 때만 뒤로 가고 없으면 홈으로 간다.
const goBack = useGoBack()
</script>

<template>
  <section class="mx-auto flex w-full max-w-180 flex-col items-center gap-3 py-20 text-center">
    <p class="font-heading text-landing-sm text-primary-600">404</p>
    <h1 class="font-heading text-display text-ink">페이지를 찾을 수 없어요</h1>
    <p class="text-body-md text-ink-soft">주소가 바뀌었거나 없는 페이지예요.</p>
    <div class="mt-3 flex gap-2">
      <BaseButton :to="{ name: 'Home' }">홈으로 가기</BaseButton>
      <BaseButton variant="secondary" @click="goBack">이전 화면</BaseButton>
    </div>
  </section>
</template>
