<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'
import BaseSegmentedControl from '@/components/common/BaseSegmentedControl.vue'
import type { Option } from '@/types/common'

// A-01~A-05 운영 화면 위쪽의 알약 탭(공고 관리 · 추출 검수 · 챌린지 등록 · 회원 권한 · 대시보드 · 운영 설정). 값은 라우트 이름이다.
const router = useRouter()
const route = useRoute()

const TABS: Option<string>[] = [
  { value: 'AdminPosting', label: '공고 관리' },
  { value: 'AdminRequirement', label: '추출 검수' },
  { value: 'AdminChallenge', label: '챌린지 등록' },
  { value: 'AdminUser', label: '회원 권한' },
  { value: 'AdminDashboard', label: '대시보드' },
  { value: 'AdminSetting', label: '운영 설정' },
]
const go = (name: string) => {
  if (name !== route.name) router.push({ name })
}
</script>

<template>
  <BaseSegmentedControl
    :options="TABS"
    :model-value="String(route.name ?? '')"
    label="운영 메뉴"
    @select="go"
  />
</template>
