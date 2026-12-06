<script setup lang="ts">
import { onBeforeUnmount, ref, useId, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { cn } from '@/utils/cn'

// 상단바 드롭다운. Figma "상단바 / 커뮤니티 하위 메뉴"(r12, 안쪽 여백 8, 항목 안쪽 여백 12×8, 그림자 shadow/md)를 따른다.
// 트리거 안은 기본 슬롯, 패널 아래 덧붙일 것(로그아웃 같은 동작)은 footer 슬롯으로 넘긴다.
// 바깥 클릭·Esc 로 닫히고, 항목을 누르면 닫힌다.
export interface DropdownItem {
  to: string
  title: string
  description?: string
}

interface Props {
  items: DropdownItem[]
  label: string // 트리거 버튼의 접근성 이름
  triggerClass?: string
  align?: 'left' | 'right'
}

const { items, label, triggerClass = '', align = 'left' } = defineProps<Props>()

const open = ref(false)
const root = ref<HTMLElement | null>(null)
const panelId = useId()

function onDocumentPointerDown(event: Event) {
  if (event.target instanceof Node && root.value && !root.value.contains(event.target)) {
    open.value = false
  }
}

watch(open, (isOpen) => {
  if (isOpen) document.addEventListener('pointerdown', onDocumentPointerDown)
  else document.removeEventListener('pointerdown', onDocumentPointerDown)
})
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocumentPointerDown))
</script>

<template>
  <div ref="root" class="relative" @keydown.esc="open = false">
    <button
      type="button"
      :class="triggerClass"
      :aria-label="label"
      :aria-expanded="open"
      :aria-controls="panelId"
      @click="open = !open"
    >
      <slot />
    </button>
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
      <RouterLink
        v-for="item in items"
        :key="item.to"
        :to="item.to"
        class="flex flex-col rounded-md px-3 py-2 no-underline hover:bg-neutral-100"
        @click="open = false"
      >
        <span class="font-component text-sm font-semibold text-text">{{ item.title }}</span>
        <span v-if="item.description" class="text-xs text-text-muted">{{ item.description }}</span>
      </RouterLink>
      <slot name="footer" :close="() => (open = false)" />
    </div>
  </div>
</template>
