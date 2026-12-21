<script setup lang="ts">
import { computed, onBeforeUnmount, watch, watchEffect } from 'vue'
import { useRoute } from 'vue-router'
import { isViewTransitioning } from '@/composables/useViewTransition'
import { signalRouteLeft, signalRouteReady } from '@/router/scrollBehavior'
import { focusPageHeading } from '@/utils/focusHeading'
import { useAuthStore } from '@/stores/auth'
import AssistantWidget from '@/features/assistant/components/AssistantWidget.vue'
import CoachTour from '@/features/tour/components/CoachTour.vue'
import NotificationToast from '@/features/notification/components/NotificationToast.vue'
import { cn } from '@/utils/cn'
import { isLockedRoute } from '@/utils/lockedPage'
import LockedPage from '@/components/common/LockedPage.vue'
import AppBackToTop from './AppBackToTop.vue'
import AppFooter from './AppFooter.vue'
import AppHeader from './AppHeader.vue'
import AppMobileTabBar from './AppMobileTabBar.vue'
import AppOfflineBanner from './AppOfflineBanner.vue'
import AppScrollHint from './AppScrollHint.vue'

// meta.layout 'landing'(WF01)은 자기 헤더·푸터를 그리므로 공통 상단바·하단을 빼고 화면만 보여 준다.
// 로그인한 회원에게는 AI 도우미 열기 버튼(오른쪽 아래), 알림 토스트(오른쪽 위), 모바일 하단 탭바를 더 붙인다.
const route = useRoute()
const auth = useAuthStore()

// meta.stickyBar 인 화면(긴 폼)은 제출 버튼 줄(BaseStickyActions)이 모바일 화면 아래에 붙으므로 하단 탭바를 숨긴다.
// 비회원이 회원 전용 화면(meta.auth)에 오면 실제 화면 대신 잠금 화면을 끼운다(실제 화면이 없으니 보호된 API 도 안 불린다).
const isLocked = computed(() => isLockedRoute(route.meta, auth.isLoggedIn))
const hasTabBar = computed(() => auth.isLoggedIn && route.meta.stickyBar !== true)
// 고정 헤더·하단 탭바에 키보드 포커스가 가려지지 않게 한다(WCAG 2.4.11).
// 스크롤하는 쪽은 문서(html)라서 scroll-padding 을 html 에 줘야 한다. #hash 이동·scrollIntoView 에도 같이 적용된다.
// - 상단: AppHeader(sticky, min-h-14 md:min-h-18)와 같은 높이. 헤더를 그리는 화면(landing 이 아닌 화면)에서만 켠다.
// - 하단: 탭바(fixed, h-16). 본문 pb-16 과 같은 조건(모바일·로그인·탭바가 보이는 화면)으로 켠다.
const HEADER_SCROLL_PADDING = ['scroll-pt-14', 'md:scroll-pt-18']
const TAB_BAR_SCROLL_PADDING = 'max-md:scroll-pb-16'
watchEffect(() => {
  const html = document.documentElement
  const hasHeader = route.meta.layout !== 'landing'
  for (const name of HEADER_SCROLL_PADDING) html.classList.toggle(name, hasHeader)
  html.classList.toggle(TAB_BAR_SCROLL_PADDING, hasTabBar.value)
})
onBeforeUnmount(() =>
  document.documentElement.classList.remove(...HEADER_SCROLL_PADDING, TAB_BAR_SCROLL_PADDING),
)

// 새 화면이 들어오면 스크롤 복원에 알리고, 본문 제목으로 초점을 옮긴다(낭독기가 새 화면 제목을 읽는다).
function onRouteEntered() {
  signalRouteReady()
  focusPageHeading()
}
// 잠금 화면은 Transition 밖이라 after-enter 가 불리지 않는다. 잠금 화면이 보이거나 잠긴 채 다른 주소로 바뀌면 같은 처리를 직접 한다.
watch(
  () => [isLocked.value, route.fullPath] as const,
  ([locked]) => {
    if (locked) onRouteEntered()
  },
  { flush: 'post' },
)
</script>

<template>
  <AppOfflineBanner />
  <RouterView v-if="route.meta.layout === 'landing'" v-slot="{ Component }">
    <Transition
      name="page"
      mode="out-in"
      :css="!isViewTransitioning"
      @before-enter="signalRouteLeft"
      @after-enter="onRouteEntered"
      ><component :is="Component"
    /></Transition>
  </RouterView>
  <div v-else :class="cn('flex min-h-screen flex-col', hasTabBar && 'max-md:pb-16')">
    <a
      href="#main"
      class="absolute -top-25 left-2 z-toast rounded-md bg-surface px-3 py-2 text-sm font-semibold text-primary-600 shadow-md focus:top-2"
    >
      본문으로 건너뛰기
    </a>
    <AppHeader />
    <!-- 본문으로 건너뛰기 링크(위): 키보드 초점이 올 때만 왼쪽 위에 나타나고, #main(tabindex -1)으로 초점을 옮긴다. -->
    <!-- meta.tint 인 화면(공고 상세·자소서·내 일정)은 Figma 가 본문 바탕을 bg(#f7f8fb)로 깐다. 상단바·푸터는 흰색 그대로. -->
    <!-- meta.bleed 인 화면(로그인)은 본문 너비 제한 없이 화면 끝까지 쓴다(왼쪽 브랜드 면이 가장자리에 붙는다). -->
    <div :class="cn('flex flex-1 flex-col', route.meta.tint === true && 'bg-bg')">
      <main
        v-if="route.meta.bleed === true"
        id="main"
        tabindex="-1"
        class="flex flex-1 flex-col focus:outline-none"
      >
        <LockedPage v-if="isLocked" />
        <RouterView v-else v-slot="{ Component }">
          <Transition
            name="page"
            mode="out-in"
            :css="!isViewTransitioning"
            @before-enter="signalRouteLeft"
            @after-enter="onRouteEntered"
            ><component :is="Component"
          /></Transition>
        </RouterView>
      </main>
      <main v-else id="main" tabindex="-1" class="container pt-9 pb-14 focus:outline-none">
        <LockedPage v-if="isLocked" />
        <RouterView v-else v-slot="{ Component }">
          <Transition
            name="page"
            mode="out-in"
            :css="!isViewTransitioning"
            @before-enter="signalRouteLeft"
            @after-enter="onRouteEntered"
            ><component :is="Component"
          /></Transition>
        </RouterView>
      </main>
    </div>
    <AppFooter />
    <AppBackToTop />
    <AppScrollHint />
    <template v-if="auth.isLoggedIn">
      <AppMobileTabBar v-if="hasTabBar" />
      <AssistantWidget />
      <NotificationToast />
      <CoachTour />
    </template>
  </div>
</template>
