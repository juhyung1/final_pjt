<script setup lang="ts">
import { RouterLink, useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { cn } from '@/utils/cn'
import { ADMIN_MENU, MENUS, isMenuActive } from './navMenus'

// 데스크톱 상단바 가운데 메뉴(Figma "상단바 / 메뉴 항목"): 높이 48·안쪽 여백 16×12·모서리 8·S-Core Dream 16 굵게.
// 현재 위치는 primary-50 배경·primary-800 글자, 마우스를 올리면 neutral-100.
const auth = useAuthStore()
const route = useRoute()

const ITEM =
  'flex min-h-12 items-center gap-1 rounded-md px-4 py-3 font-component text-md font-semibold whitespace-nowrap no-underline transition-colors duration-fast ease-out-soft hover:bg-neutral-100'
const itemClass = (active: boolean) =>
  cn(ITEM, active ? 'bg-primary-50 text-primary-800' : 'text-text')
</script>

<template>
  <nav aria-label="주 메뉴">
    <ul class="flex gap-1">
      <li v-for="menu in MENUS" :key="menu.to">
        <RouterLink
          :to="menu.to"
          :class="itemClass(isMenuActive(menu, route.path))"
          :aria-current="isMenuActive(menu, route.path) ? 'page' : undefined"
        >
          {{ menu.label }}
        </RouterLink>
      </li>
      <li v-if="auth.isAdmin">
        <RouterLink
          :to="ADMIN_MENU.to"
          :class="itemClass(isMenuActive(ADMIN_MENU, route.path))"
          :aria-current="isMenuActive(ADMIN_MENU, route.path) ? 'page' : undefined"
        >
          {{ ADMIN_MENU.label }}
        </RouterLink>
      </li>
    </ul>
  </nav>
</template>
