<script setup>
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const router = useRouter()

async function onLogout() {
  await auth.logout()
  router.push({ name: 'map' })
}
</script>

<template>
  <header class="header">
    <div class="inner">
      <RouterLink to="/map" class="brand" aria-label="제철 한 상 홈">
        <svg class="logo" viewBox="0 0 32 32" aria-hidden="true">
          <rect width="32" height="32" rx="9" fill="var(--accent)" />
          <path d="M16 13c0-3.2 1.9-5.6 5.4-6.4-.2 3.5-2.3 5.9-5.4 6.4Z" fill="#c8f0b4" />
          <path d="M16 13c-.4-2.4-2-4.1-4.6-4.6.2 2.7 1.9 4.4 4.6 4.6Z" fill="#9fd889" />
          <path d="M6 15.5h20a10 10 0 0 1-20 0Z" fill="var(--surface)" />
          <rect x="12" y="25" width="8" height="2" rx="1" fill="var(--surface)" />
        </svg>
        <span class="brand-name">제철 한 상</span>
      </RouterLink>

      <nav class="nav" aria-label="주 메뉴">
        <RouterLink to="/map">제철 지도</RouterLink>
        <RouterLink to="/recipes">레시피</RouterLink>
        <RouterLink to="/challenges">챌린지</RouterLink>
        <RouterLink to="/board">커뮤니티</RouterLink>
        <RouterLink v-if="auth.isLoggedIn" to="/me/recipes" class="only-mobile">내 레시피북</RouterLink>
      </nav>

      <nav class="nav nav--me" aria-label="개인 메뉴">
        <template v-if="auth.isLoggedIn">
          <RouterLink to="/me/recipes" class="hide-mobile">내 레시피북</RouterLink>
          <RouterLink to="/me" class="me" :title="`${auth.user.nickname}님`">
            <span class="avatar" aria-hidden="true">{{ auth.user.nickname?.slice(0, 1) }}</span>
            <span class="me-name">{{ auth.user.nickname }}님</span>
          </RouterLink>
          <button type="button" class="link-button logout" @click="onLogout">로그아웃</button>
        </template>
        <!-- 서버가 꺼져 로그인 여부를 모를 때는 로그아웃된 것처럼 보이지 않게 비워 둔다 -->
        <template v-else-if="auth.restored">
          <RouterLink to="/login">로그인</RouterLink>
          <RouterLink to="/signup" class="signup">회원가입</RouterLink>
        </template>
      </nav>
    </div>
  </header>
</template>

<style scoped>
.header {
  position: sticky;
  top: 0;
  z-index: 50;
  border-bottom: 1px solid var(--line);
  /* backdrop-filter(흐림)는 카카오맵 위에서 렌더링이 무거워 쓰지 않는다 */
  background: rgba(255, 253, 248, 0.97);
  box-shadow: 0 1px 0 rgba(64, 52, 28, 0.03);
}
.inner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1.75rem;
  max-width: 1160px;
  margin: 0 auto;
  padding: 0.7rem 1.25rem;
}
.brand {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  color: var(--text);
  text-decoration: none;
}
.logo {
  width: 34px;
  height: 34px;
  flex: none;
}
.brand-name {
  font-family: var(--font-serif);
  font-size: 1.3rem;
  font-weight: 700;
  letter-spacing: -0.02em;
}
.nav {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem;
}
.nav--me {
  margin-left: auto;
}
.nav a,
.logout {
  padding: 0.4rem 0.8rem;
  border-radius: 999px;
  color: var(--text);
  font-size: 0.95rem;
  text-decoration: none;
  white-space: nowrap;
  transition: background-color 0.15s, color 0.15s;
}
.nav a:hover,
.logout:hover {
  background: var(--surface-2);
  color: var(--text);
}
.nav a.router-link-active {
  background: var(--accent-soft);
  color: var(--accent-strong);
  font-weight: 600;
}
.me {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
}
.avatar {
  display: inline-grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--point-soft);
  color: var(--point);
  font-size: 0.8rem;
  font-weight: 700;
}
.logout {
  color: var(--muted);
}
.nav a.signup {
  background: var(--accent);
  color: #fff;
  font-weight: 600;
}
.nav a.signup:hover {
  background: var(--accent-strong);
  color: #fff;
}
.nav a.only-mobile {
  display: none;
}
@media (max-width: 760px) {
  .nav a.only-mobile {
    display: inline-block;
  }
  .nav a.hide-mobile {
    display: none;
  }
  .inner {
    gap: 0.4rem 0.5rem;
    padding: 0.6rem 1rem;
  }
  .logo {
    width: 30px;
    height: 30px;
  }
  .brand-name {
    font-size: 1.15rem;
  }
  /* 주 메뉴는 둘째 줄에서 가로로 밀어 보기 (스크롤 막대는 숨김) */
  .nav {
    order: 3;
    width: 100%;
    flex-wrap: nowrap;
    overflow-x: auto;
    scrollbar-width: none;
    margin: 0 -0.25rem;
  }
  .nav::-webkit-scrollbar {
    display: none;
  }
  /* 개인 메뉴는 로고 옆 한 줄: 닉네임은 아바타만 */
  .nav--me {
    order: 2;
    width: auto;
    margin: 0 0 0 auto;
    overflow: visible;
  }
  .nav--me a,
  .nav--me .logout {
    padding: 0.35rem 0.55rem;
    font-size: 0.85rem;
  }
  .me-name {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
  }
}
</style>
