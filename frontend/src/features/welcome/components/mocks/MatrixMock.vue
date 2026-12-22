<script setup lang="ts">
import { computed, toRef } from 'vue'
import { useMockTimeline } from '../../composables/useMockTimeline'
import MockCursor from './MockCursor.vue'
import MockWindow from './MockWindow.vue'
import './matrix.css'

const props = defineProps<{ active: boolean }>()

// 단계: 1~3 직무 점이 차례로 제자리로 · 4 미확인 직무 표시 · 5 백엔드 선택(링 파동 + 점수 올라감)
const { step, resetting } = useMockTimeline(toRef(props, 'active'), [500, 1300, 2100, 3000, 4300])

// x = 해본 정도, y = 다시 하고 싶은 정도(둘 다 0~100). 점 위치는 plot 영역 % 로 둔다.
const DOTS = [
  { name: '백엔드', x: 80, y: 82, color: 'var(--ds-color-primary-600)', tw: 'fm-tw' },
  { name: '프론트엔드', x: 58, y: 32, color: 'var(--ds-color-indigo-500)', tw: 'fm-tw fm-tw--b' },
  {
    name: '데이터 엔지니어링',
    x: 26,
    y: 68,
    color: 'var(--ds-color-mint-600)',
    tw: 'fm-tw fm-tw--c',
  },
]
const CELLS = [
  ['더 해보기', 'var(--ds-color-mint-50)'],
  ['다음 후보', 'var(--ds-color-primary-50)'],
  ['나중에', 'var(--ds-color-surface-faint)'],
  ['취향 확인', 'var(--ds-color-amber-50)'],
]
const place = (i: number, d: (typeof DOTS)[number]) =>
  step.value > i
    ? { left: `${d.x}%`, top: `${100 - d.y}%`, opacity: 1 }
    : { left: '50%', top: '50%', opacity: 0 }
const picked = computed(() => step.value >= 5)
const cursor = computed(() => (picked.value ? [182, 52] : [300, 250]))
</script>

<template>
  <MockWindow
    url="fitroute.app/analysis"
    label="직무 분석 화면에서 직무 점들이 네 칸 위 제자리로 움직이고 근거 점수가 올라가는 모습"
    nav="직무 분석"
    :active="active"
    :resetting="resetting"
  >
    <p class="fm-eyebrow">직무 분석</p>
    <h4 class="fm-title" style="font-size: 15px; margin-bottom: 7px">직무 4분면</h4>
    <div class="mx-grid">
      <div class="fm-card mx-chart">
        <div class="mx-plot">
          <div class="mx-cells">
            <span v-for="c in CELLS" :key="c[0]" :style="{ background: c[1] }">{{ c[0] }}</span>
          </div>

          <span class="mx-hold fm-reveal" :class="{ 'is-on': step >= 4 }"><i></i>QA 미확인</span>

          <span
            v-for="(d, i) in DOTS"
            :key="d.name"
            class="mx-dot"
            :class="{ 'is-pick': picked && i === 0 }"
            :style="place(i, d)"
          >
            <i v-if="picked && i === 0" class="mx-wave"></i>
            <i v-if="picked && i === 0" class="mx-wave mx-wave--b"></i>
            <i class="mx-core" :class="d.tw" :style="{ background: d.color }"></i>
            <em :class="{ 'is-left': d.x > 60 }">{{ d.name }}</em>
          </span>
        </div>
        <span class="mx-axis mx-axis--x">해본 정도 →</span>
        <span class="mx-axis mx-axis--y">다시 하고 싶은 정도 →</span>
      </div>

      <div class="mx-side">
        <div class="fm-card mx-score">
          <p class="fm-label" style="margin-bottom: 6px">백엔드 · 근거 점수</p>
          <div
            v-for="r in [
              { t: '해본 정도', v: 80 },
              { t: '다시 하고 싶은 정도', v: 82 },
            ]"
            :key="r.t"
            class="mx-row"
          >
            <span class="fm-sub">{{ r.t }}</span>
            <b class="fm-num" :class="{ 'is-on': picked }" :style="{ '--to': r.v }"></b>
            <i class="mx-bar"><u :style="{ width: picked ? `${r.v}%` : '0%' }"></u></i>
          </div>
          <span class="fm-chip fm-chip--primary" style="margin-top: 6px">근거 7건</span>
        </div>
        <div class="fm-card mx-unk fm-reveal" :class="{ 'is-on': step >= 4 }">
          <div style="display: flex; gap: 6px; align-items: center">
            <span class="fm-label">QA</span><span class="fm-chip fm-chip--notice">미확인</span>
          </div>
          <p class="fm-sub" style="margin-top: 3px">근거가 모자라 점수를 만들지 않았어요.</p>
        </div>
      </div>
    </div>
    <MockCursor :x="cursor[0]!" :y="cursor[1]!" :click="step === 5" />
  </MockWindow>
</template>
