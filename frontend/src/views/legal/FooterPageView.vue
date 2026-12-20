<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { FOOTER_PAGES } from './footerPages'

// 서비스 소개·이용약관·개인정보처리방침 공통 틀. 라우트 meta.footerPage(about|terms|privacy)로 내용을 고른다.
// 세 쪽 모두 본문이 있다. 개인정보처리방침의 문의처만 CONTACT_EMAIL 이 정해질 때까지 자리표시자다.
const route = useRoute()
const page = computed(() => FOOTER_PAGES.find((p) => p.key === route.meta.footerPage))
</script>

<template>
  <article v-if="page" class="mx-auto flex w-full max-w-180 flex-col gap-6 py-10">
    <h1 class="font-heading text-display text-ink">{{ page.label }}</h1>
    <section v-for="section in page.sections" :key="section.heading" class="flex flex-col gap-3">
      <h2 class="text-body-md font-semibold text-ink">{{ section.heading }}</h2>
      <p class="text-body-md text-prose text-ink-soft">{{ section.body }}</p>
    </section>
  </article>
</template>
