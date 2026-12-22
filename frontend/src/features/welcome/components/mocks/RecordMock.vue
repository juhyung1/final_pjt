<script setup lang="ts">
import { computed, toRef } from 'vue'
import { useMockTimeline } from '../../composables/useMockTimeline'
import MockCursor from './MockCursor.vue'
import MockWindow from './MockWindow.vue'
import './record.css'

const props = defineProps<{ active: boolean }>()

// 단계: 1 제목칸 클릭 · 2 제목 타이핑 · 3 한 일 타이핑 · 4 독립 선택 · 5 저장으로 이동 · 6 저장 누름 · 7 완료 토스트
const { step, resetting } = useMockTimeline(
  toRef(props, 'active'),
  [400, 1200, 3400, 4900, 5900, 6600, 6900],
)

const CURSOR = [
  [380, 250],
  [120, 118],
  [120, 118],
  [150, 178],
  [215, 222],
  [345, 226],
  [345, 226],
  [345, 226],
]
const cursor = computed(() => CURSOR[Math.min(step.value, 7)]!)
</script>

<template>
  <MockWindow
    url="fitroute.app/experiences/new"
    label="경험 기록 작성 화면에서 제목과 한 일을 입력하고 스스로 한 정도를 골라 저장하는 모습"
    nav="경험 기록"
    :active="active"
    :resetting="resetting"
  >
    <p class="fm-eyebrow">경험 기록</p>
    <h4 class="fm-title" style="font-size: 15px; margin-bottom: 5px">경험 기록 작성</h4>

    <div class="fm-card rec-form">
      <div class="rec-row">
        <div class="rec-col">
          <span class="fm-label">날짜</span>
          <div class="fm-input">2026-12-09</div>
        </div>
        <div class="rec-col">
          <span class="fm-label">종류</span>
          <div class="fm-input" style="justify-content: space-between">
            과제 <span style="color: var(--ds-color-ink-muted)">▾</span>
          </div>
        </div>
      </div>

      <div class="rec-col">
        <span class="fm-label">제목 (선택)</span>
        <div class="fm-input" :class="{ 'is-focus': step >= 1 && step < 3 }">
          <span
            class="fm-type"
            :class="{ 'is-on': step >= 2 }"
            style="--fm-chars: 14; --fm-type: 1.5s"
            >Spring 로그인 API 구현</span
          >
          <span class="fm-ph" :class="{ 'is-gone': step >= 2 }"
            >예: 팀 프로젝트 로그인 API 구현</span
          >
        </div>
      </div>

      <div class="rec-col">
        <span class="fm-label">한 일</span>
        <div class="fm-input rec-area" :class="{ 'is-focus': step === 3 }">
          <span
            class="fm-type"
            :class="{ 'is-on': step >= 3 }"
            style="--fm-chars: 22; --fm-type: 2s"
            >JWT 필터를 붙여 로그인 요청을 검증했다</span
          >
          <span class="fm-ph" :class="{ 'is-gone': step >= 3 }">오늘 한 일을 적어 주세요</span>
        </div>
      </div>

      <div class="rec-tag">
        <span class="fm-label">역량 태그</span>
        <span class="fm-chip fm-chip--primary">Spring Boot</span>
        <span class="fm-opt" :class="{ 'is-sel': false }">1 도움 받아</span>
        <span class="fm-opt" :class="{ 'is-sel': step >= 4 }">2 독립</span>
      </div>

      <div class="rec-foot">
        <span class="fm-btn fm-btn--secondary">취소</span>
        <span class="fm-btn" :class="{ 'is-press': step === 6 }">저장하기</span>
      </div>
    </div>

    <div class="fm-toast fm-reveal" :class="{ 'is-on': step >= 7 }">
      <svg
        width="12"
        height="12"
        viewBox="0 0 12 12"
        fill="none"
        stroke="#7ee0c3"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M2.5 6.3l2.4 2.4 4.6-5" />
      </svg>
      기록을 저장했어요
    </div>
    <MockCursor :x="cursor[0]!" :y="cursor[1]!" :click="step === 1 || step === 4 || step === 6" />
  </MockWindow>
</template>
