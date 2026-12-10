<script setup lang="ts">
import './closing.css'
import PreviewClues from './PreviewClues.vue'
import PreviewJobs from './PreviewJobs.vue'
import PreviewRecord from './PreviewRecord.vue'

// 경험 기록 → 분석 단서 → 직무 탐색 순서의 미리보기. 데스크톱은 가로 3열 + 화살표, 모바일은 세로 순서.
// data-reveal 1·2·3 은 카드 순서(스크롤을 올리면 기준선 아래로 내려간 카드부터 다시 사라진다). 모바일에서는 카드가 따로 도달하고, 데스크톱에서는 CSS 지연(.wc-fade--n)으로 순서를 낸다.
defineProps<{ stage: number }>()

const STEPS = [
  { n: 1, name: '경험 기록', reveal: 1 },
  { n: 2, name: '분석 단서', reveal: 2 },
  { n: 3, name: '직무 탐색', reveal: 3 },
]
</script>

<template>
  <div class="mx-auto w-full max-w-[1180px] px-5 md:px-10">
    <ol
      class="m-0 grid list-none grid-cols-1 gap-3 p-0 md:grid-cols-[1fr_auto_1fr_auto_1fr] md:gap-4"
      aria-label="기록에서 직무 탐색까지 이어지는 서비스 사용 흐름 예시"
    >
      <template v-for="(step, i) in STEPS" :key="step.n">
        <li
          v-if="i > 0"
          class="wc-link wc-fade"
          :class="[`wc-link--${step.n}`, { 'is-in': stage >= step.reveal }]"
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 28 28"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M5 14h18M16 7l7 7-7 7" />
          </svg>
        </li>
        <li
          class="wc-fade flex min-w-0 flex-col"
          :class="[`wc-fade--${step.n}`, { 'is-in': stage >= step.reveal }]"
          :data-reveal="step.reveal"
          data-reveal-at="0.86"
        >
          <p class="wc-cap m-0">
            <span class="wc-cap__step"
              ><b>{{ step.n }}</b
              >{{ step.name }}</span
            >
            <span class="wc-cap__tag">예시 화면</span>
          </p>
          <div class="min-h-0 flex-1">
            <PreviewRecord v-if="step.n === 1" />
            <PreviewClues v-else-if="step.n === 2" />
            <PreviewJobs v-else />
          </div>
        </li>
      </template>
    </ol>
  </div>
</template>
