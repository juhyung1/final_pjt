<script setup lang="ts">
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import AssistantWidget from '@/features/assistant/components/AssistantWidget.vue'
import NotificationToast from '@/features/notification/components/NotificationToast.vue'
import { cn } from '@/utils/cn'
import AppFooter from './AppFooter.vue'
import AppHeader from './AppHeader.vue'
import AppMobileTabBar from './AppMobileTabBar.vue'

// meta.layout 'landing'(WF01)은 자기 헤더·푸터를 그리므로 공통 상단바·하단을 빼고 화면만 보여 준다.
// 로그인한 회원에게는 AI 도우미 열기 버튼(오른쪽 아래), 알림 토스트(오른쪽 위), 모바일 하단 탭바를 더 붙인다.
const route = useRoute()
const auth = useAuthStore()
</script>

<template>
  <RouterView v-if="route.meta.layout === 'landing'" v-slot="{ Component }">
    <Transition name="fade-fast" mode="out-in"><component :is="Component" /></Transition>
  </RouterView>
  <div v-else :class="cn('flex min-h-screen flex-col', auth.isLoggedIn && 'max-md:pb-16')">
    <a
      href="#main"
      class="absolute -top-25 left-2 z-toast rounded-md bg-white px-3 py-2 text-sm font-semibold text-primary-600 focus:top-2"
    >
      본문으로 건너뛰기
    </a>
    <AppHeader />
    <!-- meta.tint 인 화면(공고 상세·자소서·내 일정)은 Figma 가 본문 바탕을 bg(#f7f8fb)로 깐다. 상단바·푸터는 흰색 그대로. -->
    <!-- meta.bleed 인 화면(로그인)은 본문 너비 제한 없이 화면 끝까지 쓴다(왼쪽 브랜드 면이 가장자리에 붙는다). -->
    <div :class="cn('flex flex-1 flex-col', route.meta.tint === true && 'bg-bg')">
      <main v-if="route.meta.bleed === true" id="main" class="flex flex-1 flex-col">
        <RouterView v-slot="{ Component }">
          <Transition name="fade-fast" mode="out-in"><component :is="Component" /></Transition>
        </RouterView>
      </main>
      <main v-else id="main" class="container pt-9 pb-14">
        <RouterView v-slot="{ Component }">
          <Transition name="fade-fast" mode="out-in"><component :is="Component" /></Transition>
        </RouterView>
      </main>
    </div>
    <AppFooter />
    <template v-if="auth.isLoggedIn">
      <AppMobileTabBar />
      <AssistantWidget />
      <NotificationToast />
    </template>
  </div>
</template>
