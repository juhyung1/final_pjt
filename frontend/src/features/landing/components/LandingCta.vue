<script setup lang="ts">
import { ref } from 'vue'
import { useRevealOnce } from '@/composables/useRevealOnce'
import { cn } from '@/utils/cn'
import BaseButton from '@/components/common/BaseButton.vue'
import logo from '@/assets/brand/fitroute-logo.svg'

const root = ref<HTMLElement | null>(null)
const reveal = useRevealOnce(root)
</script>

<template>
  <section ref="root" :class="cn('container pb-14', reveal)">
    <div class="flex flex-col items-start gap-5 rounded-modal bg-primary-50 p-8">
      <h2 class="font-heading text-landing-sm tracking-tighter text-ink">
        내가 해본 일 하나로 시작하세요
      </h2>
      <p class="text-md text-ink-soft">
        남긴 기록은 분석의 근거가 되고, 다음 실험을 고르는 데 쓰입니다.
      </p>
      <BaseButton :to="{ name: 'Signup' }">경험 기록 시작</BaseButton>
    </div>
    <footer class="mt-8 flex flex-wrap items-start justify-between gap-6 border-t border-line pt-8">
      <div class="flex flex-col gap-4">
        <img :src="logo" alt="fitroute" class="w-fit" />
        <p class="text-label text-ink-soft">경험을 기록하고 직무를 실험하는 탐색 서비스</p>
      </div>
      <nav class="flex gap-4" aria-label="바로가기">
        <a href="#how" class="px-3 py-2 text-sm font-semibold text-ink no-underline">사용 방법</a>
        <a href="#map" class="px-3 py-2 text-sm font-semibold text-ink no-underline"
          >직무 지도 체험</a
        >
        <RouterLink
          :to="{ name: 'Login' }"
          class="px-3 py-2 text-sm font-semibold text-ink no-underline"
        >
          로그인
        </RouterLink>
      </nav>
    </footer>
  </section>
</template>
