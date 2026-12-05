<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import BaseButton from '@/components/common/BaseButton.vue'
import { cn } from '@/utils/cn'

// GNB: 화면목록 §2. match 는 그 메뉴가 "현재 위치"로 표시될 경로 접두사.
interface Menu {
  to: string
  label: string
  match: string[]
}

const MENUS: Menu[] = [
  { to: '/', label: '홈', match: [] }, // 홈은 정확히 '/' 일 때만
  { to: '/experiences', label: '경험 기록', match: ['/experiences'] },
  { to: '/analysis', label: '직무 분석', match: ['/analysis'] },
  { to: '/experiments', label: '실험', match: ['/experiments'] },
  { to: '/jobs', label: '직무·공고', match: ['/jobs', '/postings', '/scraps'] },
  { to: '/community', label: '커뮤니티', match: ['/community'] },
  { to: '/challenges', label: '챌린지', match: ['/challenges'] },
  { to: '/me', label: '마이', match: ['/me', '/users'] },
]
const ADMIN_MENU: Menu = { to: '/admin/postings', label: '운영', match: ['/admin'] }

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const menus = computed(() => (auth.isAdmin ? [...MENUS, ADMIN_MENU] : MENUS))
const open = ref(false)
const loggingOut = ref(false)

function isActive(menu: Menu): boolean {
  if (menu.to === '/') return route.path === '/'
  return menu.match.some((prefix) => route.path === prefix || route.path.startsWith(`${prefix}/`))
}

async function onLogout() {
  loggingOut.value = true
  try {
    await auth.logout()
  } finally {
    loggingOut.value = false
  }
  router.replace('/login')
}

// 화면을 옮기면 모바일 메뉴를 닫는다.
watch(
  () => route.fullPath,
  () => {
    open.value = false
  },
)

// 햄버거 막대 세 개. 열리면 위·아래 막대가 X 모양으로 돌아가고 가운데 막대는 사라진다.
const BAR = 'block h-0.5 w-5 bg-ink transition-transform'
</script>

<template>
  <header
    class="sticky top-0 z-header border-b border-line-card bg-white print:hidden"
    @keydown.esc="open = false"
  >
    <div class="container relative flex min-h-14 items-center gap-6 max-md:gap-3 md:min-h-18">
      <RouterLink
        to="/"
        class="font-heading text-title-sm font-bold whitespace-nowrap text-primary no-underline"
      >
        직무실험실
      </RouterLink>

      <button
        type="button"
        class="ml-auto flex size-11 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-control border-0 bg-transparent p-0 md:hidden"
        :aria-expanded="open"
        aria-controls="gnb"
        aria-label="메뉴"
        @click="open = !open"
      >
        <span :class="cn(BAR, open && 'translate-y-2 rotate-45')" />
        <span :class="cn(BAR, open && 'opacity-0')" />
        <span :class="cn(BAR, open && '-translate-y-2 -rotate-45')" />
      </button>

      <div
        id="gnb"
        :class="
          cn(
            'flex-1 items-center justify-between gap-4 md:flex',
            'max-md:absolute max-md:inset-x-0 max-md:top-full max-md:flex-col max-md:items-stretch',
            'max-md:border-b max-md:border-line-card max-md:bg-white max-md:px-4 max-md:pt-2 max-md:pb-4',
            open ? 'max-md:flex' : 'max-md:hidden',
          )
        "
      >
        <nav aria-label="주 메뉴">
          <ul class="flex gap-1 max-md:flex-col">
            <li v-for="menu in menus" :key="menu.to">
              <RouterLink
                :to="menu.to"
                :class="
                  cn(
                    'block rounded-control px-3 py-2.5 text-body-sm font-semibold whitespace-nowrap no-underline max-md:p-3',
                    'hover:bg-surface-soft',
                    isActive(menu) ? 'bg-primary-soft text-primary-ink' : 'text-ink',
                  )
                "
                :aria-current="isActive(menu) ? 'page' : undefined"
              >
                {{ menu.label }}
              </RouterLink>
            </li>
          </ul>
        </nav>

        <div
          class="flex items-center gap-3 max-md:justify-between max-md:border-t max-md:border-line-card max-md:px-3 max-md:pt-3"
        >
          <template v-if="auth.isLoggedIn">
            <span class="text-body-sm text-ink-soft">{{ auth.user?.nickname }}</span>
            <BaseButton variant="secondary" size="sm" :loading="loggingOut" @click="onLogout">
              로그아웃
            </BaseButton>
          </template>
          <RouterLink
            v-else
            to="/login"
            class="inline-flex min-h-8 items-center rounded-control bg-primary px-3 py-1 text-body-sm font-semibold text-white no-underline"
          >
            로그인
          </RouterLink>
        </div>
      </div>
    </div>
  </header>
</template>
