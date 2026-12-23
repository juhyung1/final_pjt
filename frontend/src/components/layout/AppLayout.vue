<script setup lang="ts">
import { computed, onBeforeUnmount, watchEffect } from 'vue'
import { useRoute } from 'vue-router'
import { isViewTransitioning } from '@/composables/useViewTransition'
import { signalRouteLeft, signalRouteReady } from '@/router/scrollBehavior'
import { focusPageHeading } from '@/utils/focusHeading'
import { useAuthStore } from '@/stores/auth'
import AssistantWidget from '@/features/assistant/components/AssistantWidget.vue'
import CoachTour from '@/features/tour/components/CoachTour.vue'
import NotificationToast from '@/features/notification/components/NotificationToast.vue'
import { cn } from '@/utils/cn'
import AuthShell from './AuthShell.vue'
import AppBackToTop from './AppBackToTop.vue'
import AppFooter from './AppFooter.vue'
import AppHeader from './AppHeader.vue'
import AppMobileTabBar from './AppMobileTabBar.vue'
import AppOfflineBanner from './AppOfflineBanner.vue'
import AppScrollHint from './AppScrollHint.vue'
import MyPageProfileBox from '@/features/account/components/MyPageProfileBox.vue'
import MyPageTabs from './MyPageTabs.vue'
import SectionSidebar from './SectionSidebar.vue'
import { ADMIN_MENU, MY_PAGE_MENU, SETTINGS_MENU, sectionOf } from './navMenus'

// meta.layout 'landing'(WF01)은 자기 헤더·푸터를 그리므로 공통 상단바·하단을 빼고 화면만 보여 준다.
// 로그인한 회원에게는 AI 도우미 열기 버튼(오른쪽 아래), 알림 토스트(오른쪽 위), 모바일 하단 탭바를 더 붙인다.
const route = useRoute()
const auth = useAuthStore()

// meta.stickyBar 인 화면(긴 폼)은 제출 버튼 줄(BaseStickyActions)이 모바일 화면 아래에 붙으므로 하단 탭바를 숨긴다.
// 로그인 전용(12/21): 비회원은 라우터 가드가 공개 화면 밖에서 로그인으로 보내므로, 예전 잠금 화면(LockedPage)은 여기서 쓰지 않는다.
// 왼쪽 사이드바(12/22): 세부 메뉴로 바로 가는 화면에서만 그 메뉴의 목록을 보인다. 운영 목록은 운영자에게만 보인다.
const section = computed(() => {
  const menu = auth.isLoggedIn ? sectionOf(route.path, route.fullPath) : null
  return menu === ADMIN_MENU && !auth.isAdmin ? null : menu
})
// 마이페이지(12/23)는 왼쪽에 메뉴 대신 내 정보 상자를, 본문 위에 밑줄 탭을 둔다. 커뮤니티 활동·GitHub 연결도 같은 틀 안에 보인다.
const isMyPage = computed(() => section.value === MY_PAGE_MENU)
const isSettings = computed(() => section.value === SETTINGS_MENU)
const hasTabBar = computed(() => auth.isLoggedIn && route.meta.stickyBar !== true)
// 고정 헤더·하단 탭바에 키보드 포커스가 가려지지 않게 한다(WCAG 2.4.11).
// 스크롤하는 쪽은 문서(html)라서 scroll-padding 을 html 에 줘야 한다. #hash 이동·scrollIntoView 에도 같이 적용된다.
// - 상단: AppHeader(sticky, --header-height)와 같은 높이. 헤더를 그리는 화면(landing 이 아닌 화면)에서만 켠다.
// - 하단: 탭바(fixed, h-16). 본문 pb-16 과 같은 조건(모바일·로그인·탭바가 보이는 화면)으로 켠다.
const HEADER_SCROLL_PADDING = ['scroll-pt-(--header-height)']
const TAB_BAR_SCROLL_PADDING = 'max-md:scroll-pb-16'
watchEffect(() => {
  const html = document.documentElement
  const hasHeader = route.meta.layout !== 'landing' && route.meta.layout !== 'auth'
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
  <!-- meta.layout 'auth'(로그인·가입): 상단 메뉴·하단 없이 첫 화면과 같은 바탕에 가운데 카드만 둔다. -->
  <AuthShell v-else-if="route.meta.layout === 'auth'">
    <RouterView v-slot="{ Component }">
      <Transition
        name="page"
        mode="out-in"
        :css="!isViewTransitioning"
        @before-enter="signalRouteLeft"
        @after-enter="onRouteEntered"
        ><component :is="Component"
      /></Transition>
    </RouterView>
  </AuthShell>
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
        <RouterView v-slot="{ Component }">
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
      <!-- 메뉴 제목 줄 높이(--sidebar-title-height)는 여기 한 곳에만 둔다: SectionSidebar 의 제목 높이와 본문 위 여백이 같이 쓴다. -->
      <!-- 본문은 제목 밑줄 아래, 첫 메뉴(밑줄에서 pt-3)와 같은 높이에서 시작한다. 마이페이지(내 정보 상자)는 밑줄이 없어 그대로다. -->
      <!-- 왼쪽 사이드바는 메뉴라서 본문(main) 밖에 둔다. 사이드바가 있든 없든 main 은 같은 자리에 남아 다시 그려지지 않는다. -->
      <div
        v-else
        :class="
          cn(
            'container pt-9 pb-14 print:py-0',
            section && 'min-[1100px]:grid min-[1100px]:items-start min-[1100px]:gap-8 print:block',
            section && !isMyPage && 'min-[1100px]:[--sidebar-title-height:--spacing(9)]',
            section &&
              (isMyPage
                ? 'min-[1100px]:grid-cols-[16rem_minmax(0,1fr)]'
                : 'min-[1100px]:grid-cols-[11rem_minmax(0,1fr)]'),
          )
        "
      >
        <!-- 휴대폰에서는 내 정보 상자를 빼고 탭과 내용부터 보인다(이름·설정은 전체 메뉴에 있다) -->
        <MyPageProfileBox v-if="isMyPage" class="max-[1099px]:mb-5 max-md:hidden" />
        <SectionSidebar
          v-else-if="section"
          :menu="section"
          :is-always="isSettings"
          :class="isSettings && 'max-[1099px]:mb-6'"
        />
        <div
          :class="
            cn(
              'min-w-0',
              section &&
                !isMyPage &&
                'min-[1100px]:pt-[calc(var(--sidebar-title-height)+--spacing(3))] print:pt-0',
              isMyPage && 'rounded-lg border border-line-card bg-surface',
            )
          "
        >
          <MyPageTabs v-if="isMyPage" />
          <main
            id="main"
            tabindex="-1"
            :class="cn('min-w-0 focus:outline-none', isMyPage && 'p-4 sm:p-6')"
          >
            <RouterView v-slot="{ Component }">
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
      </div>
    </div>
    <AppFooter />
    <AppBackToTop />
    <template v-if="auth.isLoggedIn">
      <AppMobileTabBar v-if="hasTabBar" />
      <AssistantWidget />
      <NotificationToast />
      <CoachTour />
    </template>
  </div>
  <!-- 내림 표시는 로그인·가입까지 하나로 쓴다. 첫 화면(landing)은 자기 화면 구성을 따로 가지므로 두지 않는다. -->
  <AppScrollHint v-if="route.meta.layout !== 'landing'" />
</template>
