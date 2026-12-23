<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseLinkTabs from '@/components/common/BaseLinkTabs.vue'
import { FOOTER_PAGES } from './footerPages'

// 서비스 소개·이용약관·개인정보처리방침 공통 틀(12/23): 상자 하나 안의 밑줄 탭으로 세 쪽을 오간다. 주소는 셋 그대로다.
// 라우트 meta.footerPage(about|terms|privacy)로 내용을 고른다. 글씨는 모두 보통 굵기이고 조항 제목은 크기와 색으로 구분한다.
const route = useRoute()
const page = computed(() => FOOTER_PAGES.find((p) => p.key === route.meta.footerPage))
const tabs = computed(() =>
  FOOTER_PAGES.map((p) => ({ to: p.path, title: p.tab, active: p.key === page.value?.key })),
)
</script>

<template>
  <BaseCard v-if="page" class="mx-auto w-full max-w-200">
    <BaseLinkTabs label="서비스 안내" :items="tabs" plain />
    <article class="flex flex-col gap-6 pt-6">
      <h1 class="font-component text-title-md font-normal text-ink">{{ page.label }}</h1>
      <section
        v-for="section in page.sections"
        :key="section.heading"
        class="flex flex-col gap-1.5"
      >
        <h2 class="font-component text-body-md font-normal text-primary-600">
          {{ section.heading }}
        </h2>
        <p class="text-sm text-prose text-ink-soft">{{ section.body }}</p>
      </section>
    </article>
  </BaseCard>
</template>
