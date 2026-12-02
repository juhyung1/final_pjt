<script setup>
import BaseEmpty from '@/components/base/BaseEmpty.vue'

// 없는 경로(라우터 catch-all). 화면 ID 는 없다.
</script>

<template>
  <div class="page">
    <h1>페이지를 찾을 수 없어요</h1>
    <BaseEmpty message="주소가 바뀌었거나 없는 페이지예요.">
      <RouterLink :to="{ name: 'Home' }">홈으로 가기</RouterLink>
    </BaseEmpty>
  </div>
</template>

<style scoped>
.page {
  max-width: 720px;
  width: 100%;
  margin-inline: auto;
}
</style>
