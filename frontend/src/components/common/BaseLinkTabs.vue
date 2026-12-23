<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useRevealCurrent } from '@/composables/useRevealCurrent'
import { useTabIndicator } from '@/composables/useTabIndicator'
import { cn } from '@/utils/cn'

// 탭마다 자기 주소가 있는 밑줄 탭(마이페이지, 소개·약관). 좁은 화면은 줄을 가로로 밀어 본다.
export interface LinkTab {
  to: string
  title: string
  active: boolean
}

interface Props {
  label: string
  items: LinkTab[]
  /** 글자를 굵지 않게(소개·약관 화면) */
  plain?: boolean
}

const { plain = false } = defineProps<Props>()
const route = useRoute()

const row = useTemplateRef<HTMLElement>('row')
useRevealCurrent(row)
const { style: indicatorStyle, isAnimated } = useTabIndicator(row, () => route.fullPath)
</script>

<template>
  <nav :aria-label="label" class="print:hidden">
    <ul ref="row" class="relative flex overflow-x-auto border-b border-line px-2">
      <li
        aria-hidden="true"
        role="presentation"
        :class="
          cn(
            'pointer-events-none absolute top-0 left-0 border-b-2 border-primary-600',
            isAnimated && 'transition-indicator',
          )
        "
        :style="indicatorStyle"
      />
      <li v-for="item in items" :key="item.to" class="shrink-0">
        <RouterLink
          :to="item.to"
          :class="
            cn(
              'flex min-h-12 items-center px-4 font-component text-body-md whitespace-nowrap no-underline transition-colors duration-fast ease-out-soft max-md:px-3.5',
              plain ? 'font-normal' : 'font-medium',
              item.active ? 'text-primary-600' : 'text-ink-soft hover:text-ink',
            )
          "
          :aria-current="item.active ? 'page' : undefined"
          :data-tab-active="item.active"
        >
          {{ item.title }}
        </RouterLink>
      </li>
    </ul>
  </nav>
</template>
