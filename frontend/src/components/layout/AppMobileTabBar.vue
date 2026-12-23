<script setup lang="ts">
import { RouterLink, useRoute } from 'vue-router'
import BaseIcon from '@/components/common/BaseIcon.vue'
import { cn } from '@/utils/cn'
import { useMenuScroll } from '@/composables/useMenuScroll'
import { TABS, isMenuActive } from './navMenus'

// Figma "모바일 / 하단 탭바": 높이 64, 탭 5개(홈·경험 기록·직무 분석·채용 공고·내 일정), 아이콘 22 + 글자 10.
// 현재 탭은 primary-600 굵게, 나머지는 tab-idle 색. 768px 이상에서는 보이지 않고 로그인한 회원에게만 보인다.
const route = useRoute()
const scrollTop = useMenuScroll()
</script>

<template>
  <nav
    aria-label="하단 탭"
    class="fixed inset-x-0 bottom-0 z-header flex h-16 items-start justify-around border-t border-line bg-surface px-2 pt-2 md:hidden print:hidden"
  >
    <RouterLink
      v-for="tab in TABS"
      :key="tab.to"
      :to="tab.to"
      :aria-current="isMenuActive(tab, route.path) ? 'page' : undefined"
      :class="
        cn(
          'flex h-11 w-19 flex-col items-center gap-0.75 no-underline',
          isMenuActive(tab, route.path) ? 'text-primary-600' : 'text-tab-idle',
        )
      "
      @click="scrollTop(tab.to, $event)"
    >
      <BaseIcon :name="tab.icon" />
      <span
        :class="
          cn(
            'font-component text-tab leading-none',
            isMenuActive(tab, route.path) ? 'font-bold' : 'font-medium text-ink-muted',
          )
        "
      >
        {{ tab.label }}
      </span>
    </RouterLink>
  </nav>
</template>
