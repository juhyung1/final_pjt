<script setup lang="ts">
import { computed, toRef } from 'vue'
import { useMockTimeline } from '../../composables/useMockTimeline'
import MockCursor from './MockCursor.vue'
import MockWindow from './MockWindow.vue'
import './brief.css'

const props = defineProps<{ active: boolean }>()

// 단계: 1 버튼 누름 · 2 로딩(스켈레톤) · 3 해석 첫 줄 · 4 둘째 줄 · 5 불확실성·확인 질문 · 6 근거 칩 · 7 완료 칩
const { step, resetting } = useMockTimeline(
  toRef(props, 'active'),
  [500, 900, 2300, 3700, 4900, 5900, 6700],
)

const cursor = computed(() => (step.value >= 1 ? [320, 56] : [380, 230]))
const showResult = computed(() => step.value >= 3)
const EVIDENCE = ['경험 · Spring 로그인 API 구현', '체크아웃 · 4 / 5', '회고 · 예외 응답 정리']
</script>

<template>
  <MockWindow
    url="fitroute.app/analysis/31"
    label="AI 브리핑 카드가 스켈레톤으로 로딩된 뒤 해석 문장과 근거 칩이 차례로 나타나는 모습"
    nav="직무 분석"
    :active="active"
    :resetting="resetting"
  >
    <div class="fm-card br-card">
      <div class="br-head">
        <h4 class="fm-title" style="font-size: 14px">AI 브리핑</h4>
        <span class="fm-chip fm-chip--dark">점수는 서버가 계산</span>
        <span
          class="fm-chip fm-chip--success fm-reveal"
          :class="{ 'is-on': step >= 7 }"
          style="margin-left: auto"
          >AI 분석이 끝났어요.</span
        >
      </div>

      <div class="br-stage">
        <!-- 요청 전 / 로딩 -->
        <div class="br-ask" :class="{ 'is-off': step >= 2 }">
          <p class="fm-sub" style="max-width: 220px">
            서버가 계산한 점수를 AI가 풀어서 설명해 드려요. 점수는 AI가 바꾸지 않아요.
          </p>
          <span class="fm-btn" :class="{ 'is-press': step === 1 }" style="margin-left: auto"
            >AI 브리핑 받기</span
          >
        </div>
        <div class="br-load" :class="{ 'is-on': step >= 2 && step < 3 }">
          <span class="fm-chip fm-chip--primary">브리핑 만드는 중…</span>
          <i v-for="w in [96, 82, 64]" :key="w" class="br-sk" :style="{ width: `${w}%` }"></i>
        </div>

        <!-- 결과 -->
        <div class="br-result" :class="{ 'is-on': showResult }">
          <div class="br-box">
            <h4 class="br-t">해석</h4>
            <p class="br-line">
              <span
                class="fm-type"
                :class="{ 'is-on': step >= 3 }"
                style="--fm-chars: 27; --fm-type: 1.3s"
                >스스로 구현한 로그인 API 기록이 백엔드를 끌어올렸어요.</span
              >
            </p>
            <p class="br-line">
              <span
                class="fm-type"
                :class="{ 'is-on': step >= 4 }"
                style="--fm-chars: 21; --fm-type: 1.1s"
                >프론트엔드는 기록이 적어 낮게 잡았어요.</span
              >
            </p>
          </div>
          <div class="br-two fm-reveal" :class="{ 'is-on': step >= 5 }">
            <div class="br-box">
              <h4 class="br-t">불확실성</h4>
              <p class="br-line">QA는 근거가 아직 부족해요.</p>
            </div>
            <div class="br-box">
              <h4 class="br-t">확인 질문</h4>
              <p class="br-line">QA 과제를 해 본 적 있나요?</p>
            </div>
          </div>
          <div class="br-ev">
            <span
              v-for="(e, i) in EVIDENCE"
              :key="e"
              class="fm-chip fm-chip--primary fm-reveal"
              :class="{ 'is-on': step >= 6 }"
              :style="{ transitionDelay: `${i * 160}ms` }"
              >{{ e }} →</span
            >
          </div>
        </div>
      </div>
    </div>
    <MockCursor :x="cursor[0]!" :y="cursor[1]!" :click="step === 1" />
  </MockWindow>
</template>
