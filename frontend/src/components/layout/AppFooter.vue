<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { CONTACT_EMAIL, CONTACT_LABEL, FOOTER_PAGES } from '@/views/legal/footerPages'

// 하단: Figma "공통 / 하단 링크". 왼쪽 "© 연도 fitroute", 오른쪽 링크 4개(13px), 위쪽 선 1px.
// 링크는 회색(text-muted)에 밑줄이 없고, 마우스를 올리면 글자색(text)만 진해진다(12/21 QA 3차). 키보드 초점은 전역 :focus-visible 이 그린다.
// 서비스 소개·이용약관·개인정보처리방침은 공개 정적 쪽(views/legal)으로 잇는다.
// 문의하기: footerPages.ts 의 CONTACT_EMAIL 이 있으면 mailto: 링크, 비어 있으면 링크 없이 글자만 둔다.
// 경험 기록 작성(S-07)·로그인(S-01)·공고(S-19·S-20)는 Figma 에서 12/04 변형("공통 하단 · 12/04 결정 반영", 높이 50,
// 가운데 정렬 저작권 안내 한 줄)을 쓴다. 라우트 meta.footer 가 'notice' 인 화면이 그렇다.
const route = useRoute()
const isNotice = computed(() => route.meta.footer === 'notice')
const year = new Date().getFullYear()
</script>

<template>
  <footer class="border-t border-line bg-surface print:hidden">
    <p
      v-if="isNotice"
      class="container flex min-h-12.5 items-center justify-center py-6 text-center font-component text-xs text-text-muted"
    >
      © {{ year }} Fitroute · 채용 공고 정보의 저작권은 각 출처에 있으며, 공고마다 원문 링크를
      표시합니다
    </p>
    <div v-else class="container flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-4">
      <p class="text-label text-ink-soft">© {{ year }} Fitroute</p>
      <!-- 모바일 오른쪽 여백: 짧은 화면에서 AI 도우미 버튼이 마지막 링크를 가리지 않게 한다 -->
      <ul class="flex flex-wrap gap-4 text-label text-text-muted max-md:pr-8">
        <li v-for="page in FOOTER_PAGES" :key="page.key">
          <RouterLink
            :to="{ name: page.routeName }"
            class="text-text-muted transition-colors duration-fast ease-out-soft hover:text-text"
          >
            {{ page.label }}
          </RouterLink>
        </li>
        <li>
          <a
            v-if="CONTACT_EMAIL"
            :href="`mailto:${CONTACT_EMAIL}`"
            class="text-text-muted transition-colors duration-fast ease-out-soft hover:text-text"
          >
            {{ CONTACT_LABEL }}
          </a>
          <template v-else>{{ CONTACT_LABEL }}</template>
        </li>
      </ul>
    </div>
  </footer>
</template>
