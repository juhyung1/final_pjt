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
    <RouterLink to="/map" class="brand">제철 한 상</RouterLink>

    <nav class="nav" aria-label="주 메뉴">
      <RouterLink to="/map">제철 지도</RouterLink>
      <RouterLink to="/recipes">레시피</RouterLink>
      <RouterLink to="/challenges">챌린지</RouterLink>
      <RouterLink to="/board">커뮤니티</RouterLink>
    </nav>

    <nav class="nav nav--me" aria-label="개인 메뉴">
      <template v-if="auth.isLoggedIn">
        <RouterLink to="/me/recipes">내 레시피북</RouterLink>
        <RouterLink to="/me">{{ auth.user.nickname }}님</RouterLink>
        <button type="button" class="link-button" @click="onLogout">로그아웃</button>
      </template>
      <template v-else>
        <RouterLink to="/login">로그인</RouterLink>
        <RouterLink to="/signup">회원가입</RouterLink>
      </template>
    </nav>
  </header>
</template>

<style scoped>
.header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem 1.5rem;
  padding: 0.75rem 1.25rem;
  border-bottom: 1px solid var(--line);
  background: var(--surface);
}
.brand {
  font-weight: 700;
  font-size: 1.15rem;
  color: var(--accent);
  text-decoration: none;
}
.nav {
  display: flex;
  gap: 1rem;
  flex-wrap: wrap;
}
.nav--me {
  margin-left: auto;
}
.nav a {
  color: var(--text);
  text-decoration: none;
}
.nav a.router-link-active {
  color: var(--accent);
  font-weight: 600;
}
</style>
