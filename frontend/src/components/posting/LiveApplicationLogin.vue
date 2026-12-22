<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import BaseCard from '@/components/common/BaseCard.vue'

// 실시간 공공기관 공고 상세의 비회원 사이드. 등록 공고는 AI 도우미 카드가 로그인 안내를 하는데 실시간 공고에는 그 카드가 없어,
// 사이드(좁은 화면의 "지원 현황" 탭)가 비지 않게 같은 문구로 안내한다. 회원 전용 API 는 부르지 않는다.
const route = useRoute()
const loginTarget = computed(() => ({ path: '/login', query: { redirect: route.fullPath } }))
</script>

<template>
  <BaseCard gap="md">
    <template #header>
      <h2 class="font-heading text-title-lg text-ink">지원 현황</h2>
    </template>
    <p class="text-sm text-ink-muted">
      로그인하면 쓸 수 있어요.
      <RouterLink class="text-primary-600" :to="loginTarget">로그인하기</RouterLink>
    </p>
  </BaseCard>
</template>
