<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import BaseButton from '@/components/common/BaseButton.vue'
import { cn } from '@/utils/cn'
import {
  ACCOUNT_ITEMS,
  ADMIN_MENU,
  COMMUNITY_ITEMS,
  MENUS,
  isMenuActive,
  pathMatches,
} from './navMenus'

// 모바일 상단바(Figma "모바일 / 상단바")의 메뉴 버튼이 여는 전체 메뉴. Figma 에 펼친 모양이 없어 임시로 만들었다:
// 메인 메뉴 · 커뮤니티 · 내 계정 이동(회원) 또는 로그인·회원가입(비회원) · 로그아웃.
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const loggingOut = ref(false)
defineEmits<{ (e: 'close'): void }>()

const ITEM =
  'flex min-h-11 items-center rounded-md px-4 py-2 font-component text-md font-semibold no-underline hover:bg-neutral-100'
const itemClass = (active: boolean) =>
  cn(ITEM, active ? 'bg-primary-50 text-primary-800' : 'text-text')

async function onLogout() {
  loggingOut.value = true
  try {
    await auth.logout()
  } finally {
    loggingOut.value = false
  }
  void router.replace('/login')
}
</script>

<template>
  <div
    id="gnb"
    class="absolute inset-x-0 top-full flex max-h-dvh flex-col gap-3 overflow-y-auto border-b border-border bg-surface px-4 pt-2 pb-4 shadow-md md:hidden"
  >
    <nav aria-label="주 메뉴">
      <ul class="flex flex-col">
        <li v-for="menu in auth.isAdmin ? [...MENUS, ADMIN_MENU] : MENUS" :key="menu.to">
          <RouterLink
            :to="menu.to"
            :class="itemClass(isMenuActive(menu, route.path))"
            :aria-current="isMenuActive(menu, route.path) ? 'page' : undefined"
            @click="$emit('close')"
          >
            {{ menu.label }}
          </RouterLink>
        </li>
        <li v-for="item in COMMUNITY_ITEMS" :key="item.to">
          <RouterLink
            :to="item.to"
            :class="itemClass(pathMatches(route.path, [item.to]))"
            @click="$emit('close')"
          >
            커뮤니티 · {{ item.title }}
          </RouterLink>
        </li>
      </ul>
    </nav>
    <div v-if="auth.isLoggedIn" class="flex flex-col border-t border-border pt-3">
      <p class="px-4 pb-1 text-xs font-semibold text-text-muted">{{ auth.user?.nickname }}</p>
      <RouterLink
        v-for="item in ACCOUNT_ITEMS"
        :key="item.to"
        :to="item.to"
        :class="itemClass(route.path === item.to)"
        @click="$emit('close')"
      >
        {{ item.title }}
      </RouterLink>
      <BaseButton variant="secondary" class="mt-2" block :loading="loggingOut" @click="onLogout">
        로그아웃
      </BaseButton>
    </div>
    <div v-else class="flex gap-2 border-t border-border pt-3">
      <BaseButton to="/login" variant="secondary" class="flex-1">로그인</BaseButton>
      <BaseButton to="/signup" class="flex-1">회원가입</BaseButton>
    </div>
  </div>
</template>
