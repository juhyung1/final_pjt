<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import BaseIcon from '@/components/common/BaseIcon.vue'
import { useHoverAccordion } from '@/composables/useHoverAccordion'
import { tourMenu } from '@/features/tour/tourMenu'
import { cn } from '@/utils/cn'
import { useMenuScroll } from '@/composables/useMenuScroll'
import AppMobileMenuAccount from './AppMobileMenuAccount.vue'
import { MOBILE_MENU_ITEM, mobileMenuItemClass } from './mobileMenuItem'
import { ADMIN_MENU, MENUS, isChildActive, isMenuActive } from './navMenus'

// 모바일 상단바(Figma "모바일 / 상단바")의 메뉴 버튼이 여는 전체 메뉴. Figma 에 펼친 모양이 없어 임시로 만들었다:
// 메인 메뉴(커뮤니티 포함) · 내 계정 이동(회원) 또는 로그인·회원가입(비회원) · 로그아웃.
// 세부 메뉴가 있는 메뉴는 이름(버튼)만 보이고, 마우스를 올리거나 누른 분류 하나만 바로 아래에 세부 항목을 펼친다(12/23 사용자 결정).
// 높이는 화면에서 상단바(--header-height)를 뺀 만큼이다. 화면 전체 높이로 두면 맨 아래 버튼이 화면 밖에 남는다.
// 하단 탭바(h-16, md 미만)가 보이는 화면에서는 탭바에 가려지지 않게 그 높이도 뺀다(조건은 AppLayout 의 hasTabBar 와 같다).
const auth = useAuthStore()
const route = useRoute()
const scrollTop = useMenuScroll()
const hasTabBar = computed(() => auth.isLoggedIn && route.meta.stickyBar !== true)
const emit = defineEmits<{ (e: 'close'): void }>()
// 지금 화면의 메뉴를 다시 눌러도 맨 위에서 시작하게 하고 메뉴를 닫는다.
function onMove(to: string, event: MouseEvent) {
  scrollTop(to, event)
  emit('close')
}
const list = ref<HTMLElement | null>(null)
const { openIndex, hover, leave, press, click } = useHoverAccordion(list, () => tourMenu.held)
</script>

<template>
  <div
    id="gnb"
    :class="
      cn(
        'absolute inset-x-0 top-full flex flex-col gap-3 overflow-y-auto border-b border-border bg-surface px-4 pt-2 pb-4 shadow-md md:max-h-[calc(100dvh-var(--header-height))] md:px-6 min-[1100px]:hidden',
        hasTabBar
          ? 'max-h-[calc(100dvh-var(--header-height)-4rem)]'
          : 'max-h-[calc(100dvh-var(--header-height))]',
      )
    "
  >
    <nav aria-label="주 메뉴">
      <ul ref="list" class="flex flex-col">
        <li v-for="(menu, i) in auth.isAdmin ? [...MENUS, ADMIN_MENU] : MENUS" :key="menu.to">
          <template v-if="menu.children">
            <button
              :id="`gnb-menu-${i}`"
              type="button"
              :data-tour="`menu-${menu.to.slice(1)}`"
              :class="
                cn(
                  MOBILE_MENU_ITEM,
                  'w-full justify-between gap-2 text-left',
                  isMenuActive(menu, route.path) ? 'text-primary-800' : 'text-text',
                )
              "
              :aria-expanded="openIndex === i"
              :aria-controls="`gnb-sub-${i}`"
              @pointerdown="press"
              @pointermove="hover(i, $event)"
              @pointerleave="leave(i)"
              @click="click(i, $event)"
            >
              {{ menu.label }}
              <BaseIcon
                name="chevron-down"
                :class="
                  cn(
                    'motion-safe:transition-transform motion-safe:duration-base',
                    openIndex === i && 'rotate-180',
                  )
                "
              />
            </button>
            <!-- 접힌 세부 메뉴는 inert 라 접히는 중에도 탭 순서와 화면 낭독기에서 빠지고, 다 접히면 invisible 이다 -->
            <div
              :inert="openIndex !== i"
              :class="
                cn(
                  'grid motion-safe:transition-[grid-template-rows,visibility] motion-safe:duration-base motion-safe:ease-out-soft',
                  openIndex === i ? 'visible grid-rows-[1fr]' : 'invisible grid-rows-[0fr]',
                )
              "
            >
              <ul
                :id="`gnb-sub-${i}`"
                class="flex min-h-0 flex-col overflow-hidden pl-4"
                :aria-labelledby="`gnb-menu-${i}`"
              >
                <li v-for="child in menu.children" :key="child.title">
                  <RouterLink
                    :to="child.to"
                    :class="
                      cn(
                        mobileMenuItemClass(isChildActive(child, route.path, route.fullPath)),
                        'focus-visible:-outline-offset-2',
                      )
                    "
                    :aria-current="
                      isChildActive(child, route.path, route.fullPath) ? 'page' : undefined
                    "
                    @click="onMove(child.to, $event)"
                  >
                    {{ child.title }}
                  </RouterLink>
                </li>
              </ul>
            </div>
          </template>
          <RouterLink
            v-else
            :to="menu.to"
            :class="mobileMenuItemClass(isMenuActive(menu, route.path))"
            :aria-current="isMenuActive(menu, route.path) ? 'page' : undefined"
            :data-tour="`menu-${menu.to.slice(1)}`"
            @click="onMove(menu.to, $event)"
          >
            {{ menu.label }}
          </RouterLink>
        </li>
      </ul>
    </nav>
    <AppMobileMenuAccount @close="$emit('close')" />
  </div>
</template>
