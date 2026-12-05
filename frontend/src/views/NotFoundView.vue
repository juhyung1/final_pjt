<script setup lang="ts">
import BaseEmpty from '@/components/common/BaseEmpty.vue'

// 없는 경로(라우터 catch-all). 화면 ID 는 없다.
</script>

<template>
  <div class="mx-auto w-full max-w-180">
    <h1 class="font-heading text-display font-bold text-ink">페이지를 찾을 수 없어요</h1>
    <BaseEmpty message="주소가 바뀌었거나 없는 페이지예요.">
      <RouterLink class="text-body-sm font-semibold text-primary" :to="{ name: 'Home' }">
        홈으로 가기
      </RouterLink>
    </BaseEmpty>
  </div>
</template>
