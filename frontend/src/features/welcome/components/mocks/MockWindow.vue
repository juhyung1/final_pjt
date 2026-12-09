<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import logo from '@/assets/brand/fitroute-logo.svg'
import './mock.css'

// 브라우저 창 모양 프레임. 안쪽은 440×340 고정 크기로 그리고, 부모 너비에 맞춰 scale 한다
// (글자·여백을 한꺼번에 줄여서 어떤 폭에서도 레이아웃이 깨지지 않게 하려는 것).
withDefaults(
  defineProps<{ url: string; label: string; nav?: string; active: boolean; resetting?: boolean }>(),
  { nav: '', resetting: false },
)

const NAV = ['홈', '경험 기록', '직무 분석', '실험실', '채용 공고']
const fit = ref<HTMLElement | null>(null)
const scale = ref(0.8)
let ro: ResizeObserver | null = null

onMounted(() => {
  if (!fit.value) return
  const measure = () => {
    if (fit.value) scale.value = fit.value.clientWidth / 440
  }
  measure()
  ro = new ResizeObserver(measure)
  ro.observe(fit.value)
})
onBeforeUnmount(() => ro?.disconnect())
</script>

<template>
  <div
    ref="fit"
    class="fm-frame"
    role="img"
    :aria-label="label"
    :data-active="active"
    :style="{ '--fm-scale': scale }"
  >
    <div class="fm-stage" :class="{ 'is-resetting': resetting }" aria-hidden="true">
      <div class="fm-chrome">
        <span class="fm-dot" style="background: #ff6b5e"></span>
        <span class="fm-dot" style="background: #ffbd2e"></span>
        <span class="fm-dot" style="background: #28c840"></span>
        <span class="fm-url">
          <svg
            width="9"
            height="10"
            viewBox="0 0 9 10"
            fill="none"
            stroke="currentColor"
            stroke-width="1.2"
          >
            <rect x="1" y="4.2" width="7" height="5" rx="1.2" />
            <path d="M2.8 4.2V3a1.7 1.7 0 013.4 0v1.2" />
          </svg>
          {{ url }}
        </span>
      </div>
      <div class="fm-top">
        <img :src="logo" alt="" class="fm-logo" />
        <span v-for="n in NAV" :key="n" class="fm-nav" :class="{ 'is-on': n === nav }">{{
          n
        }}</span>
        <span class="fm-avatar"></span>
      </div>
      <div class="fm-body"><slot /></div>
    </div>
  </div>
</template>
