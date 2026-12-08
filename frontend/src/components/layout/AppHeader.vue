<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseIcon from '@/components/common/BaseIcon.vue'
import logo from '@/assets/brand/fitroute-logo.svg'
import NotificationBell from '@/features/notification/components/NotificationBell.vue'
import { useDismissible } from '@/composables/useDismissible'
import AppAccountMenu from './AppAccountMenu.vue'
import AppMobileMenu from './AppMobileMenu.vue'
import AppNav from './AppNav.vue'

// 상단바: Figma "공통 / 상단바 · 12/04 결정 반영"(auth=guest·member·admin)과 "모바일 / 상단바".
// 데스크톱(1024 이상)은 로고 · 가운데 메뉴 · 알림 벨 + 내 계정, 1024 미만은 로고 · 알림 벨 · 메뉴 버튼(높이는 768 미만 56, 이상 72)이다.
// 메뉴 목록·현재 위치 판단은 navMenus.ts, 메뉴 칸은 AppNav, 내 계정 메뉴는 AppAccountMenu, 모바일 전체 메뉴는 AppMobileMenu 가 맡는다.
const auth = useAuthStore()
const route = useRoute()
// 공유 결과(meta.header 'minimal')를 비회원이 열면 로그인이 필요한 메뉴를 숨기고 로고만 둔다.
const isMinimal = computed(() => route.meta.header === 'minimal' && !auth.isLoggedIn)
const open = ref(false)
const root = ref<HTMLElement | null>(null)
const menuButton = ref<HTMLButtonElement | null>(null)

useDismissible(
  open,
  root,
  () => (open.value = false),
  () => menuButton.value?.focus(),
)

// 화면을 옮기면 모바일 메뉴를 닫는다.
watch(
  () => route.fullPath,
  () => {
    open.value = false
  },
)
</script>

<template>
  <header
    ref="root"
    class="sticky top-0 z-header flex min-h-14 border-b border-border bg-surface md:min-h-18 print:hidden"
  >
    <div class="container relative flex items-center gap-6 max-md:gap-1 max-md:pr-3">
      <RouterLink :to="isMinimal ? '/welcome' : '/'" class="shrink-0" aria-label="fitroute 홈">
        <img :src="logo" alt="fitroute" width="126" height="26" class="block h-6.5 w-auto" />
      </RouterLink>

      <div v-if="!isMinimal" class="hidden flex-1 justify-center lg:flex"><AppNav /></div>

      <div v-if="!isMinimal" class="ml-auto flex items-center gap-2 lg:ml-0">
        <NotificationBell v-if="auth.isLoggedIn" />
        <AppAccountMenu v-if="auth.isLoggedIn" class="max-lg:hidden" />
        <div v-else class="flex gap-2 max-lg:hidden">
          <BaseButton to="/login" variant="ghost">로그인</BaseButton>
          <BaseButton to="/signup">회원가입</BaseButton>
        </div>
        <button
          ref="menuButton"
          type="button"
          class="flex size-11 items-center justify-center rounded-full text-text transition-colors duration-fast ease-out-soft hover:bg-neutral-100 lg:hidden"
          :aria-expanded="open"
          aria-controls="gnb"
          aria-label="메뉴"
          @click="open = !open"
        >
          <BaseIcon name="menu" />
        </button>
      </div>

      <Transition name="drop">
        <AppMobileMenu v-if="open && !isMinimal" @close="open = false" />
      </Transition>
    </div>
  </header>
</template>
