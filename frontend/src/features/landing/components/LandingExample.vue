<script setup lang="ts">
import { useRevealOnce } from '@/composables/useRevealOnce'
import { computed, ref } from 'vue'
import BaseChip from '@/components/common/BaseChip.vue'
import { cn } from '@/utils/cn'
import { EXAMPLE_EXPERIENCES, EXAMPLE_POINTS, exampleMap } from '../mapData'
import LandingMap from './LandingMap.vue'
import BaseCard from '@/components/common/BaseCard.vue'

// WF01 "사분면 예시 체험": 예시 경험·시점을 고르면 지도 그림의 점과 오른쪽 설명이 함께 바뀐다(모두 체험용 가짜 값).
const EXPERIENCES = EXAMPLE_EXPERIENCES
const POINTS = EXAMPLE_POINTS
const experience = ref(0)
const point = ref(0)
const example = computed(() => exampleMap(experience.value, point.value))

const TAB = 'rounded-md px-4 py-3 text-sm font-semibold'

const root = ref<HTMLElement | null>(null)
const reveal = useRevealOnce(root)
</script>

<template>
  <section ref="root" :class="cn('container py-16', reveal)">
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
          <LandingMap :layout="example.layout" />
        </div>
        <BaseCard as="aside" padding="md">
          <BaseChip>예시 · {{ POINTS[point] }}</BaseChip>
          <p class="font-heading text-title-lg text-ink">{{ example.role }}</p>
          <p class="text-xs text-ink-soft">
            {{ example.note }}
          </p>
          <p class="border-t border-line-soft pt-3 text-label font-semibold text-primary-800">
            선택한 경험
          </p>
          <p class="text-sm font-bold text-ink">{{ EXPERIENCES[experience] }}</p>
          <p class="text-xs text-ink-soft">지금 연결되는 근거부터 확인해요.</p>
        </BaseCard>
      </div>
    </div>
  </section>
</template>
