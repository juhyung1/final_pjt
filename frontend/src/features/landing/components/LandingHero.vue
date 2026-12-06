<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import { HERO_MAP } from '../mapData'
import LandingMap from './LandingMap.vue'

// WF01 첫 화면: 왼쪽 브랜드 메시지 + 오른쪽 직무 지도 예시. 아래에 서비스 흐름 한 줄.
const FLOW = ['경험 기록', '직무 분석', '직무 실험', '회고 · 재분석']
</script>

<template>
  <section class="mx-auto w-full max-w-308 px-4 pt-20">
    <div class="grid items-center gap-12 lg:grid-cols-2">
      <div class="flex flex-col gap-5">
        <p class="font-component text-sm font-medium text-blue-800">경험에서 시작하는 직무 탐색</p>
        <h1 class="font-heading text-landing tracking-tighter text-ink">
          해본 일이 다음<br /><span class="text-blue-800">직무를 알려줘요.</span>
        </h1>
        <p class="max-w-122 text-lg text-ink-soft">
          내 경험을 기록하고, 관심 있는 직무의 실제 작업을 해보세요. 무엇이 맞는지 실험하고 비교할
          수 있어요.
        </p>
        <div class="flex items-center gap-2.5">
          <BaseButton size="frame" :to="{ name: 'Signup' }">직무 탐색 시작</BaseButton>
          <BaseButton variant="outline" size="frame" :to="{ name: 'Signup' }">
            예시 경험 체험하기
          </BaseButton>
        </div>
        <p class="text-label text-ink-soft">로그인 없이 경험 기록부터 시작할 수 있어요.</p>
      </div>
      <div id="map" class="rounded-modal border border-primary-100 bg-primary-50/40 p-6">
        <p
          class="mb-2 inline-block rounded-md bg-primary-50 px-2 py-1 text-xs font-semibold text-blue-800"
        >
          직무 지도 예시
        </p>
        <h2 class="mb-4 font-heading text-lg text-ink">경험에서 출발하는 직무 지도</h2>
        <div class="rounded-lg border border-line-card bg-surface p-1">
          <LandingMap :layout="HERO_MAP" />
        </div>
        <RouterLink
          class="mt-4 inline-block text-sm font-semibold text-blue-800"
          :to="{ name: 'Signup' }"
        >
          직무 지도 직접 체험하기 →
        </RouterLink>
      </div>
    </div>
    <ol
      class="mt-16 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line pt-5 text-md font-semibold text-ink"
    >
      <template v-for="(step, i) in FLOW" :key="step">
        <li>{{ step }}</li>
        <li v-if="i < FLOW.length - 1" aria-hidden="true" class="text-ink-muted">→</li>
      </template>
    </ol>
  </section>
</template>
