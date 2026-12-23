<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { cn } from '@/utils/cn'
import { isEscape } from '@/utils/keyboard'
import { useMenuScroll } from '@/composables/useMenuScroll'
import { ADMIN_MENU, MENUS, isChildActive, isMenuActive } from './navMenus'

// 데스크톱 상단바 가운데 메뉴(Figma "상단바 / 메뉴 항목"): 높이 48·안쪽 여백 16×12·모서리 8·S-Core Dream 16 굵게.
// 12/21 사용자 결정: 메뉴 줄에 마우스를 올리거나 키보드 초점이 들어오면 모든 메뉴의 세부 메뉴가 상단바 아래 한 패널에 펼쳐진다.
// 세부 메뉴는 각 메뉴 바로 아래 세로로 놓이고, 상단 메뉴를 누르면 그 메뉴의 첫 화면으로 간다. 벗어나면(마우스·초점)·Esc·이동하면 접힌다.
// 패널 바탕의 높이는 가장 긴 세부 메뉴 목록에 맞춘다(펼칠 때 잰다). 메뉴 칸은 모두 같은 너비(grid 같은 폭 열)이고, 그 너비는
// 가장 긴 이름·세부 항목에 맞춘다(겹침 방지). 세부 항목은 자기 칸 너비를 그대로 써 칸과 가운데가 맞는다. 글자는 모두 가운데 정렬.
// 12/24 사용자 결정: 패널은 위에서 아래로 펼쳐지고(menu-drop), 폭은 로고 왼쪽부터 내 계정 오른쪽까지다(--container-gutter 만큼 들인다).
const auth = useAuthStore()
const route = useRoute()
const scrollTop = useMenuScroll()

const menus = computed(() => (auth.isAdmin ? [...MENUS, ADMIN_MENU] : MENUS))

const ITEM =
  'flex min-h-12 items-center justify-center rounded-md px-4 py-3 font-component text-md font-semibold whitespace-nowrap no-underline transition-colors duration-fast ease-out-soft'
// 현재 위치·마우스를 올린 메뉴는 상단바 아래 선에 겹치는 파란 밑줄로 알린다(디자인 목업 v2). 링크가 아니라 상단바 높이만큼 큰 li 를
// 기준으로 그려(relative 를 두지 않는다) 메뉴 높이가 바뀌어도 선에 붙는다. z-1 은 펼친 패널의 위 선보다 앞에 둔다.
const UNDERLINE =
  'after:absolute after:inset-x-4 after:-bottom-px after:z-1 after:h-0.5 after:origin-left after:scale-x-0 after:bg-primary-600 after:transition-transform after:duration-slow after:ease-out-soft hover:after:scale-x-100'
const itemClass = (active: boolean) =>
  cn(ITEM, UNDERLINE, active ? 'text-primary-600 after:scale-x-100' : 'text-text')
const SUB_ITEM =
  'flex min-h-10 items-center justify-center rounded-md px-4 py-2 text-sm whitespace-nowrap no-underline transition-colors duration-fast ease-out-soft hover:bg-neutral-100'
const subItemClass = (active: boolean) =>
  cn(SUB_ITEM, active ? 'font-semibold text-primary-600' : 'text-ink-soft hover:text-primary-600')

const root = ref<HTMLElement | null>(null)
const lists = ref<HTMLElement[]>([])
const isExpanded = ref(false)
const panelHeight = ref(0)
let closeTimer: number | undefined

function clearCloseTimer() {
  if (closeTimer !== undefined) window.clearTimeout(closeTimer)
  closeTimer = undefined
}

async function expand() {
  clearCloseTimer()
  if (isExpanded.value) return
  isExpanded.value = true
  await nextTick()
  panelHeight.value = Math.max(0, ...lists.value.map((el) => el.offsetHeight))
}

function collapse() {
  clearCloseTimer()
  isExpanded.value = false
}

// 메뉴와 패널 사이를 지나가는 순간에 접히지 않게 조금 기다린다.
function collapseSoon() {
  clearCloseTimer()
  closeTimer = window.setTimeout(collapse, 120)
}

function onFocusOut(event: FocusEvent) {
  if (!(event.relatedTarget instanceof Node) || !root.value?.contains(event.relatedTarget))
    collapse()
}

function onKeydown(event: KeyboardEvent) {
  if (isEscape(event)) collapse()
}

watch(() => route.fullPath, collapse)
onBeforeUnmount(clearCloseTimer)
</script>

<template>
  <nav
    ref="root"
    aria-label="주 메뉴"
    class="h-full"
    @mouseenter="expand"
    @mouseleave="collapseSoon"
    @focusin="expand"
    @focusout="onFocusOut"
    @keydown="onKeydown"
  >
    <ul class="grid h-full auto-cols-fr grid-flow-col gap-1">
      <li v-for="menu in menus" :key="menu.to" class="relative flex h-full flex-col justify-center">
        <RouterLink
          :to="menu.to"
          :class="itemClass(isMenuActive(menu, route.path))"
          :aria-current="isMenuActive(menu, route.path) ? 'page' : undefined"
          :data-tour="`menu-${menu.to.slice(1)}`"
          @click="scrollTop(menu.to, $event)"
        >
          {{ menu.label }}
        </RouterLink>
        <!-- 너비 맞춤: 세부 항목이 메뉴 이름보다 길면 옆 열과 겹치므로, 높이 0 인 보이지 않는 사본으로 칸을 가장 긴 항목(지금 화면 표시의 굵은 글자)만큼 넓힌다 -->
        <span
          v-if="menu.children"
          class="invisible flex h-0 flex-col overflow-hidden"
          aria-hidden="true"
        >
          <span
            v-for="child in menu.children"
            :key="child.title"
            :class="cn(SUB_ITEM, 'font-semibold')"
          >
            {{ child.title }}
          </span>
        </span>
        <Transition v-if="menu.children" name="menu-drop">
          <ul
            v-show="isExpanded"
            ref="lists"
            :aria-label="`${menu.label} 세부 메뉴`"
            class="absolute inset-x-0 top-full z-header flex flex-col gap-0.5 py-3"
          >
            <li v-for="child in menu.children" :key="child.title">
              <RouterLink
                :to="child.to"
                :class="subItemClass(isChildActive(child, route.path, route.fullPath))"
                :aria-current="
                  isChildActive(child, route.path, route.fullPath) ? 'page' : undefined
                "
                @click="scrollTop(child.to, $event)"
              >
                {{ child.title }}
              </RouterLink>
            </li>
          </ul>
        </Transition>
      </li>
    </ul>
    <Transition name="menu-drop">
      <div
        v-show="isExpanded"
        class="absolute inset-x-(--container-gutter) top-full rounded-b-md border border-border bg-surface shadow-md"
        :style="{ height: `${panelHeight}px` }"
        data-testid="menu-panel"
        aria-hidden="true"
      />
    </Transition>
  </nav>
</template>
