<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { cn } from '@/utils/cn'
import BaseButton from '@/components/common/BaseButton.vue'
import closeIcon from '@/assets/icons/close.svg'
import BaseIcon from '@/components/common/BaseIcon.vue'
import BaseIconSwap from '@/components/common/BaseIconSwap.vue'
import BaseTooltip from '@/components/common/BaseTooltip.vue'
import logo from '@/assets/brand/fitroute-logo.svg'
import NotificationBell from '@/features/notification/components/NotificationBell.vue'
import { useDismissible } from '@/composables/useDismissible'
import { useStuckSentinel } from '@/composables/useStuckSentinel'
import { tourMenu } from '@/features/tour/tourMenu'
import AppAccountMenu from './AppAccountMenu.vue'
import AppMobileMenu from './AppMobileMenu.vue'
import AppNav from './AppNav.vue'
import { SETTINGS_ITEM } from './navMenus'

// 상단바: Figma "공통 / 상단바 · 12/04 결정 반영"(auth=guest·member·admin)과 "모바일 / 상단바".
// 데스크톱(1024 이상)은 로고 · 가운데 메뉴 · 알림 벨 + 설정 + 내 계정, 1024 미만은 로고 · 알림 벨 · 메뉴 버튼(높이는 768 미만 56, 이상 72)이다.
// 메뉴 목록·현재 위치 판단은 navMenus.ts, 메뉴 칸은 AppNav, 내 계정 메뉴는 AppAccountMenu, 모바일 전체 메뉴는 AppMobileMenu 가 맡는다.
const auth = useAuthStore()
const route = useRoute()
// 공유 결과(meta.header 'minimal')를 비회원이 열면 로그인이 필요한 메뉴를 숨기고 로고만 둔다.
const isMinimal = computed(() => route.meta.header === 'minimal' && !auth.isLoggedIn)
const open = ref(false)
// 둘러보기(온보딩)가 좁은 화면에서 메뉴 이름을 짚는 동안에도 전체 메뉴를 펼쳐 둔다.
// 화면 아래에 떠 있는 버튼(AI 도우미·도움말·맨 위로)도 상단바와 같은 층이고 뒤에 그려져 펼친 메뉴를 덮는다.
// 그래서 메뉴를 펼친 동안에만 상단바를 한 층 올린다.
const isMenuShown = computed(() => open.value || tourMenu.held)
const root = ref<HTMLElement | null>(null)
const menuButton = ref<HTMLButtonElement | null>(null)
// 스크롤하면 상단바 아래에 그림자가 서서히 나타난다: 맨 위의 감시 요소가 화면을 벗어나면 그림자 층의 투명도를 올린다.
const { sentinel, isStuck } = useStuckSentinel()

useDismissible(
  open,
  root,
  () => (open.value = false),
  () => menuButton.value?.focus(),
)

// 둘러보기가 메뉴를 펼치거나 접을 때는 직접 열어 둔 상태를 지운다(끝난 뒤 메뉴가 남지 않게).
watch(
  () => tourMenu.held,
  () => (open.value = false),
)
function toggleMenu() {
  if (tourMenu.held) tourMenu.dismissed += 1
  else open.value = !open.value
}

// 화면을 옮기면 모바일 메뉴를 닫는다.
watch(
  () => route.fullPath,
  () => {
    open.value = false
  },
)
</script>

<template>
  <div
    ref="sentinel"
    class="pointer-events-none absolute inset-x-0 top-0 h-px"
    aria-hidden="true"
  />
  <header
    ref="root"
    class="sticky top-0 flex min-h-(--header-height) border-b border-line bg-bg print:hidden"
    :class="isMenuShown ? 'z-[calc(var(--z-header)+1)]' : 'z-header'"
  >
    <span
      :class="
        cn(
          'pointer-events-none absolute inset-0 shadow-md transition-opacity duration-base ease-out-soft',
          isStuck ? 'opacity-100' : 'opacity-0',
        )
      "
      aria-hidden="true"
    />
    <div class="container relative flex items-center gap-6 max-md:gap-1 max-md:pr-3">
      <RouterLink :to="isMinimal ? '/welcome' : '/'" class="shrink-0" aria-label="Fitroute 홈">
        <img :src="logo" alt="Fitroute" class="block h-5 w-auto md:h-6" />
      </RouterLink>

      <div v-if="!isMinimal" class="hidden flex-1 justify-center self-stretch min-[1100px]:flex">
        <AppNav />
      </div>

      <div v-if="!isMinimal" class="ml-auto flex items-center gap-2 min-[1100px]:ml-0">
        <NotificationBell v-if="auth.isLoggedIn" />
        <!-- 설정(12/22): 알림과 이름 사이의 톱니바퀴. 1100px 아래에서는 전체 메뉴에 있다. -->
        <div v-if="auth.isLoggedIn" class="max-[1099px]:hidden">
          <BaseTooltip v-slot="{ describedby }" text="설정">
            <RouterLink
              :to="SETTINGS_ITEM.to"
              class="flex size-11 items-center justify-center rounded-full text-text transition-colors duration-fast ease-out-soft hover:bg-neutral-100"
              :aria-label="SETTINGS_ITEM.title"
              :aria-describedby="describedby"
            >
              <BaseIcon name="settings" />
            </RouterLink>
          </BaseTooltip>
        </div>
        <AppAccountMenu v-if="auth.isLoggedIn" class="max-[1099px]:hidden" />
        <div v-else class="flex gap-2 max-[1099px]:hidden">
          <BaseButton to="/login" variant="ghost">로그인</BaseButton>
          <BaseButton to="/signup">회원가입</BaseButton>
        </div>
        <BaseTooltip v-slot="{ describedby }" text="메뉴">
          <button
            ref="menuButton"
            type="button"
            class="flex size-11 items-center justify-center rounded-full text-text transition-colors duration-fast ease-out-soft hover:bg-neutral-100 min-[1100px]:hidden"
            :aria-expanded="isMenuShown"
            aria-controls="gnb"
            aria-label="메뉴"
            :aria-describedby="describedby"
            data-tour="gnb-toggle"
            @click="toggleMenu"
          >
            <!-- 햄버거 ↔ 닫기는 회전 없이 투명도와 크기(.9→1)로 겹쳐 바뀐다 -->
            <BaseIconSwap :state="isMenuShown">
              <img v-if="isMenuShown" :src="closeIcon" alt="" class="size-5" />
              <BaseIcon v-else name="menu" />
            </BaseIconSwap>
          </button>
        </BaseTooltip>
      </div>

      <Transition name="drop">
        <AppMobileMenu v-if="isMenuShown && !isMinimal" @close="open = false" />
      </Transition>
    </div>
  </header>
</template>
