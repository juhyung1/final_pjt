<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useRevealCurrent } from '@/composables/useRevealCurrent'
import { useTabIndicator } from '@/composables/useTabIndicator'
import { cn } from '@/utils/cn'
import { isChildActive, MY_PAGE_MENU, type NavLinkItem } from './navMenus'

// 마이페이지 오른쪽 상자의 밑줄 탭(12/23). 내 팀·커뮤니티 활동·GitHub 연결은 자기 주소를 그대로 쓰므로 탭도 링크다.
// 좁은 화면은 줄을 가로로 밀어 본다.
const route = useRoute()
const isActive = (item: NavLinkItem) => isChildActive(item, route.path, route.fullPath)

const row = useTemplateRef<HTMLElement>('row')
useRevealCurrent(row)
const { style: indicatorStyle, isAnimated } = useTabIndicator(row, () => route.fullPath)
</script>

<template>
  <nav :aria-label="`${MY_PAGE_MENU.label} 메뉴`" class="print:hidden">
    <ul ref="row" class="relative flex overflow-x-auto border-b border-line px-2">
      <li
        aria-hidden="true"
        role="presentation"
        :class="
          cn(
            'pointer-events-none absolute top-0 left-0 border-b-2 border-primary-600',
            isAnimated && 'transition-indicator',
          )
        "
        :style="indicatorStyle"
      />
      <li v-for="item in MY_PAGE_MENU.children" :key="item.to" class="shrink-0">
        <RouterLink
          :to="item.to"
          :class="
            cn(
              'flex min-h-12 items-center px-4 font-component text-body-md font-medium whitespace-nowrap no-underline transition-colors duration-fast ease-out-soft max-md:px-3.5',
              isActive(item) ? 'text-primary-600' : 'text-ink-soft hover:text-ink',
            )
          "
          :aria-current="isActive(item) ? 'page' : undefined"
          :data-tab-active="isActive(item)"
        >
          {{ item.title }}
        </RouterLink>
      </li>
    </ul>
  </nav>
</template>
