<script setup lang="ts">
import { ref } from 'vue'
import BaseChip from '@/components/common/BaseChip.vue'
import { cn } from '@/utils/cn'
import { WIDE_MAP } from '../mapData'
import LandingMap from './LandingMap.vue'

// WF01 "사분면 예시 체험": 예시 경험·시점을 고르면 오른쪽 설명이 바뀐다(그림 안 점은 고정 예시).
const EXPERIENCES = ['로그인 API 구현', '릴리스 전 기능 점검']
const POINTS = ['첫 분석', '회고 후']
const experience = ref(0)
const point = ref(0)

const TAB = 'rounded-md px-4 py-3 text-sm font-semibold'
</script>

<template>
  <section class="mx-auto w-full max-w-308 px-4 py-16">
    <BaseChip>직무 지도 체험용 예시</BaseChip>
    <h2 class="mt-5 font-heading text-landing-sm tracking-tighter text-ink">
      경험을 바꾸고, 실험 전후를 비교해 보세요
    </h2>
    <p class="mt-4 text-md text-ink-soft">
      예시 경험과 시점을 선택하면 사분면의 점과 근거가 함께 바뀝니다.
    </p>
    <div
      class="mt-10 flex flex-col gap-4 rounded-modal border border-line-card bg-surface-soft p-5"
    >
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2">
          <span class="mr-1 text-label font-bold text-ink">예시 경험</span>
          <button
            v-for="(name, i) in EXPERIENCES"
            :key="name"
            type="button"
            :class="
              cn(
                TAB,
                experience === i
                  ? 'bg-primary-50 text-primary-800'
                  : 'border border-line bg-surface text-ink-soft',
              )
            "
            :aria-pressed="experience === i"
            @click="experience = i"
          >
            {{ name }}
          </button>
        </div>
        <div class="flex gap-2">
          <button
            v-for="(name, i) in POINTS"
            :key="name"
            type="button"
            :class="
              cn(
                TAB,
                point === i
                  ? 'bg-primary-50 text-primary-800'
                  : 'border border-line bg-surface text-ink-soft',
              )
            "
            :aria-pressed="point === i"
            @click="point = i"
          >
            {{ name }}
          </button>
        </div>
      </div>
      <div class="grid gap-4 lg:grid-cols-3">
        <div class="rounded-lg border border-line-card bg-surface p-2">
          <LandingMap :layout="WIDE_MAP" />
        </div>
        <aside class="flex flex-col gap-3 rounded-lg border border-line-card bg-surface p-5">
          <BaseChip>예시 · {{ POINTS[point] }}</BaseChip>
          <p class="font-heading text-title-lg text-ink">{{ point === 0 ? '백엔드' : 'QA' }}</p>
          <p class="text-xs text-ink-soft">
            {{
              point === 0
                ? '백엔드 요청의 입력과 응답을 구현한 기록이 있어요.'
                : '실험 뒤 확인한 작업 근거가 더해졌어요.'
            }}
          </p>
          <p class="border-t border-line-soft pt-3 text-label font-semibold text-primary-800">
            선택한 경험
          </p>
          <p class="text-sm font-bold text-ink">{{ EXPERIENCES[experience] }}</p>
          <p class="text-xs text-ink-soft">지금 연결되는 근거부터 확인해요.</p>
        </aside>
      </div>
    </div>
  </section>
</template>
