<script setup lang="ts">
import { ref, useId } from 'vue'
import { RouterLink } from 'vue-router'
import { useDismissible } from '@/composables/useDismissible'
import { cn } from '@/utils/cn'
import type { NavLinkItem } from './navMenus'

// 상단바 드롭다운. Figma "상단바 / 커뮤니티 하위 메뉴"(r12, 지금은 내 계정 메뉴만 씀, 안쪽 여백 8, 항목 안쪽 여백 12×8, 그림자 shadow/md)를 따른다.
// 트리거 안은 기본 슬롯(펼침 여부 open 을 받는다), 패널 위에 덧붙일 것(내 계정 머리말)은 header 슬롯, 아래에 덧붙일 것(로그아웃 같은 동작)은 footer 슬롯으로 넘긴다.
// 지금 보고 있는 화면의 항목은 primary-50 바탕(RouterLink 가 aria-current="page" 도 단다). 내 계정 메뉴가 쓴다(상단바 세부 메뉴는 12/21 개편으로 AppNav 의 펼침 패널로 바뀌었다).
// 바깥 클릭·Esc 로 닫히고(Esc 는 트리거로 포커스를 돌려 준다), 항목을 누르면 닫힌다.
interface Props {
  items: NavLinkItem[]
  label: string // 트리거 버튼의 접근성 이름
  triggerClass?: string
  align?: 'left' | 'right'
}

const { items, label, triggerClass = '', align = 'left' } = defineProps<Props>()

const open = ref(false)
const root = ref<HTMLElement | null>(null)
const trigger = ref<HTMLButtonElement | null>(null)
const panelId = useId()

useDismissible(
  open,
  root,
  () => (open.value = false),
  () => trigger.value?.focus(),
)
</script>

<template>
  <div ref="root" class="relative">
    <button
      ref="trigger"
      type="button"
      :class="triggerClass"
      :aria-label="label"
      :aria-expanded="open"
      :aria-controls="panelId"
      @click="open = !open"
    >
      <slot :open="open" />
    </button>
    <Transition name="drop">
      <div
        v-if="open"
        :id="panelId"
        :class="
          cn(
            'absolute top-full z-header mt-1 flex min-w-45 flex-col gap-1 rounded-lg border border-border bg-surface p-2 shadow-md',
            align === 'right' ? 'right-0' : 'left-0',
          )
        "
      >
        <slot name="header" />
        <RouterLink
          v-for="item in items"
          :key="item.to"
          :to="item.to"
          class="flex flex-col rounded-md px-3 py-2 no-underline transition-colors duration-fast ease-out-soft hover:bg-neutral-100"
          exact-active-class="bg-primary-50 hover:bg-primary-50"
          @click="open = false"
        >
          <span class="font-component text-sm font-semibold text-text">{{ item.title }}</span>
          <span v-if="item.description" class="text-xs text-text-muted">{{
            item.description
          }}</span>
        </RouterLink>
        <slot name="footer" :close="() => (open = false)" />
      </div>
    </Transition>
  </div>
</template>
