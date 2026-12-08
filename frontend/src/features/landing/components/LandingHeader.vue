<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import logo from '@/assets/brand/fitroute-logo.svg'

// WF01 랜딩 헤더(높이 72 = 앱 상단바와 같음, 아래 선 1px). 가운데 메뉴 3개는 같은 페이지의 구역으로 이동한다.
const MENUS = [
  { label: '사용 방법', href: '#how' },
  { label: '직무 지도 체험', href: '#map' },
  { label: '실험 예시', href: '#experiment' },
]
</script>

<template>
  <header class="border-b border-line bg-surface">
    <div class="container flex h-14 items-center md:h-18 justify-between">
      <RouterLink to="/welcome" aria-label="fitroute 첫 화면"
        ><img :src="logo" alt="fitroute"
      /></RouterLink>
      <nav class="flex items-center gap-4 max-md:hidden" aria-label="구역 이동">
        <a
          v-for="menu in MENUS"
          :key="menu.href"
          :href="menu.href"
          class="rounded-md px-4 py-3 font-component text-sm font-medium text-ink no-underline transition-colors duration-fast ease-out-soft hover:bg-primary-50"
        >
          {{ menu.label }}
        </a>
      </nav>
      <div class="flex items-center gap-4">
        <BaseButton variant="ghost" class="text-ink" :to="{ name: 'Login' }">로그인</BaseButton>
        <BaseButton :to="{ name: 'Signup' }">직무 탐색 시작</BaseButton>
      </div>
    </div>
  </header>
</template>
