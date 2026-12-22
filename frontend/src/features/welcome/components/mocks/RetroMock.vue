<script setup lang="ts">
import { computed, toRef } from 'vue'
import { useMockTimeline } from '../../composables/useMockTimeline'
import MockCursor from './MockCursor.vue'
import MockWindow from './MockWindow.vue'
import './retro.css'

const props = defineProps<{ active: boolean }>()

// 단계: 1 한 일 타이핑 · 2 어려웠던 점 타이핑 · 3 저장 누름 · 4 코칭 카드 · 5 질문 말풍선 · 6~8 체크 항목이 하나씩 체크됨
const { step, resetting } = useMockTimeline(
  toRef(props, 'active'),
  [400, 1700, 3000, 3700, 4400, 5300, 6000, 6700],
)

const CHECKS = [
  '응답 형식을 한 곳에 모았어요',
  '테스트 2개가 통과했어요',
  '에러 코드는 문서로 남겨요',
]
const CURSOR = [
  [380, 250],
  [60, 90],
  [60, 140],
  [120, 218],
  [120, 218],
  [120, 218],
  [120, 218],
  [120, 218],
  [120, 218],
]
const cursor = computed(() => CURSOR[Math.min(step.value, 8)]!)
</script>

<template>
  <MockWindow
    url="fitroute.app/experiments/7/retro"
    label="회고 화면에서 한 일과 어려웠던 점을 적고 저장하면 코칭 질문이 나타나고 체크 항목이 하나씩 체크되는 모습"
    nav="실험실"
    :active="active"
    :resetting="resetting"
  >
    <p class="fm-eyebrow">실험 · 회고</p>
    <h4 class="fm-title" style="font-size: 15px; margin-bottom: 7px">회고 작성</h4>

    <div class="rt-grid">
      <div class="fm-card rt-form">
        <div class="rt-col">
          <span class="fm-label">실제로 한 일</span>
          <div class="fm-input" :class="{ 'is-focus': step === 1 }">
            <span
              class="fm-type"
              :class="{ 'is-on': step >= 1 }"
              style="--fm-chars: 13; --fm-type: 1.2s"
              >에러 응답 형식을 정리했다</span
            >
            <span class="fm-ph" :class="{ 'is-gone': step >= 1 }">실제로 한 일을 적어 주세요</span>
          </div>
        </div>
        <div class="rt-col">
          <span class="fm-label">어려웠던 점</span>
          <div class="fm-input" :class="{ 'is-focus': step === 2 }">
            <span
              class="fm-type"
              :class="{ 'is-on': step >= 2 }"
              style="--fm-chars: 11; --fm-type: 1s"
              >예외 응답 형식 정하기</span
            >
            <span class="fm-ph" :class="{ 'is-gone': step >= 2 }">예: 예외 응답 형식</span>
          </div>
        </div>
        <div class="rt-col">
          <span class="fm-label">결과물 링크 (선택)</span>
          <div class="fm-input"><span class="fm-ph">https://</span></div>
        </div>
        <span class="fm-btn" :class="{ 'is-press': step === 3 }" style="align-self: flex-end"
          >회고 저장</span
        >
      </div>

      <div class="fm-card rt-coach fm-reveal" :class="{ 'is-on': step >= 4 }">
        <div style="display: flex; align-items: center; gap: 6px; margin-bottom: 7px">
          <h4 class="fm-title" style="font-size: 12px">AI 회고 코칭</h4>
          <span class="fm-chip fm-chip--success">끝났어요</span>
        </div>
        <p class="rt-bubble fm-reveal" :class="{ 'is-on': step >= 5 }">
          ‘됐다’고 판단한 기준은 무엇이었나요?
        </p>
        <h4 class="rt-t">전후 근거</h4>
        <div v-for="(c, i) in CHECKS" :key="c" class="rt-check" :class="{ 'is-on': step >= 6 + i }">
          <span class="rt-box">
            <svg
              width="12"
              height="12"
              viewBox="0 0 12 12"
              fill="none"
              stroke="#fff"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path class="rt-path" d="M2.4 6.4l2.4 2.4 4.8-5.2" />
            </svg>
          </span>
          {{ c }}
        </div>
      </div>
    </div>
    <MockCursor :x="cursor[0]!" :y="cursor[1]!" :click="step === 1 || step === 2 || step === 3" />
  </MockWindow>
</template>
