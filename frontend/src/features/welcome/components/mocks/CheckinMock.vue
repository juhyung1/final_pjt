<script setup lang="ts">
import { computed, toRef } from 'vue'
import { useMockTimeline } from '../../composables/useMockTimeline'
import MockCursor from './MockCursor.vue'
import MockWindow from './MockWindow.vue'
import './checkin.css'

const props = defineProps<{ active: boolean }>()

// 단계: 1 이유 선택 · 2 몰입도 4 · 3 다시 하고 싶은 정도 5 · 4 저장으로 이동 · 5 저장 누름 · 6 완료 표시
const { step, resetting } = useMockTimeline(
  toRef(props, 'active'),
  [500, 1500, 3300, 4900, 5600, 6200],
)

const REASONS = ['스스로', '맡겨져서', '필수라서', '기타']
const immersion = computed(() => (step.value >= 2 ? 4 : 0))
const again = computed(() => (step.value >= 3 ? 5 : 0))

const CURSOR = [
  [380, 250],
  [128, 100],
  [250, 150],
  [270, 198],
  [296, 236],
  [296, 236],
  [296, 236],
]
const cursor = computed(() => CURSOR[Math.min(step.value, 6)]!)
</script>

<template>
  <MockWindow
    url="fitroute.app/experiences/12"
    label="1분 체크아웃 창에서 몰입도와 다시 하고 싶은 정도를 고르면 점이 차례로 채워지고 저장되는 모습"
    nav="경험 기록"
    :active="active"
    :resetting="resetting"
  >
    <!-- 뒤쪽 기록 화면은 흐리게 -->
    <div class="ck-back" aria-hidden="true">
      <div class="fm-card" style="height: 38px"></div>
      <div class="fm-card" style="height: 38px; margin-top: 8px"></div>
    </div>
    <div class="ck-scrim"></div>

    <div class="fm-card ck-modal" :class="{ 'is-done': step >= 6 }">
      <h4 class="fm-title" style="font-size: 14px">1분 체크아웃</h4>
      <p class="fm-sub" style="margin: 1px 0 7px">기록 직후 느낌을 남겨요. 60초면 충분해요.</p>

      <div class="ck-group">
        <span class="fm-label"
          >어떻게 하게 됐나요?<b style="color: var(--ds-color-coral-500)"> *</b></span
        >
        <div class="ck-opts">
          <span
            v-for="(r, i) in REASONS"
            :key="r"
            class="fm-opt"
            :class="{ 'is-sel': step >= 1 && i === 0 }"
            >{{ r }}</span
          >
        </div>
      </div>

      <div
        v-for="g in [
          { t: '얼마나 몰입했나요?', v: immersion },
          { t: '또 하고 싶은가요?', v: again },
        ]"
        :key="g.t"
        class="ck-group"
      >
        <span class="fm-label"
          >{{ g.t }}<b style="color: var(--ds-color-coral-500)"> *</b></span
        >
        <div class="ck-opts">
          <span
            v-for="n in 5"
            :key="n"
            class="fm-opt fm-opt--solid ck-box"
            :class="{ 'is-fill': n <= g.v, 'is-sel': n === g.v }"
            :style="{ transitionDelay: n <= g.v ? `${n * 110}ms` : '0ms' }"
          >
            {{ n }}
            <i v-if="n === g.v" class="ck-glow fm-tw"></i>
          </span>
        </div>
      </div>

      <div class="ck-foot">
        <span class="fm-btn fm-btn--secondary">취소</span>
        <span class="fm-btn" :class="{ 'is-press': step === 5 }">저장</span>
      </div>

      <!-- 저장 완료: 체크 표시 -->
      <div class="ck-ok" :class="{ 'is-on': step >= 6 }">
        <span class="ck-ok__badge">
          <svg
            width="26"
            height="26"
            viewBox="0 0 26 26"
            fill="none"
            stroke="#fff"
            stroke-width="2.6"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path class="ck-ok__path" d="M6 13.5l5 5 9-10.5" />
          </svg>
        </span>
        <b class="fm-title" style="font-size: 13px">체크아웃을 저장했어요</b>
      </div>
    </div>
    <MockCursor
      :x="cursor[0]!"
      :y="cursor[1]!"
      :click="step === 1 || step === 2 || step === 3 || step === 5"
    />
  </MockWindow>
</template>
