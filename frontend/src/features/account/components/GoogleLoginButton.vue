<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { googleStartUrl } from '@/api/googleAuth'
import { safeRedirect } from '@/utils/redirect'

// "Google로 계속하기"(로그인·회원가입 화면). 같은 창에서 서버의 구글 로그인 시작 주소로 간다(구글 승인 화면을 거쳐 돌아온다).
// BaseButton 의 href 는 새 탭으로 열려서 쓰지 않고 링크를 직접 그린다. 이 방법을 권하려고 옅은 파랑 바탕·파랑 테두리·
// "가장 간편해요" 표시를 붙였다(같은 화면의 다른 버튼은 secondary 로 둔다).
// G 표시는 구글 로그인 버튼 안내(Google Identity 브랜드 가이드)의 4색 로고를 그대로 그렸다.
const route = useRoute()
const href = computed(() => googleStartUrl('login', safeRedirect(route.query.redirect)))
</script>

<template>
  <a
    :href="href"
    class="flex min-h-12 w-full flex-wrap items-center justify-center gap-2 rounded-md border border-primary-500 bg-primary-50 px-3 py-2 font-component text-md leading-none font-bold text-ink no-underline transition duration-fast ease-out-soft hover:border-primary-600 hover:shadow-sm active:scale-98"
  >
    <!-- 로고 색은 그대로 두고 흰 바탕 위에 올린다 -->
    <span class="inline-flex size-7 shrink-0 items-center justify-center rounded-sm bg-white">
      <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
        <path
          fill="#EA4335"
          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
        />
        <path
          fill="#4285F4"
          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
        />
        <path
          fill="#FBBC05"
          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
        />
        <path
          fill="#34A853"
          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
        />
      </svg>
    </span>
    Google로 계속하기
    <span class="rounded-full bg-primary-600 px-2 py-1 text-xs font-bold text-text-inverse">
      가장 간편해요
    </span>
  </a>
</template>
