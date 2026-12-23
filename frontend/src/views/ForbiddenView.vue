<script setup lang="ts">
import BaseStatusPage from '@/components/common/BaseStatusPage.vue'

// 권한이 없는 화면(운영자 전용 경로에 일반 회원이 온 경우 라우터 가드가 보낸다).
</script>

<template>
  <BaseStatusPage
    code="403"
    title="볼 수 있는 권한이 없어요"
    description="이 화면은 운영자만 열 수 있어요."
  />
</template>
