<script setup lang="ts">
// 화면마다 모양이 다른 스켈레톤을 담는 틀. 안에는 실제 화면과 같은 배치 클래스로 BaseSkeleton 을 놓는다.
// 자리·크기는 실제 박스와 같아야 한다(e2e/skeleton-size.spec.ts 가 비교한다). 낭독기에는 "불러오는 중" 한 줄만 읽힌다.
</script>

<template>
  <div role="status">
    <span class="sr-only">불러오는 중</span>
    <slot />
  </div>
</template>
