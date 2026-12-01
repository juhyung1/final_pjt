<script setup>
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import BaseButton from '@/components/base/BaseButton.vue'

// GNB: 화면목록 §2. match 는 그 메뉴가 "현재 위치"로 표시될 경로 접두사.
const MENUS = [
  { to: '/', label: '홈', match: [] }, // 홈은 정확히 '/' 일 때만
  { to: '/experiences', label: '경험 기록', match: ['/experiences'] },
  { to: '/analysis', label: '직무 분석', match: ['/analysis'] },
  { to: '/experiments', label: '실험', match: ['/experiments'] },
  { to: '/jobs', label: '직무·공고', match: ['/jobs', '/postings', '/scraps'] },
  { to: '/community', label: '커뮤니티', match: ['/community'] },
  { to: '/challenges', label: '챌린지', match: ['/challenges'] },
  { to: '/me', label: '마이', match: ['/me', '/users'] },
]
const ADMIN_MENU = { to: '/admin/postings', label: '운영', match: ['/admin'] }

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const menus = computed(() => (auth.isAdmin ? [...MENUS, ADMIN_MENU] : MENUS))
const open = ref(false)
const loggingOut = ref(false)

function isActive(menu) {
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
</script>

<template>
  <header class="header" @keydown.esc="open = false">
    <div class="container header__bar">
      <RouterLink to="/" class="header__brand">직무실험실</RouterLink>

      <button
        type="button"
        class="header__toggle"
        :aria-expanded="open"
        aria-controls="gnb"
        aria-label="메뉴"
        @click="open = !open"
      >
        <span class="header__burger" :class="{ 'header__burger--open': open }" />
      </button>

      <div id="gnb" class="header__menu" :class="{ 'header__menu--open': open }">
        <nav aria-label="주 메뉴">
          <ul class="header__list">
            <li v-for="menu in menus" :key="menu.to">
              <RouterLink
                :to="menu.to"
                class="header__link"
                :class="{ 'header__link--active': isActive(menu) }"
                :aria-current="isActive(menu) ? 'page' : undefined"
              >
                {{ menu.label }}
              </RouterLink>
            </li>
          </ul>
        </nav>

        <div class="header__auth">
          <template v-if="auth.isLoggedIn">
            <span class="header__user">{{ auth.user.nickname }}</span>
            <BaseButton variant="secondary" size="sm" :loading="loggingOut" @click="onLogout">
              로그아웃
            </BaseButton>
          </template>
          <RouterLink v-else to="/login" class="header__login">로그인</RouterLink>
        </div>
      </div>
    </div>
  </header>
</template>

<style scoped>
.header {
  position: sticky;
  top: 0;
  z-index: var(--z-header);
  background: var(--color-surface);
  border-bottom: 1px solid var(--color-border);
}

.header__bar {
  position: relative;
  display: flex;
  align-items: center;
  gap: var(--space-6);
  min-height: var(--header-height);
}

.header__brand {
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-bold);
  color: var(--color-primary-600);
  text-decoration: none;
  white-space: nowrap;
}

.header__menu {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
}

.header__list {
  display: flex;
  gap: var(--space-1);
}

.header__link {
  display: block;
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-md);
  color: var(--color-text);
  text-decoration: none;
  white-space: nowrap;
}

.header__link:hover {
  background: var(--color-neutral-100);
}

.header__link--active {
  background: var(--color-primary-50);
  color: var(--color-primary-700);
  font-weight: var(--font-weight-bold);
}

.header__auth {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.header__user {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.header__login {
  display: inline-flex;
  align-items: center;
  min-height: 32px;
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-md);
  background: var(--color-primary-600);
  color: var(--color-text-inverse);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  text-decoration: none;
}

.header__toggle {
  display: none;
  margin-left: auto;
  width: 44px;
  height: 44px;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: var(--radius-md);
  background: transparent;
}

.header__burger,
.header__burger::before,
.header__burger::after {
  display: block;
  width: 20px;
  height: 2px;
  background: var(--color-text);
  transition: transform 0.2s;
}

.header__burger {
  position: relative;
}

.header__burger::before,
.header__burger::after {
  content: '';
  position: absolute;
  left: 0;
}

.header__burger::before {
  top: -6px;
}

.header__burger::after {
  top: 6px;
}

.header__burger--open {
  background: transparent;
}

.header__burger--open::before {
  top: 0;
  transform: rotate(45deg);
}

.header__burger--open::after {
  top: 0;
  transform: rotate(-45deg);
}

/* 769~1023px 에서도 한 줄에 들어가도록 여백을 줄인다 */
@media (min-width: 769px) and (max-width: 1023px) {
  .header__bar {
    gap: var(--space-3);
  }

  .header__link {
    padding-inline: var(--space-2);
    font-size: var(--font-size-sm);
  }

  .header__user {
    display: none;
  }
}

/* 모바일/태블릿 기준: 768px 이하에서 햄버거 */
@media (max-width: 768px) {
  .header__toggle {
    display: inline-flex;
  }

  .header__menu {
    display: none;
    position: absolute;
    top: 100%;
    left: 0;
    right: 0;
    flex-direction: column;
    align-items: stretch;
    padding: var(--space-2) var(--space-4) var(--space-4);
    background: var(--color-surface);
    border-bottom: 1px solid var(--color-border);
    box-shadow: var(--shadow-md);
  }

  .header__menu--open {
    display: flex;
  }

  .header__list {
    flex-direction: column;
  }

  .header__link {
    padding: var(--space-3);
  }

  .header__auth {
    justify-content: space-between;
    padding: var(--space-3) var(--space-3) 0;
    border-top: 1px solid var(--color-border);
  }
}
</style>
