<script setup lang="ts">
import { toRef } from 'vue'
import { useMockTimeline } from '../../composables/useMockTimeline'
import MockWindow from './MockWindow.vue'
import './compare.css'

const props = defineProps<{ active: boolean }>()

// 단계: 1 전 점·전 막대 · 2 후 점이 궤적을 따라 이동 + 막대 늘어남 + 숫자 올라감 · 3 변화량 배지 · 4 4분면 이동 안내
const { step, resetting } = useMockTimeline(toRef(props, 'active'), [400, 1500, 3500, 4500])

// 점 위치: 해본 정도(x)·다시 하고 싶은 정도(y) 0~100. 전 48/52 → 후 66/70.
const ROWS = [
  { t: '해본 정도', b: 48, a: 66 },
  { t: '다시 하고 싶은 정도', b: 52, a: 70 },
]
</script>

<template>
  <MockWindow
    url="fitroute.app/experiments/7/compare"
    label="전후 비교 화면에서 점이 이전 위치에서 새 위치로 이동하고 막대와 수치가 늘며 변화량 배지가 나타나는 모습"
    nav="실험실"
    :active="active"
    :resetting="resetting"
  >
    <p class="fm-eyebrow">실험 · 전후 비교</p>
    <div class="cp-head">
      <h4 class="fm-title" style="font-size: 15px">로그인 API 실험</h4>
      <span class="fm-chip">전 12월 1주</span>
      <span style="color: var(--ds-color-ink-muted)">→</span>
      <span class="fm-chip fm-chip--dark">후 12월 4주</span>
    </div>

    <div class="cp-grid">
      <div class="fm-card cp-chart">
        <div class="cp-plot">
          <div class="cp-cells">
            <span></span><span style="background: var(--ds-color-primary-50)"></span><span></span
            ><span></span>
          </div>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" class="cp-svg">
            <line x1="48" y1="48" x2="66" y2="30" class="cp-path" :class="{ 'is-on': step >= 2 }" />
          </svg>
          <i
            class="cp-dot cp-dot--before"
            style="left: 48%; top: 48%"
            :class="{ 'is-on': step >= 1 }"
          ></i>
          <i
            class="cp-dot cp-dot--after fm-tw"
            :class="{ 'is-on': step >= 1, 'is-go': step >= 2 }"
          ></i>
          <span class="cp-tag" style="left: 36%; top: 56%">전</span>
          <span
            class="cp-tag cp-tag--after fm-reveal"
            :class="{ 'is-on': step >= 2 }"
            style="left: 70%; top: 20%"
            >후</span
          >
        </div>
        <span class="fm-sub cp-cap">해본 정도 → · 다시 하고 싶은 정도 ↑</span>
      </div>

      <div class="cp-side">
        <div v-for="(r, i) in ROWS" :key="r.t" class="fm-card cp-row">
          <div class="cp-top">
            <span class="fm-label">{{ r.t }}</span>
            <span
              class="fm-chip fm-chip--success cp-badge"
              :class="{ 'is-on': step >= 3 }"
              :style="{ transitionDelay: `${i * 150}ms` }"
              >+18</span
            >
          </div>
          <div class="cp-nums">
            <b class="cp-b">{{ r.b }}</b>
            <span style="color: var(--ds-color-ink-muted)">→</span>
            <b class="fm-num cp-a" :class="{ 'is-on': step >= 2 }" :style="{ '--to': r.a }"></b>
          </div>
          <i class="cp-bar"
            ><u class="cp-bar__b" :style="{ width: `${r.b}%` }"></u
            ><u class="cp-bar__a" :style="{ width: step >= 2 ? `${r.a}%` : '0%' }"></u
          ></i>
        </div>
        <div class="fm-reveal cp-move" :class="{ 'is-on': step >= 4 }">
          <span class="fm-chip">더 해보기</span> →
          <span class="fm-chip fm-chip--primary">다음 후보</span>
        </div>
      </div>
    </div>
  </MockWindow>
</template>
