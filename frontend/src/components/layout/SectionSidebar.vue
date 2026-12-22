<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { cn } from '@/utils/cn'
import { isChildActive, type NavMenu } from './navMenus'

// 화면 왼쪽 사이드바(12/22): 지금 메뉴의 세부 목록. 상단바 세부 메뉴와 같은 목록(navMenus.ts)을 쓴다.
// 상단 메뉴가 보이는 1100px 부터 나온다. 그 아래에서는 같은 목록이 전체 메뉴(햄버거)에 있다.
// isAlways(마이페이지·설정): 상단 메뉴에 없는 목록이라 좁은 화면에서도 가로로 밀어 보는 한 줄로 보인다.
interface Props {
  menu: NavMenu
  isAlways?: boolean
}

const { menu, isAlways = false } = defineProps<Props>()
const route = useRoute()
const isActive = (child: NonNullable<NavMenu['children']>[number]) =>
  isChildActive(child, route.path, route.fullPath)

// 좁은 화면의 가로 줄에서 지금 항목이 화면 밖에 있으면 줄만 옆으로 밀어 보이게 한다(문서는 움직이지 않는다).
const list = ref<HTMLElement | null>(null)
function revealActive() {
  const row = list.value
  const active = row?.querySelector<HTMLElement>('[aria-current="page"]')
  if (!row || !active || row.scrollWidth <= row.clientWidth) return
  const gap = active.getBoundingClientRect().left - row.getBoundingClientRect().left
  row.scrollLeft += gap - (row.clientWidth - active.offsetWidth) / 2
}
onMounted(revealActive)
watch(() => route.fullPath, revealActive, { flush: 'post' })
</script>

<template>
  <nav
    :aria-label="`${menu.label} 메뉴`"
    :class="
      cn(
        'min-w-0 print:hidden min-[1100px]:sticky min-[1100px]:top-[calc(var(--header-height)+--spacing(9))]',
        !isAlways && 'max-[1099px]:hidden',
      )
    "
  >
    <p class="border-b border-ink pb-3 font-heading text-title-card text-ink max-[1099px]:hidden">
      {{ menu.label }}
    </p>
    <ul
      ref="list"
      class="flex gap-1 max-[1099px]:overflow-x-auto max-[1099px]:border-b max-[1099px]:border-line max-[1099px]:pb-2 min-[1100px]:flex-col min-[1100px]:pt-3"
    >
      <li v-for="child in menu.children" :key="child.to" class="shrink-0">
        <RouterLink
          :to="child.to"
          :class="
            cn(
              'flex min-h-11 items-center rounded-md px-3 text-body-md whitespace-nowrap no-underline transition-colors duration-fast ease-out-soft',
              isActive(child)
                ? 'bg-primary-50 font-semibold text-primary-800'
                : 'text-ink-soft hover:bg-neutral-100 hover:text-text',
            )
          "
          :aria-current="isActive(child) ? 'page' : undefined"
        >
          {{ child.title }}
        </RouterLink>
      </li>
    </ul>
  </nav>
</template>
