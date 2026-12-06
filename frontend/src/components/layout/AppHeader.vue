<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import BaseButton from '@/components/common/BaseButton.vue'
import logo from '@/assets/brand/fitroute-logo.svg'
import { cn } from '@/utils/cn'
import AppDropdown, { type DropdownItem } from './AppDropdown.vue'

// 상단바: Figma "공통 / 상단바 · 12/04 결정 반영"(auth=guest·member·admin). 높이 72, 메뉴 항목 48(안쪽 여백 16×12, 모서리 8,
// 글자 S-Core Dream 16 굵게). 현재 위치는 primary-50 배경·primary-800 글자, 마우스를 올리면 neutral-100.
// match 는 그 메뉴가 "현재 위치"로 표시될 경로 접두사.
interface Menu {
  label: string
  to: string
  match: string[]
}

const MENUS: Menu[] = [
  { label: '홈', to: '/', match: [] }, // 홈은 정확히 '/' 일 때만
  { label: '경험 기록', to: '/experiences', match: ['/experiences'] },
  { label: '직무 분석', to: '/analysis', match: ['/analysis', '/jobs', '/cards'] },
  { label: '실험실', to: '/experiments', match: ['/experiments'] },
  { label: '채용 공고', to: '/postings', match: ['/postings', '/scraps', '/schedules'] },
]
const ADMIN_MENU: Menu = { label: '운영', to: '/admin/postings', match: ['/admin'] }
const COMMUNITY_MATCH = ['/community', '/challenges']
// Figma "상단바 / 커뮤니티 하위 메뉴"
const COMMUNITY_ITEMS: DropdownItem[] = [
  { to: '/community', title: '게시판', description: '자유 글·질문' },
  { to: '/community/challenges', title: '챌린지', description: '함께 하는 실험 챌린지' },
]
// 확인 필요: Figma 에 "내 계정" 메뉴 안쪽 화면이 없다. 지금 경로가 있는 화면을 모아 두었다.
const ACCOUNT_ITEMS: DropdownItem[] = [
  { to: '/me', title: '마이페이지' },
  { to: '/schedules', title: '내 일정' },
  { to: '/team', title: '팀' },
  { to: '/shares', title: '공유 관리' },
  { to: '/github', title: 'GitHub 연결' },
]

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const menus = computed(() => (auth.isAdmin ? [...MENUS, ADMIN_MENU] : MENUS))
const open = ref(false)
const loggingOut = ref(false)

function matches(prefixes: string[]): boolean {
  return prefixes.some((prefix) => route.path === prefix || route.path.startsWith(`${prefix}/`))
}
const isActive = (menu: Menu): boolean =>
  menu.to === '/' ? route.path === '/' : matches(menu.match)

async function onLogout() {
  loggingOut.value = true
  try {
    await auth.logout()
  } finally {
    loggingOut.value = false
  }
  router.replace('/login')
}

async function onLogoutFrom(close: () => void) {
  close()
  await onLogout()
}

// 화면을 옮기면 모바일 메뉴를 닫는다.
watch(
  () => route.fullPath,
  () => {
    open.value = false
  },
)

const ITEM =
  'flex min-h-12 items-center gap-1 rounded-md px-4 py-3 font-component text-md font-semibold whitespace-nowrap no-underline max-md:min-h-11 hover:bg-neutral-100'
const itemClass = (active: boolean) =>
  cn(ITEM, active ? 'bg-primary-50 text-primary-800' : 'text-text')
// 햄버거 막대 세 개. 열리면 위·아래 막대가 X 모양으로 돌아가고 가운데 막대는 사라진다.
const BAR = 'block h-0.5 w-5 bg-text transition-transform'
</script>

<template>
  <header
    class="sticky top-0 z-header flex min-h-14 border-b border-border bg-surface md:min-h-18 print:hidden"
    @keydown.esc="open = false"
  >
    <div class="container relative flex items-center gap-6 max-md:gap-3">
      <RouterLink to="/" class="shrink-0" aria-label="fitroute 홈">
        <img :src="logo" alt="fitroute" width="126" height="26" class="block h-6.5 w-auto" />
      </RouterLink>

      <button
        type="button"
        class="ml-auto flex size-11 flex-col items-center justify-center gap-1.5 rounded-md md:hidden"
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
            'max-md:border-b max-md:border-border max-md:bg-surface max-md:px-4 max-md:pt-2 max-md:pb-4',
            open ? 'max-md:flex' : 'max-md:hidden',
          )
        "
      >
        <nav aria-label="주 메뉴" class="md:mx-auto">
          <ul class="flex gap-1 max-md:flex-col">
            <li v-for="menu in menus.slice(0, 5)" :key="menu.to">
              <RouterLink
                :to="menu.to"
                :class="itemClass(isActive(menu))"
                :aria-current="isActive(menu) ? 'page' : undefined"
              >
                {{ menu.label }}
              </RouterLink>
            </li>
            <li>
              <AppDropdown
                :items="COMMUNITY_ITEMS"
                label="커뮤니티 메뉴"
                :trigger-class="itemClass(matches(COMMUNITY_MATCH))"
              >
                커뮤니티
                <svg width="8" height="4" viewBox="0 0 8 4" fill="none" aria-hidden="true">
                  <path
                    d="M1 .75 4 3.25 7 .75"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </AppDropdown>
            </li>
            <li v-if="auth.isAdmin">
              <RouterLink
                :to="ADMIN_MENU.to"
                :class="itemClass(isActive(ADMIN_MENU))"
                :aria-current="isActive(ADMIN_MENU) ? 'page' : undefined"
              >
                {{ ADMIN_MENU.label }}
              </RouterLink>
            </li>
          </ul>
        </nav>

        <div class="flex items-center gap-2 max-md:border-t max-md:border-border max-md:pt-3">
          <AppDropdown
            v-if="auth.isLoggedIn"
            :items="ACCOUNT_ITEMS"
            label="내 계정 메뉴"
            align="right"
            trigger-class="flex min-h-11 items-center gap-2 rounded-full px-3 py-2 hover:bg-neutral-100"
          >
            <span class="size-7 rounded-full bg-primary-100" aria-hidden="true" />
            <span class="font-component text-sm font-semibold text-text">
              {{ auth.user?.nickname }}
            </span>
            <template #footer="{ close }">
              <BaseButton
                variant="ghost"
                size="sm"
                :loading="loggingOut"
                @click="onLogoutFrom(close)"
              >
                로그아웃
              </BaseButton>
            </template>
          </AppDropdown>
          <template v-else>
            <BaseButton to="/login" variant="ghost">로그인</BaseButton>
            <BaseButton to="/signup">회원가입</BaseButton>
          </template>
        </div>
      </div>
    </div>
  </header>
</template>
