<script setup lang="ts">
import { computed, toRef } from 'vue'
import { useMockTimeline } from '../../composables/useMockTimeline'
import MockCursor from './MockCursor.vue'
import MockWindow from './MockWindow.vue'
import './proposal.css'

const props = defineProps<{ active: boolean }>()

// 단계: 1~3 제안 카드가 위에서 차례로 쌓임 · 4 첫 카드에 커서(강조) · 5 수락 버튼으로 · 6 누름 · 7 수락됨
const { step, resetting } = useMockTimeline(
  toRef(props, 'active'),
  [400, 1000, 1600, 3000, 4300, 5000, 5400],
)

const CARDS = [
  { t: '로그인 실패 응답 형식 정리하기', r: '체크아웃에서 어려웠다고 남긴 부분이에요.', m: 40 },
  { t: 'JWT 필터 단위 테스트 2개 쓰기', r: '독립으로 해 본 기록을 근거로 늘려요.', m: 90 },
  { t: '로그인 API 흐름을 그림으로 설명하기', r: '해 본 일을 말로 풀어 보는 연습이에요.', m: 60 },
]
const CURSOR = [
  [380, 250],
  [380, 250],
  [380, 250],
  [380, 250],
  [200, 70],
  [336, 70],
  [336, 70],
  [336, 70],
]
const cursor = computed(() => CURSOR[Math.min(step.value, 7)]!)
const picked = computed(() => step.value >= 4)
</script>

<template>
  <MockWindow
    url="fitroute.app/experiments/proposals"
    label="실험 제안 화면에서 AI 제안 카드 세 장이 차례로 쌓이고 한 장을 골라 수락하는 모습"
    nav="실험실"
    :active="active"
    :resetting="resetting"
  >
    <p class="fm-eyebrow">실험 · AI 제안</p>
    <div class="pr-head">
      <h4 class="fm-title" style="font-size: 15px">실험 제안</h4>
      <span class="fm-chip">백엔드</span>
      <span class="fm-chip fm-chip--primary">주 120분 안</span>
    </div>

    <div class="pr-list">
      <div
        v-for="(c, i) in CARDS"
        :key="c.t"
        class="fm-card pr-card fm-reveal"
        :class="{ 'is-on': step > i, 'is-pick': picked && i === 0, 'is-dim': step >= 7 && i > 0 }"
      >
        <span class="pr-no">{{ i + 1 }}</span>
        <div class="pr-text">
          <h4 class="pr-t">제안 {{ i + 1 }} · {{ c.t }}</h4>
          <p class="fm-sub">{{ c.r }}</p>
        </div>
        <span class="fm-chip" :class="i === 0 ? 'fm-chip--primary' : ''">{{ c.m }}분</span>
        <span v-if="i === 0 && step >= 7" class="fm-chip fm-chip--success">수락했어요</span>
        <span
          v-else
          class="fm-btn"
          :class="{ 'is-press': i === 0 && step === 6, 'fm-btn--secondary': i > 0 }"
          style="height: 24px"
          >이대로 수락</span
        >
      </div>
    </div>
    <MockCursor :x="cursor[0]!" :y="cursor[1]!" :click="step === 6" />
  </MockWindow>
</template>
